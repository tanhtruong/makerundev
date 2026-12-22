import datetime as dt
from typing import Annotated, Any

import httpx2
from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from makerundev_server.api import DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, Problem, operation_id
from makerundev_server.db import HealthDayRow
from makerundev_server.garmin import GarminClient
from makerundev_server.garmin_settings import GarminSettingsPreview, preview
from makerundev_server.health_sync import HealthSync, Outcome, local_today, progress
from makerundev_server.health_trends import HealthTrends, recorded, trends
from makerundev_server.store import Store
from makerundev_server.sync_api import foreground_worker, run_in_background
from makerundev_server.sync_errors import RateLimited, SyncError
from makerundev_server.sync_state import Disconnected
from makerundev_server.training import DEFAULT_RANGE, Range
from makerundev_server.training_load import Clock


class HealthDay(BaseModel):
    day: dt.date
    sleep_s: int | None
    hrv_ms: int | None
    resting_heart_rate_bpm: int | None
    body_battery_high: int | None
    body_battery_low: int | None
    average_stress: int | None
    weight_kg: float | None
    vo2_max_ml_per_kg_min: float | None


class HealthPage(BaseModel):
    items: list[HealthDay]
    total: int


class HealthStatus(BaseModel):
    available: bool
    syncing: bool
    requests: int
    remaining: int
    outcome: Outcome | None
    last_sync_at: dt.datetime | None
    resume_at: dt.datetime | None


def router(
    store: Store, transport: httpx2.BaseTransport | None, pause: float, clock: Clock
) -> APIRouter:
    api = APIRouter(prefix="/api", generate_unique_id_function=operation_id)

    @api.get("/health/trends", tags=["health"])
    def get_health_trends(response: Response, days: Range = DEFAULT_RANGE) -> HealthTrends:
        response.headers["Cache-Control"] = "no-store"
        with Session(store.engine) as session:
            return trends(session, local_today(store, clock), days)

    @api.get("/health", tags=["health"])
    def list_health(
        response: Response,
        limit: Annotated[int, Query(ge=1, le=MAX_PAGE_LIMIT)] = DEFAULT_PAGE_LIMIT,
        offset: Annotated[int, Query(ge=0)] = 0,
    ) -> HealthPage:
        response.headers["Cache-Control"] = "no-store"
        with Session(store.engine) as session:
            total = session.scalar(select(func.count()).select_from(HealthDayRow)) or 0
            rows = session.scalars(
                select(HealthDayRow).order_by(HealthDayRow.day.desc()).limit(limit).offset(offset)
            )
            return HealthPage(
                items=[HealthDay.model_validate(row, from_attributes=True) for row in rows],
                total=total,
            )

    def status() -> HealthStatus:
        state = progress(store.garmin.connection())
        with Session(store.engine) as session:
            available = session.scalar(select(recorded(local_today(store, clock)).exists()))
        return HealthStatus(
            available=bool(available),
            syncing=state.run_id is not None,
            requests=state.requests,
            remaining=len(state.pending),
            outcome=state.outcome,
            last_sync_at=state.last_sync_at,
            resume_at=state.resume_at,
        )

    @api.get("/garmin/health", tags=["garmin"])
    def garmin_health_status(response: Response) -> HealthStatus:
        response.headers["Cache-Control"] = "no-store"
        return status()

    refused: dict[int | str, dict[str, Any]] = {
        409: {"model": Problem, "description": "No Garmin key or a sync is running"}
    }

    @api.post("/garmin/health/sync", tags=["garmin"], status_code=202, responses=refused)
    def start_health_sync(request: Request) -> HealthStatus:
        if store.garmin.connection() is None:
            raise HTTPException(status_code=409, detail="garmin key is not saved")
        sync = HealthSync(store, GarminClient(transport, pause=pause), clock)
        if (
            not run_in_background(request.app, "garmin_sync", sync.start, sync.run)
            and not status().syncing
        ):
            raise HTTPException(status_code=409, detail="a garmin sync is running")
        return status()

    @api.post(
        "/garmin/settings",
        tags=["settings"],
        responses={
            **refused,
            429: {"model": Problem, "description": "Garmin request limit reached"},
            502: {"model": Problem, "description": "Garmin settings could not be read"},
        },
    )
    def preview_garmin_settings(request: Request, response: Response) -> GarminSettingsPreview:
        response.headers["Cache-Control"] = "no-store"
        with foreground_worker(request.app, "garmin_sync") as acquired:
            if not acquired:
                raise HTTPException(status_code=409, detail="a garmin sync is running")
            try:
                return preview(
                    store, GarminClient(transport, pause=pause), local_today(store, clock)
                )
            except Disconnected as exc:
                raise HTTPException(
                    status_code=409, detail="garmin key missing or changed"
                ) from exc
            except RateLimited as exc:
                raise HTTPException(status_code=429, detail="garmin request limit reached") from exc
            except (SyncError, httpx2.HTTPError, ValueError, OverflowError) as exc:
                raise HTTPException(
                    status_code=502, detail="garmin settings could not be read"
                ) from exc

    return api
