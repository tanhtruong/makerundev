import datetime as dt
import gzip
import logging
import uuid
from typing import Literal
from zoneinfo import ZoneInfo

import httpx2
from pydantic import BaseModel
from sqlalchemy.orm import Session

from makerundev_server.db import GarminConnectionRow, HealthDayRow
from makerundev_server.facts import replace_file
from makerundev_server.garmin import GarminClient
from makerundev_server.garmin_health import Source, Window
from makerundev_server.garmin_sync import garmin_sync
from makerundev_server.store import Store
from makerundev_server.sync_errors import RateLimited, SyncError, Unauthorized
from makerundev_server.sync_state import Disconnected
from makerundev_server.training_load import Clock

REQUEST_LIMIT = 10
DAY = dt.timedelta(days=1)
Outcome = Literal[
    "partial", "up_to_date", "paused", "unreachable", "rejected", "failed", "interrupted"
]
log = logging.getLogger(__name__)


class Progress(BaseModel):
    run_id: str | None = None
    pending: list[Window] = []
    through: dt.date | None = None
    requests: int = 0
    outcome: Outcome | None = None
    resume_at: dt.datetime | None = None
    last_sync_at: dt.datetime | None = None

    def begin(self, today: dt.date) -> None:
        if not self.pending or (self.through and today > self.through):
            start = (
                today - 364 * DAY if self.through is None else min(today - 6 * DAY, self.through)
            )
            resume = 0
            if self.pending and self.outcome != "partial":
                resume = sum(window.end == self.pending[0].end for window in self.pending)
            self.pending[resume:resume] = windows(start, today)
            self.through = today
        self.run_id = uuid.uuid4().hex
        self.requests = 0
        self.outcome = None
        self.resume_at = None


def windows(start: dt.date, end: dt.date) -> list[Window]:
    plan: list[Window] = []
    while end >= start:
        first = max(start, end - 30 * DAY)
        plan.extend(Window(source=source, start=first, end=end) for source in Source)
        end = first - DAY
    return plan


def progress(row: GarminConnectionRow | None) -> Progress:
    return Progress.model_validate(row.health_progress or {}) if row else Progress()


def local_today(store: Store, clock: Clock) -> dt.date:
    settings = store.athlete_settings()
    return clock().astimezone(ZoneInfo(settings.timezone if settings else "UTC")).date()


def interrupt(store: Store) -> None:
    with store.writing, Session(store.engine) as session:
        row = session.get(GarminConnectionRow, 1)
        state = progress(row)
        if row and state.run_id:
            state.run_id = None
            state.outcome = "interrupted"
            row.health_progress = state.model_dump(mode="json")
            session.commit()


class HealthSync:
    def __init__(self, store: Store, client: GarminClient, clock: Clock):
        self.store = store
        self.client = client
        self.clock = clock
        self.state = Progress()

    def start(self) -> bool:
        today = local_today(self.store, self.clock)
        with self.store.writing, Session(self.store.engine) as session:
            row = self.store.garmin_state.ensure(session)
            self.state = progress(row)
            if row.syncing or self.state.run_id:
                return False
            self.state.begin(today)
            row.health_progress = self.state.model_dump(mode="json")
            session.commit()
            return True

    def _ensure(self, session: Session) -> GarminConnectionRow:
        row = self.store.garmin_state.ensure(session)
        if progress(row).run_id != self.state.run_id:
            raise Disconnected
        return row

    def _save(self, window: Window, body: bytes) -> None:
        readings = window.readings(body)
        with self.store.writing, Session(self.store.engine) as session:
            row = self._ensure(session)
            for day, values in readings.items():
                current = session.get(HealthDayRow, day)
                if current is None:
                    if not any(value is not None for value in values.values()):
                        continue
                    current = HealthDayRow(day=day)
                    session.add(current)
                for field, value in values.items():
                    setattr(current, field, value)
            directory = self.store.garmin.entries / "health" / window.source
            directory.mkdir(parents=True, exist_ok=True)
            path = directory / f"{window.start}_{window.end}_{self.state.run_id}.json.gz"
            replace_file(path, lambda tmp: tmp.write_bytes(gzip.compress(body)))
            self.state.pending.pop(0)
            self.state.requests += 1
            row.health_progress = self.state.model_dump(mode="json")
            session.commit()

    def run(self) -> None:
        outcome: Outcome = "failed"
        try:
            token = garmin_sync(self.store, self.client).access_token
            while self.state.pending and self.state.requests < REQUEST_LIMIT:
                window = self.state.pending[0]
                with Session(self.store.engine) as session:
                    self._ensure(session)
                self._save(window, window.fetch(self.client, token()))
            outcome = "partial" if self.state.pending else "up_to_date"
        except RateLimited as error:
            outcome = "paused"
            self.state.resume_at = error.resume_at
        except Disconnected:
            return
        except Unauthorized:
            outcome = "rejected"
        except (httpx2.HTTPError, SyncError, ValueError):
            outcome = "unreachable"
        except Exception as error:
            log.error("Garmin health sync failed: %s", type(error).__name__)
        with self.store.writing, Session(self.store.engine) as session:
            try:
                row = self._ensure(session)
            except Disconnected:
                return
            current = progress(row)
            current.outcome = outcome
            current.resume_at = self.state.resume_at
            current.run_id = None
            current.last_sync_at = self.clock()
            row.health_progress = current.model_dump(mode="json")
            session.commit()
