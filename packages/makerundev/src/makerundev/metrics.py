import datetime as dt
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import Any

import numpy as np
import polars as pl

from makerundev.model import Activity, Sport, speed_mps

FloatArray = np.ndarray[Any, np.dtype[np.float64]]
IndexArray = np.ndarray[Any, np.dtype[np.intp]]

MAX_GAP_S = 30.0
MOVING_SPEED_MPS = 0.5
ELEVATION_THRESHOLD_M = 3.0
GRADE_WINDOW_M = 60.0
SPLIT_REMAINDER_MIN_M = 10.0
RIDE_SPLIT_UNITS = 5
MAX_RUNNING_GRADE = 0.45
MINETTI_COST = (155.4, -30.4, -43.3, 46.3, 19.5, 3.6)
FLAT_RUNNING_COST_J_PER_KG_M = 0.98
CLIMB_EFFICIENCY_PERCENT = (45.6, 1.16)
GRAVITY_MPS2 = 9.81
AIR_DENSITY_KG_M3 = 1.205
DRAG_AREA_M2 = 0.24
BODY_MASS_RANGE_KG = (30, 200)
FITNESS_DAYS = 42
FATIGUE_DAYS = 7
BANISTER_MALE = (0.64, 1.92)
BANISTER_FEMALE = (0.86, 1.67)
DEFAULT_ZONE_THRESHOLDS = (60.0, 70.0, 80.0, 90.0)
DEFAULT_EFFORT_DISTANCES_M = (400.0, 1000.0, 1609.344, 3000.0, 5000.0, 10000.0, 21097.5, 42195.0)
CRITICAL_SPEED_WINDOW_S = (120.0, 1200.0)
VDOT_WINDOW_S = (180.0, 18000.0)


class ZoneModel(StrEnum):
    MAX_HR_PERCENT = "max_hr_percent"
    HR_RESERVE_PERCENT = "hr_reserve_percent"


@dataclass(frozen=True, slots=True)
class Summary:
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None
    grade_adjusted_pace_s_per_km: float | None
    avg_heart_rate: float | None
    max_heart_rate: float | None
    avg_cadence: float | None
    avg_power: float | None
    avg_ground_contact_time: float | None
    avg_vertical_oscillation: float | None
    avg_step_length: float | None
    elevation_gain_m: float | None
    elevation_loss_m: float | None
    max_cadence: float | None = None
    max_power: float | None = None
    avg_temperature: float | None = None
    avg_vertical_ratio: float | None = None
    avg_ground_contact_balance: float | None = None
    avg_respiration_rate: float | None = None

    @property
    def speed_mps(self) -> float | None:
        return speed_mps(self.pace_s_per_km)


@dataclass(frozen=True, slots=True)
class Split:
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None

    @property
    def speed_mps(self) -> float | None:
        return speed_mps(self.pace_s_per_km)


@dataclass(frozen=True, slots=True)
class CriticalSpeed:
    speed_mps: float
    d_prime_m: float


@dataclass(frozen=True, slots=True)
class _Intervals:
    seconds: FloatArray
    meters: FloatArray
    recording: np.ndarray[Any, np.dtype[np.bool_]]
    moving: np.ndarray[Any, np.dtype[np.bool_]]


def _column(activity: Activity, name: str) -> FloatArray:
    if name not in activity.records.columns:
        return np.full(activity.records.height, np.nan)
    values: FloatArray = activity.records[name].cast(pl.Float64).fill_null(np.nan).to_numpy()
    return values


def _measured(activity: Activity, name: str) -> FloatArray:
    values = _column(activity, name)
    measured: FloatArray = np.where(values == 0, np.nan, values)
    return measured


def _elapsed(activity: Activity) -> FloatArray:
    micros: FloatArray = activity.records["timestamp"].dt.epoch("us").to_numpy().astype(np.float64)
    elapsed: FloatArray = (micros - micros[0]) / 1e6
    return elapsed


