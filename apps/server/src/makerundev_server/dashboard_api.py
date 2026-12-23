import datetime as dt
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Query, Response
from fastapi.exceptions import RequestValidationError
from makerundev import Sport
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from makerundev_server.api import operation_id
from makerundev_server.db import ActivityRow
from makerundev_server.store import Store
from makerundev_server.training_load import Clock

DAY = dt.timedelta(days=1)
WEEK = 7 * DAY
WEEKS = 8


class TrainingTotals(BaseModel):
    distance_m: float
    moving_s: float
    elevation_gain_m: float | None
    activities: int

    @classmethod
    def empty(cls) -> "TrainingTotals":
        return cls(distance_m=0, moving_s=0, elevation_gain_m=None, activities=0)

    def add(self, distance: float, moving: float, climb: float | None) -> None:
        self.distance_m += distance
        self.moving_s += moving
        if not self.activities:
            self.elevation_gain_m = climb
        elif self.elevation_gain_m is not None:
            self.elevation_gain_m = None if climb is None else self.elevation_gain_m + climb
        self.activities += 1


class DashboardDay(BaseModel):
    date: dt.date
    activities: int
    distance_m: float | None
    previous_m: float


class DashboardWeek(BaseModel):
    start: dt.date
    distance_m: float


class Dashboard(BaseModel):
    timezone: str
    today: dt.date
    through: dt.date
    totals: TrainingTotals
    previous: TrainingTotals
    days: list[DashboardDay]
    weeks: list[DashboardWeek]


def router(store: Store, clock: Clock) -> APIRouter:
    api = APIRouter(prefix="/api", generate_unique_id_function=operation_id)

    @api.get("/dashboard", tags=["dashboard"])
    def get_dashboard(
        response: Response,
        week: dt.date | None = None,
        sport: Annotated[list[Sport] | None, Query()] = None,
    ) -> Dashboard:
        response.headers["Cache-Control"] = "no-store"
        settings = store.athlete_settings()
        zone = ZoneInfo(settings.timezone if settings else "UTC")
        today = clock().astimezone(zone).date()
        if week and week.year == 1:
            raise RequestValidationError(
                [
                    {
                        "loc": ("query", "week"),
                        "msg": "week must be in year 2 or later",
                        "type": "value_error",
                        "input": week,
                    }
                ]
            )
        anchor = min(week or today, today)
        start = anchor - anchor.weekday() * DAY
        through = min(today, start + 6 * DAY)
        first = start - (WEEKS - 1) * WEEK
        query = select(
            ActivityRow.start_time,
            ActivityRow.distance_m,
            ActivityRow.moving_s,
            ActivityRow.elevation_gain_m,
        ).where(
            ActivityRow.start_time >= dt.datetime.combine(first, dt.time(), zone),
            ActivityRow.start_time < dt.datetime.combine(through + DAY, dt.time(), zone),
        )
        if sport:
            query = query.where(ActivityRow.sport.in_([item.value for item in sport]))
        totals = TrainingTotals.empty()
        previous = TrainingTotals.empty()
        daily = {first + i * DAY: TrainingTotals.empty() for i in range(WEEKS * 7)}
        with Session(store.engine) as session:
            for timestamp, distance, moving, climb in session.execute(query):
                date = timestamp.astimezone(zone).date()
                daily[date].add(distance, moving, climb)
                if date >= start:
                    totals.add(distance, moving, climb)
                elif start - WEEK <= date <= through - WEEK:
                    previous.add(distance, moving, climb)

        return Dashboard(
            timezone=zone.key,
            today=today,
            through=through,
            totals=totals,
            previous=previous,
            days=[
                DashboardDay(
                    date=date,
                    activities=day.activities,
                    distance_m=day.distance_m if date <= today else None,
                    previous_m=daily[date - WEEK].distance_m,
                )
                for date, day in daily.items()
                if date >= start
            ],
            weeks=[
                DashboardWeek(
                    start=monday,
                    distance_m=sum(daily[monday + i * DAY].distance_m for i in range(7)),
                )
                for monday in (first + offset * WEEK for offset in range(WEEKS))
            ],
        )

    return api
