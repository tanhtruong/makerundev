import datetime as dt
import logging
from collections.abc import Iterator, Sequence
from functools import partial
from pathlib import PurePosixPath
from typing import Any

from makerundev import ActivityFileError
from makerundev.io import ZipEntry, unzip_activities
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from makerundev_server import garmin
from makerundev_server.db import ActivityRow, GarminConnectionRow, activity_name
from makerundev_server.matching import nearby, same_activity, strava_id_in
from makerundev_server.store import Store
from makerundev_server.sync_errors import Refused
from makerundev_server.sync_run import Listed, Skipped, SyncRun, Token
from makerundev_server.sync_state import Claim, Disconnected, utc

UNREADABLE = "the file could not be imported; see the server log"
MANUAL = "a manual entry, with no file"
OLD_MULTISPORT_SKIP = "ZIP holds more than one activity file; extract it and import the files"
NOT_A_ZIP = "Garmin did not send a ZIP"
DATE_MARGIN = dt.timedelta(days=1)
ID_LENGTH = 32

log = logging.getLogger(__name__)


class GarminProvider:
    name = "Garmin"

    def __init__(self, store: Store, client: garmin.GarminClient) -> None:
        self.store = store
        self.client = client
        self.state = store.garmin_state
        self.retried: set[str] = set()

    def held(self, row: GarminConnectionRow) -> tuple[str | None, dt.datetime | None]:
        return row.token, row.token_expires_at

    def renew(self, row: GarminConnectionRow) -> str:
        token = self.client.token(row.api_key)
        self.store.garmin.save_token(token, expected_key=row.api_key)
        return token.value

    def listed(
        self, newer_than: dt.datetime | None, older_than: dt.datetime | None, token: Token
    ) -> Iterator[list[Listed]]:
        since = (newer_than - DATE_MARGIN).date() if newer_than is not None else None
        handled: set[str] = set()
        offset = 0
        while True:
            until = (older_than + DATE_MARGIN).date() if older_than is not None else None
            page = self.client.activities(token(), offset, since=since, until=until)
            batch = sorted(
                (
                    item
                    for item in _listed(page)
                    if item.source_id not in handled
                    and (newer_than is None or item.start > newer_than)
                    and (older_than is None or item.start <= older_than)
                ),
                key=lambda item: item.start,
                reverse=True,
            )
            if batch:
                yield batch
                handled.update(item.source_id for item in batch)
                older_than = batch[-1].start
                offset = 0
            else:
                offset += garmin.PAGE_SIZE
            if len(page) < garmin.PAGE_SIZE:
                return

    def claim(self, session: Session, item: Listed) -> Claim | None:
        if item.source_id in self.retried:
            return "known"
        if _known(session, item):
            return "matched"
        match = _unnamed_match(session, item)
        if match is None:
            return None
        match.name = match.name or item.name
        self._tag([match], item)
        return "matched"

    def bring_in(self, item: Listed, token: Token) -> bool:
        if item.manual:
            raise Skipped(MANUAL)
        files = _garmin_files(item.source_id, self.client.download(token(), item.source_id))
        try:
            results = self.store.import_files(
                files,
                item.name,
                self.state.ensure,
                partial(self._tag, item=item),
            )
            return any(result.created for result in results)
        except (ActivityFileError, Disconnected, OSError, SQLAlchemyError):
            raise
        except Exception as error:
            log.exception("Garmin activity %s could not be imported", item.source_id)
            raise Skipped(UNREADABLE) from error

    def retry_skipped(self, token: Token) -> None:
        row = self.state.connection()
        if row is None:
            return
        for skipped in row.skipped:
            if skipped["reason"] == OLD_MULTISPORT_SKIP:
                self._retry(skipped, token)
                self.retried.add(skipped["id"])

    def finish(self, token: Token) -> None:
        row = self.state.connection()
        if row is None or row.ids_done:
            return
        for batch in self.listed(None, row.ids_before, token):
            for item in batch:
                self.store.garmin.name_listed(item.start, partial(self._name, item=item))
        self.store.garmin.finish_naming()

    def _retry(self, skipped: dict[str, str], token: Token) -> None:
        start = utc(skipped["start_time"])
        source_id = skipped["id"]
        events = self.listed(start - dt.timedelta(seconds=1), start, token)
        match = next(
            (item for batch in events for item in batch if item.source_id == source_id), None
        )
        try:
            if match is None:
                raise Skipped("Garmin no longer lists this download")
            created = self.bring_in(match, token)
        except (Skipped, Refused, ActivityFileError) as reason:
            self.state.skip(source_id, skipped["name"], start, str(reason), "newer")
            return
        self.store.garmin.recovered(source_id, created)

    def _name(self, session: Session, item: Listed) -> None:
        if _known(session, item):
            return
        match = _unnamed_match(session, item)
        if match is not None:
            self._tag([match], item)

    def _tag(self, rows: Sequence[ActivityRow], item: Listed) -> None:
        tagged = False
        for row in rows:
            if row.garmin_id is None:
                row.garmin_id = item.source_id
                tagged = True
        if tagged:
            self.store.garmin.keep_entry(item.source_id, item.entry)


def garmin_sync(store: Store, client: garmin.GarminClient) -> SyncRun[GarminConnectionRow]:
    provider = GarminProvider(store, client)
    return SyncRun(provider, before=provider.retry_skipped)


def _known(session: Session, item: Listed) -> bool:
    found = session.scalar(select(ActivityRow.id).where(ActivityRow.garmin_id == item.source_id))
    return found is not None


def _unnamed_match(session: Session, item: Listed) -> ActivityRow | None:
    if item.entry.get("isParent") or item.entry.get("parent"):
        return None
    candidates = [
        row
        for row in nearby(session, item.start)
        if row.sha256 is not None
        and row.garmin_id is None
        and same_activity(item.start, item.distance_m, row.start_time, row.distance_m)
    ]
    return min(candidates, key=lambda row: abs(row.start_time - item.start), default=None)


def _listed(page: list[dict[str, Any]]) -> list[Listed]:
    listed = []
    for entry in page:
        source_id = str(entry.get("activityId"))
        if not source_id.isdigit() or len(source_id) > ID_LENGTH:
            log.warning("Garmin listed an activity with an unreadable id")
            continue
        try:
            listed.append(
                Listed(
                    source_id=source_id,
                    start=utc(str(entry["startTimeGMT"])),
                    name=activity_name(entry.get("activityName")),
                    distance_m=float(entry.get("distance") or 0.0),
                    manual=bool(entry.get("manualActivity") or entry.get("isManualActivity")),
                    entry=entry,
                )
            )
        except (KeyError, TypeError, ValueError):
            log.warning("Garmin activity %s has no readable start time", entry.get("activityId"))
    return listed


def _garmin_files(activity_id: str, data: bytes) -> list[ZipEntry]:
    entries = unzip_activities(data)
    if entries is None:
        raise ActivityFileError(NOT_A_ZIP)
    files = []
    for entry in entries:
        if strava_id_in(entry.name) is not None:
            name = f"garmin-{activity_id}{PurePosixPath(entry.name).suffix}"
            entry = ZipEntry(name, entry.data)
        files.append(entry)
    return files
