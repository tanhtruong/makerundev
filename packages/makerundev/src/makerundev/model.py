import datetime as dt
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, Literal

import numpy as np
import polars as pl

from makerundev.errors import ActivityFileError

SourceFormat = Literal["fit", "gpx", "tcx", "strava", "rows"]

EARTH_RADIUS_M = 6_371_008.8

STREAM_SCHEMA: dict[str, pl.DataType] = {
    "timestamp": pl.Datetime("us", "UTC"),
    "latitude": pl.Float64(),
    "longitude": pl.Float64(),
    "distance": pl.Float64(),
    "speed": pl.Float64(),
    "altitude": pl.Float64(),
    "heart_rate": pl.Float64(),
    "cadence": pl.Float64(),
    "power": pl.Float64(),
    "temperature": pl.Float64(),
    "ground_contact_time": pl.Float64(),
    "vertical_oscillation": pl.Float64(),
    "step_length": pl.Float64(),
    "vertical_ratio": pl.Float64(),
    "ground_contact_balance": pl.Float64(),
    "respiration_rate": pl.Float64(),
    "stryd_power": pl.Float64(),
    "stryd_form_power": pl.Float64(),
    "stryd_leg_spring_stiffness": pl.Float64(),
    "stryd_cadence": pl.Float64(),
    "stryd_ground_contact_time": pl.Float64(),
    "stryd_vertical_oscillation": pl.Float64(),
    "stryd_air_power": pl.Float64(),
    "stryd_humidity": pl.Float64(),
    "stryd_temperature": pl.Float64(),
}


def speed_mps(pace_s_per_km: float | None) -> float | None:
    return 1000 / pace_s_per_km if pace_s_per_km else None


def seconds_per_km(seconds: float, distance_m: float) -> float | None:
    return seconds / (distance_m / 1000) if distance_m > 0 else None


class Sport(StrEnum):
    RUNNING = "running"
    TRAIL_RUNNING = "trail_running"
    TREADMILL_RUNNING = "treadmill_running"
    WALKING = "walking"
    HIKING = "hiking"
    CYCLING = "cycling"
    SWIMMING = "swimming"
    OTHER = "other"

    @property
    def is_running(self) -> bool:
        return self in {Sport.RUNNING, Sport.TRAIL_RUNNING, Sport.TREADMILL_RUNNING}

    @property
    def cadence_unit(self) -> Literal["steps/min", "rpm"] | None:
        if self.is_running or self in (Sport.HIKING, Sport.WALKING):
            return "steps/min"
        if self is Sport.CYCLING:
            return "rpm"
        return None

    @property
    def shows_speed(self) -> bool:
        return self is Sport.CYCLING


class LapTrigger(StrEnum):
    MANUAL = "manual"
    DISTANCE = "distance"
    TIME = "time"
    POSITION = "position"
    HEART_RATE = "heart_rate"
    END = "end"
    OTHER = "other"


class LapIntensity(StrEnum):
    ACTIVE = "active"
    REST = "rest"
    WARMUP = "warmup"
    COOLDOWN = "cooldown"
    RECOVERY = "recovery"
    OTHER = "other"


@dataclass(frozen=True, slots=True)
class SwimLength:
    is_rest: bool
    stroke: str | None
    stroke_count: int | None
    duration_s: float | None
    pace_s_per_100m: float | None


@dataclass(frozen=True, slots=True)
class PoolSwim:
    pool_length_m: float | None
    active_lengths: int
    stroke_count: int | None
    active_s: float | None
    pace_s_per_100m: float | None
    lengths: tuple[SwimLength, ...]


@dataclass(frozen=True, slots=True)
class DeviceFigures:
    aerobic_training_effect: float | None
    anaerobic_training_effect: float | None
    exercise_load: float | None
    calories_kcal: int | None

    @property
    def recorded(self) -> bool:
        return any(
            value is not None
            for value in (
                self.aerobic_training_effect,
                self.anaerobic_training_effect,
                self.exercise_load,
                self.calories_kcal,
            )
        )


@dataclass(frozen=True, slots=True)
class Sensor:
    kind: str
    name: str | None
    battery: str | None


@dataclass(frozen=True, slots=True)
class WorkoutTarget:
    unit: Literal["m/s", "bpm", "W", "steps/min", "rpm"]
    low: float
    high: float