def _intervals(activity: Activity) -> _Intervals:
    seconds = np.diff(_elapsed(activity))
    meters = np.diff(_column(activity, "distance"))
    recording = seconds <= MAX_GAP_S
    with np.errstate(divide="ignore", invalid="ignore"):
        moving = recording & (meters / seconds >= MOVING_SPEED_MPS)
    return _Intervals(seconds, meters, recording, moving)


def _weighted_mean(values: FloatArray, weights: FloatArray) -> float | None:
    mask = ~np.isnan(values) & (weights > 0)
    if not mask.any():
        return None
    return float(np.average(values[mask], weights=weights[mask]))


def _maximum(values: FloatArray) -> float | None:
    return float(np.nanmax(values)) if not np.isnan(values).all() else None


def summarize(activity: Activity) -> Summary:
    steps = _intervals(activity)
    moving_weights = np.where(steps.moving, steps.seconds, 0.0)
    distance = float(np.nansum(steps.meters))
    moving_s = float(moving_weights.sum())
    heart_rate = _column(activity, "heart_rate")
    cadence = _column(activity, "cadence")
    power = _column(activity, "power")
    altitude = _column(activity, "altitude")
    change = elevation_change(altitude)
    gain, loss = change if change is not None else (None, None)
    return Summary(
        distance_m=distance,
        elapsed_s=float(_elapsed(activity)[-1]),
        moving_s=moving_s,
        pace_s_per_km=moving_s / (distance / 1000) if distance > 0 else None,
        grade_adjusted_pace_s_per_km=_grade_adjusted_pace(activity, steps, altitude),
        avg_heart_rate=_weighted_mean(heart_rate[:-1], moving_weights),
        max_heart_rate=_maximum(heart_rate),
        avg_cadence=_weighted_mean(cadence[:-1], moving_weights),
        max_cadence=_maximum(cadence),
        avg_power=_weighted_mean(power[:-1], moving_weights),
        max_power=_maximum(power),
        avg_temperature=_weighted_mean(_column(activity, "temperature")[:-1], moving_weights),
        avg_vertical_ratio=_weighted_mean(
            _measured(activity, "vertical_ratio")[:-1], moving_weights
        ),
        avg_ground_contact_balance=_weighted_mean(
            _measured(activity, "ground_contact_balance")[:-1], moving_weights
        ),
        avg_respiration_rate=_weighted_mean(
            _measured(activity, "respiration_rate")[:-1], moving_weights
        ),
        avg_ground_contact_time=_weighted_mean(
            _measured(activity, "ground_contact_time")[:-1], moving_weights
        ),
        avg_vertical_oscillation=_weighted_mean(
            _measured(activity, "vertical_oscillation")[:-1], moving_weights
        ),
        avg_step_length=_weighted_mean(_measured(activity, "step_length")[:-1], moving_weights),
        elevation_gain_m=gain,
        elevation_loss_m=loss,
    )


def grade_adjusted_pace(activity: Activity) -> float | None:
    return _grade_adjusted_pace(activity, _intervals(activity), _column(activity, "altitude"))


def _grade_adjusted_pace(
    activity: Activity, steps: _Intervals, altitude: FloatArray
) -> float | None:
    blocks = _moving_grades(activity, steps, altitude)
    if blocks is None:
        return None
    equivalent_m = 0.0
    seconds = 0.0
    for block, grade in blocks:
        cost = np.polyval(MINETTI_COST, grade)
        equivalent_m += float(np.sum(steps.meters[block] * cost)) / MINETTI_COST[-1]
        seconds += float(steps.seconds[block].sum())
    return seconds * 1000 / equivalent_m


