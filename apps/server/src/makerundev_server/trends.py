import datetime as dt
from collections import deque
from typing import Literal

from makerundev.model import speed_mps
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, load_only

from makerundev_server.db import ActivityRow
from makerundev_server.listing import ActivityFilter, conditions
from makerundev_server.performance_store import effort_times

TrendFigure = Literal[
    "distance_m",
    "elapsed_s",
    "moving_s",
    "pace_s_per_km",
    "speed_mps",
    "elevation_gain_m",
    "elevation_loss_m",
    "avg_heart_rate_bpm",
    "max_heart_rate_bpm",
    "trimp",
    "avg_power_w",
    "max_power_w",
    "avg_cadence_spm",
    "max_cadence_spm",
    "avg_cadence_rpm",
    "max_cadence_rpm",
    "avg_ground_contact_time_ms",
    "avg_vertical_oscillation_mm",
    "avg_step_length_m",
    "avg_vertical_ratio_percent",
    "avg_ground_contact_balance_percent",
    "avg_respiration_rate_breaths_per_min",
    "avg_temperature_c",
    "device_aerobic_training_effect",
    "device_anaerobic_training_effect",
    "device_exercise_load",
    "device_calories_kcal",
    "best_400m_s",
    "best_1000m_s",
    "best_mile_s",
    "best_3000m_s",
    "best_5000m_s",
    "best_10000m_s",
    "best_half_marathon_s",
    "best_marathon_s",
]

EFFORTS = {
    "best_400m_s": 400,
    "best_1000m_s": 1000,
    "best_mile_s": 1609.344,
    "best_3000m_s": 3000,
    "best_5000m_s": 5000,
    "best_10000m_s": 10000,
    "best_half_marathon_s": 21097.5,
    "best_marathon_s": 42195,
}
WINDOW = 7


class TrendPoint(BaseModel):
    activity_id: int
    name: str
    start_time: dt.datetime
    value: float
    rolling_average: float


class ActivityTrend(BaseModel):
    figure: TrendFigure
    window: int
    total: int
    missing: int
    series: list[TrendPoint]


def trend(engine: Engine, filters: ActivityFilter, figure: TrendFigure) -> ActivityTrend:
    column = {
        "avg_heart_rate_bpm": "avg_heart_rate",
        "max_heart_rate_bpm": "max_heart_rate",
        "speed_mps": "pace_s_per_km",
    }.get(figure, figure)
    if figure in EFFORTS:
        column = "best_efforts"
    query = (
        select(ActivityRow)
        .options(
            load_only(
                ActivityRow.id,
                ActivityRow.start_time,
                ActivityRow.name,
                ActivityRow.filename,
                getattr(ActivityRow, column),
                raiseload=True,
            )
        )
        .where(*conditions(filters))
        .order_by(ActivityRow.start_time, ActivityRow.id)
    )
    recent: deque[float] = deque(maxlen=WINDOW)
    points = []
    missing = 0
    with Session(engine) as session:
        for row in session.scalars(query):
            value: float | None
            if figure in EFFORTS:
                value = dict(effort_times(row)).get(EFFORTS[figure])
            elif figure == "speed_mps":
                value = speed_mps(row.pace_s_per_km)
            else:
                value = getattr(row, column)
            if value is None:
                missing += 1
                continue
            recent.append(value)
            points.append(
                TrendPoint(
                    activity_id=row.id,
                    name=row.name or row.filename,
                    start_time=row.start_time,
                    value=value,
                    rolling_average=sum(recent) / len(recent),
                )
            )
    return ActivityTrend(
        figure=figure, window=WINDOW, total=len(points) + missing, missing=missing, series=points
    )
