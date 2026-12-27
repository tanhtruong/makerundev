import dataclasses
import datetime as dt
import math
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum

import numpy as np
import polars as pl
from makerundev.metrics import Summary, cumulative_moving_time
from makerundev.model import STREAM_SCHEMA, Activity, Pause

MAX_POINTS = 600


def route_points(records: pl.DataFrame) -> list[tuple[float, float]] | None:
    positions = records.select("latitude", "longitude").drop_nulls()
    if positions.height < 2:
        return None
    step = max(1, math.ceil((positions.height - 1) / (MAX_POINTS - 1)))
    frame = positions.gather_every(step)
    if (positions.height - 1) % step:
        frame = pl.concat([frame, positions.tail(1)])
    return list(zip(frame["latitude"].to_list(), frame["longitude"].to_list(), strict=True))


ROUTE_SIZE = 1000.0


@dataclass(frozen=True, slots=True)
class RouteShape:
    points: list[tuple[float, float]]
    width: float
    height: float


def route_shape(positions: Sequence[tuple[float, float]]) -> RouteShape:
    lat = [point[0] for point in positions]
    squash = math.cos(math.radians(sum(lat) / len(lat)))
    x = [point[1] * squash for point in positions]
    left, top = min(x), max(lat)
    width, height = max(x) - left, top - min(lat)
    scale = ROUTE_SIZE / (max(width, height) or 1.0)
    return RouteShape(
        points=[((xi - left) * scale, (top - yi) * scale) for xi, yi in zip(x, lat, strict=True)],
        width=width * scale,
        height=height * scale,
    )


SERIES_BUCKETS = 500
PACE_WINDOW_S = 30
MOVING_SPEED = 0.5
OUTLIER_FENCE = 3.0


@dataclass(frozen=True, slots=True)
class SeriesRow:
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None
    speed_mps: float | None
    heart_rate_bpm: float | None
    altitude_m: float | None
    cadence_spm: float | None
    cadence_rpm: float | None
    power_w: float | None
    ground_contact_time_ms: float | None
    vertical_oscillation_mm: float | None
    step_length_m: float | None
    vertical_ratio_percent: float | None
    ground_contact_balance_percent: float | None
    respiration_rate_breaths_per_min: float | None
    temperature_c: float | None
    stryd_power_w: float | None
    stryd_form_power_w: float | None
    stryd_leg_spring_stiffness_kn_per_m: float | None
    stryd_cadence_spm: float | None
    stryd_ground_contact_time_ms: float | None
    stryd_vertical_oscillation_mm: float | None
    stryd_air_power_w: float | None
    stryd_humidity_percent: float | None
    stryd_temperature_c: float | None


@dataclass(frozen=True, slots=True)
class Bounds:
    low: float
    high: float


@dataclass(frozen=True, slots=True)
class SeriesBounds:
    pace_s_per_km: Bounds | None
    speed_mps: Bounds | None
    heart_rate_bpm: Bounds | None
    altitude_m: Bounds | None
    cadence_spm: Bounds | None
    cadence_rpm: Bounds | None
    power_w: Bounds | None
    ground_contact_time_ms: Bounds | None
    vertical_oscillation_mm: Bounds | None
    step_length_m: Bounds | None
    vertical_ratio_percent: Bounds | None
    ground_contact_balance_percent: Bounds | None
    respiration_rate_breaths_per_min: Bounds | None
    temperature_c: Bounds | None
    stryd_power_w: Bounds | None
    stryd_form_power_w: Bounds | None
    stryd_leg_spring_stiffness_kn_per_m: Bounds | None
    stryd_cadence_spm: Bounds | None
    stryd_ground_contact_time_ms: Bounds | None
    stryd_vertical_oscillation_mm: Bounds | None
    stryd_air_power_w: Bounds | None
    stryd_humidity_percent: Bounds | None
    stryd_temperature_c: Bounds | None


SERIES_VALUES = tuple(field.name for field in dataclasses.fields(SeriesBounds))