def estimated_power(activity: Activity, body_mass_kg: float) -> float | None:
    steps = _intervals(activity)
    blocks = _moving_grades(activity, steps, _column(activity, "altitude"))
    if blocks is None:
        return None
    on_treadmill = activity.sport is Sport.TREADMILL_RUNNING
    drag = 0.0 if on_treadmill else AIR_DENSITY_KG_M3 * DRAG_AREA_M2 / 2
    offset, slope = CLIMB_EFFICIENCY_PERCENT
    joules = 0.0
    seconds = 0.0
    for block, grade in blocks:
        meters = steps.meters[block]
        durations = steps.seconds[block]
        percent = grade * 100
        cost = (
            FLAT_RUNNING_COST_J_PER_KG_M + grade * GRAVITY_MPS2 * (offset + slope * percent) / 100
        )
        joules += float(np.sum(cost * body_mass_kg * meters + drag * meters**3 / durations**2))
        seconds += float(durations.sum())
    return joules / seconds


def _moving_grades(
    activity: Activity, steps: _Intervals, altitude: FloatArray
) -> list[tuple[IndexArray, FloatArray]] | None:
    if not activity.sport.is_running:
        return None
    moving = np.flatnonzero(steps.moving)
    if moving.size == 0:
        return None
    if not (np.isfinite(altitude[moving]) & np.isfinite(altitude[moving + 1])).all():
        return None
    blocks = []
    for block in np.split(moving, np.flatnonzero(np.diff(moving) > 1) + 1):
        distance = np.concatenate(([0.0], np.cumsum(steps.meters[block])))
        heights = altitude[np.append(block, block[-1] + 1)]
        grade = np.clip(_window_grade(distance, heights), -MAX_RUNNING_GRADE, MAX_RUNNING_GRADE)
        blocks.append((block, grade))
    return blocks


def _window_grade(distance: FloatArray, heights: FloatArray) -> FloatArray:
    total = distance[-1]
    centres = (distance[:-1] + distance[1:]) / 2
    left = np.clip(centres - GRADE_WINDOW_M / 2, 0.0, max(0.0, total - GRADE_WINDOW_M))
    right = np.minimum(left + GRADE_WINDOW_M, total)
    rise = np.interp(right, distance, heights) - np.interp(left, distance, heights)
    grade: FloatArray = rise / (right - left)
    return grade


def elevation_change(
    altitudes: Sequence[float] | FloatArray, threshold_m: float = ELEVATION_THRESHOLD_M
) -> tuple[float, float] | None:
    values = [round(float(a) * 1000) for a in altitudes if not np.isnan(a)]
    if len(values) < 2:
        return None
    threshold_mm = round(threshold_m * 1000)
    gain = loss = 0
    pivot = candidate = values[0]
    trend = 0
    for altitude in values[1:]:
        if trend == 0:
            if abs(altitude - pivot) >= threshold_mm:
                trend = 1 if altitude > pivot else -1
                candidate = altitude
        elif trend == 1:
            if altitude > candidate:
                candidate = altitude
            elif candidate - altitude >= threshold_mm:
                gain += candidate - pivot
                pivot, candidate, trend = candidate, altitude, -1
        elif altitude < candidate:
            candidate = altitude
        elif altitude - candidate >= threshold_mm:
            loss += pivot - candidate
            pivot, candidate, trend = candidate, altitude, 1
    if trend == 1:
        gain += candidate - pivot
    elif trend == -1:
        loss += pivot - candidate
    return gain / 1000, loss / 1000


def _at_distance(distance: FloatArray, values: FloatArray, targets: FloatArray) -> FloatArray:
    after = np.searchsorted(distance, targets, side="left")
    before = after - 1
    fraction = (targets - distance[before]) / (distance[after] - distance[before])
    interpolated: FloatArray = values[before] + fraction * (values[after] - values[before])
    return interpolated


