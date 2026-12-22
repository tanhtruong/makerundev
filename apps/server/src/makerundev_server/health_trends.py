import datetime as dt
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum
from statistics import fmean

from pydantic import BaseModel
from sqlalchemy import Select, or_, select
from sqlalchemy.orm import Session

from makerundev_server.charts import Bounds
from makerundev_server.db import HealthDayRow
from makerundev_server.training import RANGES, Range

DAY = dt.timedelta(days=1)
BASELINE = 28 * DAY


class HealthField(StrEnum):
    SLEEP = "sleep_s"
    HRV = "hrv_ms"
    RESTING_HR = "resting_heart_rate_bpm"
    BATTERY_HIGH = "body_battery_high"
    BATTERY_LOW = "body_battery_low"
    STRESS = "average_stress"
    VO2_MAX = "vo2_max_ml_per_kg_min"
    WEIGHT = "weight_kg"


class HealthSeries(BaseModel):
    field: HealthField
    bounds: Bounds
    today: float | None
    baseline: float | None
    values: list[float | None]


class HealthTrends(BaseModel):
    dates: list[dt.date]
    series: list[HealthSeries]


def recorded(today: dt.date) -> Select[HealthDayRow]:
    return select(HealthDayRow).where(
        HealthDayRow.day <= today,
        or_(*(getattr(HealthDayRow, field).is_not(None) for field in HealthField)),
    )


def trends(session: Session, today: dt.date, days: Range) -> HealthTrends:
    span = RANGES[days]
    first = session.scalar(
        recorded(today).with_only_columns(HealthDayRow.day).order_by(HealthDayRow.day).limit(1)
    )
    if first is None:
        return HealthTrends(dates=[], series=[])
    start = today - (span - 1) * DAY if span else first
    dates = [start + i * DAY for i in range((today - start).days + 1)]
    rows = daily_readings(session, start, today)
    return HealthTrends(dates=dates, series=rows.series(dates, HealthField))


@dataclass(frozen=True, slots=True)
class DailyReadings:
    today: dt.date
    rows: dict[dt.date, HealthDayRow]

    def recorded_dates(self, fields: Iterable[HealthField]) -> set[dt.date]:
        return {
            day
            for day, row in self.rows.items()
            if any(getattr(row, field) is not None for field in fields)
        }

    def series(self, dates: list[dt.date], fields: Iterable[HealthField]) -> list[HealthSeries]:
        if not self.rows:
            return []
        lines = []
        for field in fields:
            values = [getattr(self.rows.get(day), field, None) for day in dates]
            prior = [
                value
                for day, row in self.rows.items()
                if self.today - BASELINE <= day < self.today
                and (value := getattr(row, field)) is not None
            ]
            readings = [v for v in values if v is not None]
            if readings:
                low, high = min(readings), max(readings)
                padding = max(300 if field == HealthField.SLEEP else 1, (high - low) * 0.1)
                bounds = Bounds(low=max(0, low - padding), high=high + padding)
                lines.append(
                    HealthSeries(
                        field=field,
                        bounds=bounds,
                        today=getattr(self.rows.get(self.today), field, None),
                        baseline=fmean(prior) if prior else None,
                        values=values,
                    )
                )
        return lines


def daily_readings(session: Session, start: dt.date, today: dt.date) -> DailyReadings:
    since = min(start, today - BASELINE)
    rows = session.scalars(recorded(today).where(HealthDayRow.day >= since))
    return DailyReadings(today, {row.day: row for row in rows})
