import calendar
import datetime as dt
import math
from decimal import Decimal
from zoneinfo import ZoneInfo

from makerundev import Sport, format, metrics
from makerundev.model import Activity, LapIntensity, SourceFormat
from pydantic import BaseModel, computed_field
from sqlalchemy import select
from sqlalchemy.orm import Session

from makerundev_server import charts
from makerundev_server.db import ActivityRow
from makerundev_server.performance import COUNTED_SPORTS
from makerundev_server.performance_store import effort_times
from makerundev_server.store import Store


class StudioPoint(BaseModel):
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None


class StudioReps(BaseModel):
    duration_s: int
    distances_m: list[float]


class StudioTotals(BaseModel):
    activities: int
    distance_m: float
    moving_s: float

    @staticmethod
    def empty() -> "StudioTotals":
        return StudioTotals(activities=0, distance_m=0, moving_s=0)

    def add(self, distance: float, moving: float) -> None:
        self.activities += 1
        self.distance_m += distance
        self.moving_s += moving


class StudioRecap(StudioTotals):
    series: list[StudioTotals]

    @computed_field
    def peak(self) -> StudioTotals:
        return StudioTotals(
            activities=max(slot.activities for slot in self.series),
            distance_m=max(slot.distance_m for slot in self.series),
            moving_s=max(slot.moving_s for slot in self.series),
        )

    @classmethod
    def period(cls, count: int) -> "StudioRecap":
        return cls(
            activities=0,
            distance_m=0,
            moving_s=0,
            series=[StudioTotals.empty() for _ in range(count)],
        )

    def record(self, slot: int, distance: float, moving: float) -> None:
        self.add(distance, moving)
        self.series[slot - 1].add(distance, moving)


class StudioBest(BaseModel):
    distance_m: float
    elapsed_s: float
    previous_s: float


class StudioStory(BaseModel):
    month: StudioRecap
    year: StudioRecap
    block: StudioTotals
    previous_block: StudioTotals | None
    personal_best: StudioBest | None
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


def _personal_best(session: Session, row: ActivityRow) -> StudioBest | None:
    if row.sport not in COUNTED_SPORTS or row.excluded_from_performance or not row.best_efforts:
        return None
    query = select(ActivityRow.best_efforts).where(
        ActivityRow.start_time < row.start_time,
        ActivityRow.sport.in_(COUNTED_SPORTS),
        ActivityRow.excluded_from_performance.is_(False),
    )
    prior: dict[float, float] = {}
    for efforts in session.scalars(query):
        for effort in efforts or []:
            distance, elapsed = effort["distance_m"], effort["elapsed_s"]
            if elapsed > 0:
                prior[distance] = min(prior.get(distance, math.inf), elapsed)
    for distance, elapsed in sorted(effort_times(row), reverse=True):
        if distance in prior and 0 < round(elapsed) < round(prior[distance]):
            return StudioBest(distance_m=distance, elapsed_s=elapsed, previous_s=prior[distance])
    return None


def studio_run(
    store: Store, row: ActivityRow, activity: Activity, connect_m: float | None
) -> StudioRun:
    settings = store.athlete_settings()
    zone = ZoneInfo(settings.timezone if settings else "UTC")
    day = row.start_time.astimezone(zone).date()
    month = StudioRecap.period(calendar.monthrange(day.year, day.month)[1])
    year = StudioRecap.period(12)
    block = StudioTotals.empty()
    previous = StudioTotals.empty()
    first = min(day.replace(month=1, day=1), dt.date.fromordinal(max(1, day.toordinal() - 55)))
    last = day.replace(month=12, day=31)
    query = select(ActivityRow.start_time, ActivityRow.distance_m, ActivityRow.moving_s).where(
        ActivityRow.start_time >= dt.datetime.combine(first, dt.time(), zone),
        ActivityRow.start_time <= dt.datetime.combine(last, dt.time.max, zone),
        ActivityRow.sport.in_([sport.value for sport in Sport if sport.is_running]),
    )
    with Session(store.engine) as session:
        best_effort = _personal_best(session, row)
        for start, distance, moving in session.execute(query):
            local = start.astimezone(zone).date()
            if local.year == day.year:
                year.record(local.month, distance, moving)
                if local.month == day.month:
                    month.record(local.day, distance, moving)
            age = (day - local).days
            if 0 <= age < 28:
                block.add(distance, moving)
            elif 28 <= age < 56:
                previous.add(distance, moving)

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
            month=month,
            year=year,
            block=block,
            previous_block=previous if previous.activities else None,
            personal_best=best_effort,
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