def best_efforts(
    activity: Activity, distances_m: Sequence[float] = DEFAULT_EFFORT_DISTANCES_M
) -> dict[float, float]:
    elapsed = _elapsed(activity)
    distance = _column(activity, "distance")
    efforts: dict[float, float] = {}
    for target in distances_m:
        ends = distance + target
        starts = np.flatnonzero(ends <= distance[-1])
        if starts.size == 0:
            continue
        finish = _at_distance(distance, elapsed, ends[starts])
        efforts[target] = float(np.min(finish - elapsed[starts]))
    return efforts


def critical_speed(efforts: Mapping[float, float]) -> CriticalSpeed | None:
    shortest, longest = CRITICAL_SPEED_WINDOW_S
    kept = {d: t for d, t in efforts.items() if shortest <= t <= longest}
    times = np.array(list(kept.values()), dtype=np.float64)
    distances = np.array(list(kept.keys()), dtype=np.float64)
    if np.unique(times).size < 2:
        return None
    offsets = times - times.mean()
    speed = float(np.sum(offsets * (distances - distances.mean())) / np.sum(offsets * offsets))
    d_prime = float(distances.mean() - speed * times.mean())
    if speed <= 0 or d_prime <= 0:
        return None
    return CriticalSpeed(speed_mps=speed, d_prime_m=d_prime)


def vdot(distance_m: float, time_s: float) -> float | None:
    shortest, longest = VDOT_WINDOW_S
    if not (distance_m > 0 and math.isfinite(distance_m) and shortest <= time_s <= longest):
        return None
    minutes = time_s / 60
    speed_m_per_min = distance_m / minutes
    oxygen_cost = -4.60 + 0.182258 * speed_m_per_min + 0.000104 * speed_m_per_min**2
    sustained_fraction = (
        0.8 + 0.1894393 * math.exp(-0.012778 * minutes) + 0.2989558 * math.exp(-0.1932605 * minutes)
    )
    result = oxygen_cost / sustained_fraction
    return result if result > 0 else None


def split_length_m(sport: Sport, unit_m: float = 1000.0) -> float:
    return unit_m * RIDE_SPLIT_UNITS if sport.shows_speed else unit_m


def select_range(activity: Activity, start_s: float, end_s: float) -> Activity:
    times = activity.records["timestamp"]
    origin = times[0]
    duration = (times[-1] - origin).total_seconds()
    if not 0 <= start_s < end_s <= duration:
        raise ValueError("range must be inside the activity")
    left = int(times.search_sorted(origin + dt.timedelta(seconds=start_s)))
    right = int(times.search_sorted(origin + dt.timedelta(seconds=end_s), side="right"))
    if right - left < 2:
        raise ValueError("range must include two records")
    return Activity(
        sport=activity.sport,
        start_time=times[left],
        records=activity.records.slice(left, right - left),
    )


def cumulative_moving_time(activity: Activity) -> FloatArray:
    steps = _intervals(activity)
    moving: FloatArray = np.concatenate(
        ([0.0], np.cumsum(np.where(steps.moving, steps.seconds, 0.0)))
    )
    return moving