@dataclass(frozen=True, slots=True)
class WorkoutStep:
    intensity: LapIntensity | None
    duration_s: float | None
    distance_m: float | None
    open_end: bool
    target: WorkoutTarget | None
    repeat_count: int | None
    steps: tuple["WorkoutStep", ...]


@dataclass(frozen=True, slots=True)
class Workout:
    name: str | None
    steps: tuple[WorkoutStep, ...]


@dataclass(frozen=True, slots=True)
class Pause:
    start_time: dt.datetime
    end_time: dt.datetime


@dataclass(frozen=True, slots=True)
class Lap:
    start_time: dt.datetime
    elapsed_s: float | None = None
    distance_m: float | None = None
    trigger: LapTrigger | None = None
    intensity: LapIntensity | None = None

    @property
    def pace_s_per_km(self) -> float | None:
        if self.elapsed_s is None or not self.distance_m:
            return None
        return self.elapsed_s / self.distance_m * 1000

    @property
    def speed_mps(self) -> float | None:
        return speed_mps(self.pace_s_per_km)


@dataclass(frozen=True, slots=True)
class Activity:
    sport: Sport
    start_time: dt.datetime
    records: pl.DataFrame
    source_format: SourceFormat = "rows"
    device: str | None = None
    laps: tuple[Lap, ...] = ()
    name: str | None = None
    pauses: tuple[Pause, ...] = ()
    sensors: tuple[Sensor, ...] = ()
    workout: Workout | None = None
    device_figures: DeviceFigures | None = None
    pool_swim: PoolSwim | None = None

    @classmethod
    def from_rows(
        cls,
        rows: Iterable[Mapping[str, Any]],
        sport: Sport,
        source_format: SourceFormat = "rows",
        device: str | None = None,
        start_time: dt.datetime | None = None,
        laps: Iterable[Lap] = (),
        name: str | None = None,
        pauses: tuple[Pause, ...] = (),
        sensors: tuple[Sensor, ...] = (),
        workout: Workout | None = None,
        device_figures: DeviceFigures | None = None,
        pool_swim: PoolSwim | None = None,
    ) -> "Activity":
        records = normalize_records(rows)
        first: dt.datetime = records["timestamp"][0]
        return cls(
            sport=sport,
            start_time=start_time or first,
            records=records,
            source_format=source_format,
            device=device,
            laps=tuple(sorted(laps, key=lambda lap: lap.start_time)),
            name=name,
            pool_swim=pool_swim,
            device_figures=device_figures,
            workout=workout,
            sensors=sensors,
            pauses=pauses,
        )


def normalize_records(rows: Iterable[Mapping[str, Any]]) -> pl.DataFrame:
    frame = pl.from_dicts(list(rows), schema=STREAM_SCHEMA, strict=False)
    frame = (
        frame.filter(pl.col("timestamp").is_not_null())
        .sort("timestamp")
        .unique("timestamp", keep="first", maintain_order=True)
    )
    if frame.is_empty():
        raise ActivityFileError("the file contains no timestamped records")
    if frame["distance"].null_count() == frame.height:
        frame = frame.with_columns(distance=pl.Series(_distance_from_positions(frame)))
    frame = frame.with_columns(pl.col("distance").forward_fill().fill_null(0.0).cum_max())
    if frame["speed"].null_count() == frame.height:
        seconds = pl.col("timestamp").diff().dt.total_microseconds() / 1e6
        frame = frame.with_columns(speed=pl.col("distance").diff() / seconds)
    return frame


def _distance_from_positions(frame: pl.DataFrame) -> np.ndarray[Any, np.dtype[np.float64]]:
    lat = np.radians(frame["latitude"].to_numpy().astype(np.float64))
    lon = np.radians(frame["longitude"].to_numpy().astype(np.float64))
    lat, lon = _forward_fill(lat), _forward_fill(lon)
    dlat = np.diff(lat)
    dlon = np.diff(lon)
    a = np.sin(dlat / 2) ** 2 + np.cos(lat[:-1]) * np.cos(lat[1:]) * np.sin(dlon / 2) ** 2
    steps = 2 * EARTH_RADIUS_M * np.arcsin(np.sqrt(a))
    return np.concatenate([[0.0], np.cumsum(np.nan_to_num(steps))])


def _forward_fill(
    values: np.ndarray[Any, np.dtype[np.float64]],
) -> np.ndarray[Any, np.dtype[np.float64]]:
    valid = ~np.isnan(values)
    index = np.where(valid, np.arange(values.size), 0)
    np.maximum.accumulate(index, out=index)
    return values[index]
