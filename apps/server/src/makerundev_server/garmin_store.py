import datetime as dt
import gzip
import json
import threading
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from makerundev_server import garmin
from makerundev_server.db import ActivityRow, GarminConnectionRow
from makerundev_server.facts import replace_file
from makerundev_server.sync_state import CONNECTION_ID, Disconnected


class GarminStore:
    def __init__(self, data_dir: Path, engine: Engine, writing: threading.Lock) -> None:
        self.entries = data_dir / "garmin"
        self.engine = engine
        self.writing = writing

    def keep_entry(self, garmin_id: str, entry: Mapping[str, Any]) -> None:
        self.entries.mkdir(exist_ok=True)
        data = gzip.compress(json.dumps(entry).encode())
        replace_file(
            self.entries / f"{garmin_id}.json.gz", lambda temporary: temporary.write_bytes(data)
        )

    def listed_distance(self, garmin_id: str | None) -> float | None:
        if not garmin_id or not garmin_id.isdigit():
            return None
        try:
            with gzip.open(self.entries / f"{garmin_id}.json.gz", "rt") as source:
                entry = json.load(source)
        except (OSError, EOFError, ValueError):
            return None
        if not isinstance(entry, dict) or entry.get("isParent"):
            return None
        distance = entry.get("distance")
        if (
            isinstance(distance, bool)
            or not isinstance(distance, (int, float))
            or not 0 < distance <= 10_000_000
        ):
            return None
        with Session(self.engine) as session:
            legs = session.scalars(
                select(ActivityRow.id).where(ActivityRow.garmin_id == garmin_id).limit(2)
            ).all()
        return float(distance) if len(legs) == 1 else None

    def name_listed(self, start: dt.datetime, name: Callable[[Session], object]) -> None:
        with self.writing, Session(self.engine) as session:
            row = _connection(session)
            name(session)
            row.ids_before = start
            session.commit()

    def finish_naming(self) -> None:
        with self.writing, Session(self.engine) as session:
            _connection(session).ids_done = True
            session.commit()

    def connection(self) -> GarminConnectionRow | None:
        with Session(self.engine) as session:
            return session.get(GarminConnectionRow, CONNECTION_ID)

    def recovered(self, source_id: str, created: bool) -> None:
        with self.writing, Session(self.engine) as session:
            row = _connection(session)
            row.skipped = [item for item in row.skipped if item["id"] != source_id]
            if created:
                row.imported += 1
            else:
                row.matched += 1
            session.commit()

    def save_key(self, key: str, token: garmin.Token) -> None:
        with self.writing, Session(self.engine) as session:
            row = session.get(GarminConnectionRow, CONNECTION_ID)
            if row is None:
                row = GarminConnectionRow(
                    id=CONNECTION_ID,
                    backfill_done=False,
                    syncing=False,
                    imported=0,
                    matched=0,
                    skipped=[],
                )
                session.add(row)
            if row.api_key != key:
                row.health_progress = None
            row.api_key = key
            row.token = token.value
            row.token_expires_at = token.expires_at
            row.sync_outcome = None
            row.resume_at = None
            session.commit()

    def save_token(self, token: garmin.Token, *, expected_key: str | None = None) -> None:
        with self.writing, Session(self.engine) as session:
            row = _connection(session)
            if expected_key is not None and row.api_key != expected_key:
                raise Disconnected
            row.token = token.value
            row.token_expires_at = token.expires_at
            session.commit()

    def remove_key(self) -> None:
        with self.writing, Session(self.engine) as session:
            row = session.get(GarminConnectionRow, CONNECTION_ID)
            if row is not None:
                session.delete(row)
                session.commit()


def _connection(session: Session) -> GarminConnectionRow:
    row = session.get(GarminConnectionRow, CONNECTION_ID)
    if row is None:
        raise Disconnected
    return row