@dataclass(frozen=True, slots=True)
class PauseMarker:
    distance_m: float
    elapsed_s: float
    moving_s: float
    duration_s: float


def pause_markers(frame: pl.DataFrame, pauses: Sequence[Pause]) -> list[PauseMarker]:
    if not pauses or frame.is_empty():
        return []
    markers = []
    times = frame["timestamp"]
    elapsed = [(pause.start_time - times[0]).total_seconds() for pause in pauses]
    moving = np.interp(elapsed, frame["elapsed_s"].to_numpy(), frame["moving_s"].to_numpy())
    for pause, elapsed_s, moving_s in zip(pauses, elapsed, moving, strict=True):
        index = max(0, int(times.search_sorted(pause.start_time, side="right")) - 1)
        markers.append(
            PauseMarker(
                distance_m=frame["distance_m"][index],
                moving_s=float(moving_s),
                elapsed_s=elapsed_s,
                duration_s=(pause.end_time - pause.start_time).total_seconds(),
            )
        )
    return markers


class ChartAxis(StrEnum):
    DISTANCE = "distance"
    TIME = "time"
    ELAPSED = "elapsed"

    @property
    def column(self) -> str:
        return {self.DISTANCE: "distance_m", self.TIME: "moving_s", self.ELAPSED: "elapsed_s"}[self]

    def available(self, summary: Summary) -> "ChartAxis":
        if self is ChartAxis.DISTANCE and summary.distance_m > 0:
            return self
        if self is not ChartAxis.ELAPSED and summary.moving_s > 0:
            return ChartAxis.TIME
        return ChartAxis.ELAPSED


def chart_frame(activity: Activity) -> pl.DataFrame:
    sport = activity.sport
    records = activity.records
    records = records.with_columns(
        pl.lit(None, dtype).alias(name)
        for name, dtype in STREAM_SCHEMA.items()
        if name not in records
    )
    moving_speed = pl.col("speed") > MOVING_SPEED
    moving = pl.when(moving_speed).then(pl.col("speed"))
    smoothed = records.rolling(
        "timestamp",
        period=dt.timedelta(seconds=PACE_WINDOW_S),
        offset=-dt.timedelta(seconds=PACE_WINDOW_S / 2),
        closed="left",
    ).agg(moving.mean().alias("smoothed_speed"))["smoothed_speed"]
    return records.with_columns(
        elapsed_s=(pl.col("timestamp") - pl.col("timestamp").first()).dt.total_microseconds() / 1e6,
        smoothed_speed=smoothed,
        moving_s=pl.Series(cumulative_moving_time(activity)),
    ).select(
        timestamp=pl.col("timestamp"),
        distance_m=pl.col("distance").forward_fill().fill_null(0.0),
        moving_s=pl.col("moving_s"),
        elapsed_s=pl.col("elapsed_s"),
        pace_s_per_km=pl.when(moving_speed).then(1000 / pl.col("smoothed_speed")),
        speed_mps=pl.when(moving_speed).then(pl.col("smoothed_speed")),
        heart_rate_bpm=pl.when(pl.col("heart_rate") != 0).then(pl.col("heart_rate")),
        altitude_m=pl.col("altitude"),
        cadence_spm=pl.col("cadence")
        if sport.cadence_unit == "steps/min"
        else pl.lit(None, pl.Float64),
        cadence_rpm=pl.col("cadence") if sport.cadence_unit == "rpm" else pl.lit(None, pl.Float64),
        power_w=pl.col("power"),
        ground_contact_time_ms=pl.col("ground_contact_time"),
        vertical_oscillation_mm=pl.col("vertical_oscillation"),
        step_length_m=pl.col("step_length"),
        vertical_ratio_percent=pl.col("vertical_ratio"),
        ground_contact_balance_percent=pl.col("ground_contact_balance"),
        respiration_rate_breaths_per_min=pl.col("respiration_rate"),
        temperature_c=pl.col("temperature"),
        stryd_power_w=pl.col("stryd_power"),
        stryd_form_power_w=pl.col("stryd_form_power"),
        stryd_leg_spring_stiffness_kn_per_m=pl.col("stryd_leg_spring_stiffness"),
        stryd_cadence_spm=pl.col("stryd_cadence"),
        stryd_ground_contact_time_ms=pl.col("stryd_ground_contact_time"),
        stryd_vertical_oscillation_mm=pl.col("stryd_vertical_oscillation"),
        stryd_air_power_w=pl.col("stryd_air_power"),
        stryd_humidity_percent=pl.col("stryd_humidity"),
        stryd_temperature_c=pl.col("stryd_temperature"),
    )