def splits(activity: Activity, every_m: float | None = None) -> list[Split]:
    if every_m is None:
        every_m = split_length_m(activity.sport)
    distance = _column(activity, "distance")
    total = distance[-1] - distance[0]
    if total <= 0:
        return []
    elapsed = _elapsed(activity)
    moving = cumulative_moving_time(activity)
    marks = np.arange(1, int(total // every_m) + 1) * every_m
    marks = marks[total - marks >= SPLIT_REMAINDER_MIN_M]
    ends_m = np.append(marks, total)
    ends_elapsed = np.append(_at_distance(distance, elapsed, distance[0] + marks), elapsed[-1])
    ends_moving = np.append(_at_distance(distance, moving, distance[0] + marks), moving[-1])
    result = []
    for meters, elapsed_s, moving_s in zip(
        np.diff(ends_m, prepend=0.0),
        np.diff(ends_elapsed, prepend=0.0),
        np.diff(ends_moving, prepend=0.0),
        strict=True,
    ):
        result.append(
            Split(
                distance_m=float(meters),
                elapsed_s=float(elapsed_s),
                moving_s=float(moving_s),
                pace_s_per_km=float(moving_s / (meters / 1000)) if moving_s > 0 else None,
            )
        )
    return result


def zone_boundaries_bpm(
    thresholds_percent: Sequence[float], model: ZoneModel, max_hr: int, resting_hr: int
) -> list[float]:
    floor, span = 0, max_hr
    if model is ZoneModel.HR_RESERVE_PERCENT:
        floor, span = resting_hr, max_hr - resting_hr
    return [floor + span * threshold / 100 for threshold in thresholds_percent]


def _heart_rate_intervals(activity: Activity) -> tuple[FloatArray, FloatArray] | None:
    steps = _intervals(activity)
    heart_rate = _column(activity, "heart_rate")[:-1]
    mask = steps.recording & ~np.isnan(heart_rate) & (steps.seconds > 0)
    if not mask.any():
        return None
    return steps.seconds[mask], heart_rate[mask]


def time_in_zones(activity: Activity, boundaries_bpm: Sequence[float]) -> list[float] | None:
    intervals = _heart_rate_intervals(activity)
    if intervals is None:
        return None
    seconds, heart_rate = intervals
    zones = np.searchsorted(np.asarray(boundaries_bpm, dtype=np.float64), heart_rate, "right")
    totals = np.bincount(zones, weights=seconds, minlength=len(boundaries_bpm) + 1)
    return [float(total) for total in totals]


def trimp(
    activity: Activity,
    resting_hr: float,
    max_hr: float,
    coefficients: tuple[float, float] = BANISTER_MALE,
) -> float | None:
    intervals = _heart_rate_intervals(activity)
    if intervals is None:
        return None
    seconds, heart_rate = intervals
    reserve = np.clip((heart_rate - resting_hr) / (max_hr - resting_hr), 0.0, 1.0)
    factor, exponent = coefficients
    return float(np.sum(seconds / 60 * reserve * factor * np.exp(exponent * reserve)))


def aerobic_decoupling(activity: Activity) -> float | None:
    if not activity.sport.is_running:
        return None
    steps = _intervals(activity)
    heart_rate = _column(activity, "heart_rate")[:-1]
    mask = steps.moving & ~np.isnan(heart_rate)
    if not mask.any():
        return None
    seconds, meters, heart_rate = steps.seconds[mask], steps.meters[mask], heart_rate[mask]
    started = np.cumsum(seconds) - seconds
    first = started < seconds.sum() / 2
    halves = [first, ~first]
    if not all(half.any() for half in halves):
        return None
    efficiency = [
        (meters[half].sum() / seconds[half].sum())
        / np.average(heart_rate[half], weights=seconds[half])
        for half in halves
    ]
    return float((efficiency[0] - efficiency[1]) / efficiency[0] * 100)


def training_load(
    daily_loads: Mapping[dt.date, float],
    start: dt.date | None = None,
    end: dt.date | None = None,
) -> pl.DataFrame:
    first = start or min(daily_loads)
    last = end or max(daily_loads)
    days = [first + dt.timedelta(days=offset) for offset in range((last - first).days + 1)]
    fitness = fatigue = 0.0
    rows = []
    for day in days:
        load = daily_loads.get(day, 0.0)
        fitness += (load - fitness) / FITNESS_DAYS
        fatigue += (load - fatigue) / FATIGUE_DAYS
        form = fitness - fatigue
        rows.append(
            {"date": day, "load": load, "fitness": fitness, "fatigue": fatigue, "form": form}
        )
    return pl.DataFrame(
        rows,
        schema={
            "date": pl.Date(),
            "load": pl.Float64(),
            "fitness": pl.Float64(),
            "fatigue": pl.Float64(),
            "form": pl.Float64(),
        },
    )
