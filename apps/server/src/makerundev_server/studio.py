import datetime as dt
import math
from decimal import Decimal

from makerundev import Sport, format, metrics
from makerundev.model import Activity, LapIntensity, SourceFormat
from pydantic import BaseModel

from makerundev_server import charts
from makerundev_server.db import ActivityRow
from makerundev_server.performance_store import effort_times


class StudioPoint(BaseModel):
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None


class StudioReps(BaseModel):
    duration_s: int
    distances_m: list[float]


class StudioStory(BaseModel):
    distance_m: float
    moving_s: float
    elapsed_s: float
    pace_s_per_km: float | None
    pace_window_s: int
    series: list[StudioPoint]
    split_times_s: list[float]
    fastest_split: int | None
    best_km_s: float | None
    clock_gap_s: int
    reps: StudioReps | None
    connect_distance_m: float | None
    distance_gap_m: int | None
    source_format: SourceFormat


class StudioRun(BaseModel):
    name: str | None
    sport: Sport
    start_time: dt.datetime
    story: StudioStory


def _reps(activity: Activity) -> StudioReps | None:
    work = [lap for lap in activity.laps if lap.intensity == LapIntensity.ACTIVE]
    if len(work) < 2:
        return None
    durations = {round(lap.elapsed_s or 0) for lap in work}
    if len(durations) != 1 or min(durations) <= 0:
        return None
    distances = [lap.distance_m for lap in work if lap.distance_m and lap.distance_m > 0]
    if len(distances) != len(work):
        return None
    return StudioReps(duration_s=durations.pop(), distances_m=distances)


def _displayed_m(metres: float) -> int:
    return int(Decimal(format.distance(metres).split()[0]) * 1000)


def studio_run(row: ActivityRow, activity: Activity, connect_m: float | None) -> StudioRun:
    series = charts.chart_series(charts.chart_frame(activity), charts.ChartAxis.ELAPSED)
    times = [s.moving_s for s in metrics.splits(activity) if s.distance_m == 1000]
    fastest = min((i for i, t in enumerate(times) if t > 0), key=times.__getitem__, default=None)
    best = next((t for d, t in effort_times(row) if d == 1000 and t > 0), None)
    if connect_m is not None and (not math.isfinite(connect_m) or connect_m <= 0):
        connect_m = None
    gap = abs(_displayed_m(connect_m) - _displayed_m(row.distance_m)) if connect_m else None
    return StudioRun(
        name=row.name,
        sport=activity.sport,
        start_time=row.start_time,
        story=StudioStory(
            distance_m=row.distance_m,
            moving_s=row.moving_s,
            elapsed_s=row.elapsed_s,
            pace_s_per_km=row.pace_s_per_km,
            pace_window_s=charts.PACE_WINDOW_S,
            series=[
                StudioPoint(
                    distance_m=p.distance_m,
                    elapsed_s=p.elapsed_s,
                    moving_s=p.moving_s,
                    pace_s_per_km=p.pace_s_per_km,
                )
                for p in series
            ],
            split_times_s=times,
            fastest_split=fastest + 1 if fastest is not None else None,
            best_km_s=best,
            clock_gap_s=round(row.elapsed_s) - round(row.moving_s),
            reps=_reps(activity),
            connect_distance_m=connect_m,
            distance_gap_m=gap,
            source_format=row.source_format,
        ),
    )