def full_series(frame: pl.DataFrame) -> list[SeriesRow]:
    return [SeriesRow(**row) for row in frame.drop("timestamp").iter_rows(named=True)]


def chart_series(frame: pl.DataFrame, axis: ChartAxis = ChartAxis.DISTANCE) -> list[SeriesRow]:
    if frame.height < 2:
        return []
    if frame.height <= 2 * SERIES_BUCKETS:
        return full_series(frame)
    column = pl.col(axis.column)
    low, high = frame.select(low=column.min(), high=column.max()).row(0)
    span = (high - low) or 1.0
    bucket = ((column - low) / span * SERIES_BUCKETS).floor()
    buckets = (
        frame.with_columns(bucket=bucket.clip(upper_bound=SERIES_BUCKETS - 1))
        .group_by("bucket", maintain_order=True)
        .agg(
            pl.len().alias("samples"),
            pl.col("distance_m", "elapsed_s", "moving_s").first().name.suffix("_first"),
            pl.col("distance_m", "elapsed_s", "moving_s").last().name.suffix("_last"),
            pl.col(SERIES_VALUES).count().name.suffix("_count"),
            pl.col(SERIES_VALUES).min().name.suffix("_min"),
            pl.col(SERIES_VALUES).max().name.suffix("_max"),
            pl.col(SERIES_VALUES).arg_min().name.suffix("_at_min"),
            pl.col(SERIES_VALUES).arg_max().name.suffix("_at_max"),
        )
    )
    rows = []
    for group in buckets.iter_rows(named=True):
        first: dict[str, float | None] = {}
        last: dict[str, float | None] = {}
        for name in SERIES_VALUES:
            lowest, highest = group[f"{name}_min"], group[f"{name}_max"]
            if group[f"{name}_count"] == 1:
                near_start = group[f"{name}_at_min"] * 2 < group["samples"]
                first[name], last[name] = (lowest, None) if near_start else (None, lowest)
                continue
            rising = lowest is None or group[f"{name}_at_min"] <= group[f"{name}_at_max"]
            first[name], last[name] = (lowest, highest) if rising else (highest, lowest)
        rows.append(
            SeriesRow(
                group["distance_m_first"],
                group["elapsed_s_first"],
                group["moving_s_first"],
                **first,
            )
        )
        if group["samples"] > 1:
            rows.append(
                SeriesRow(
                    group["distance_m_last"],
                    group["elapsed_s_last"],
                    group["moving_s_last"],
                    **last,
                )
            )
    return rows


def _bounds(frame: pl.DataFrame, values: pl.Expr) -> Bounds | None:
    low, high = frame.select(values.min(), values.max().alias("high")).row(0)
    return None if low is None else Bounds(low=low, high=high)


def _fenced(name: str) -> pl.Expr:
    values = pl.col(name)
    first, third = values.quantile(0.25, "linear"), values.quantile(0.75, "linear")
    reach = OUTLIER_FENCE * (third - first)
    return values.filter(values.is_between(first - reach, third + reach))


def series_bounds(frame: pl.DataFrame) -> SeriesBounds:
    return SeriesBounds(
        **{
            name: None
            if f"stryd_{name}" in frame and frame[name].equals(frame[f"stryd_{name}"])
            else _bounds(
                frame, _fenced(name) if name in {"speed_mps", "pace_s_per_km"} else pl.col(name)
            )
            for name in SERIES_VALUES
        }
    )
