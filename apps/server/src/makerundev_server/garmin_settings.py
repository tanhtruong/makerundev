import datetime as dt
import json
from enum import StrEnum
from typing import Any

from pydantic import BaseModel

from makerundev_server.garmin import GarminClient
from makerundev_server.garmin_health import Source, Window, positive, positive_integer
from makerundev_server.garmin_sync import garmin_sync
from makerundev_server.settings import ZONE_COUNT
from makerundev_server.store import Store
from makerundev_server.sync_errors import SyncError
from makerundev_server.sync_state import Disconnected

ZONES = "/biometric-service/heartRateZones/v2"


class GarminZoneSport(StrEnum):
    RUNNING = "RUNNING"
    DEFAULT = "DEFAULT"
    CYCLING = "CYCLING"
    SWIMMING = "SWIMMING"
    ROWING = "ROWING"


class GarminSettingsPreview(BaseModel):
    sport: GarminZoneSport | None
    max_heart_rate_bpm: int | None
    resting_heart_rate_bpm: int | None
    threshold_heart_rate_bpm: int | None
    zone_floors_bpm: list[int | None]
    body_mass_kg: float | None
    weight_date: dt.date | None


def _zones(body: bytes) -> dict[str, Any]:
    rows = json.loads(body) if body else []
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        raise SyncError("Unexpected Garmin zones")
    for sport in GarminZoneSport:
        for row in rows:
            if row.get("sport") == sport:
                return dict(row)
    return {}


def _latest(window: Window, body: bytes) -> tuple[dt.date | None, float | None]:
    if not body:
        return None, None
    payload = json.loads(body)
    if not isinstance(payload, dict):
        raise SyncError("Unexpected Garmin weight range")
    if payload.get("dailyWeightSummaries"):
        readings = window.readings(body)
        for day in sorted(readings, reverse=True):
            if (value := readings[day]["weight_kg"]) is not None:
                return day, value
    previous = payload.get("previousDateWeight")
    if isinstance(previous, dict) and (weight := positive(previous.get("weight"))):
        previous_day = (
            dt.date.fromisoformat(str(previous["calendarDate"]))
            if previous.get("calendarDate")
            else None
        )
        if previous_day is None or previous_day < window.start:
            return previous_day, weight
    return None, None


def preview(store: Store, client: GarminClient, today: dt.date) -> GarminSettingsPreview:
    row = store.garmin.connection()
    if row is None:
        raise Disconnected

    def check_connection() -> None:
        current = store.garmin.connection()
        if current is None or current.api_key != row.api_key:
            raise Disconnected

    token = garmin_sync(store, client).access_token()
    check_connection()
    zones = _zones(client.get(token, ZONES, {"generateDefaults": "false"}))
    check_connection()
    window = Window(source=Source.WEIGHT, start=today - dt.timedelta(days=30), end=today)
    day, weight = _latest(window, window.fetch(client, token))
    check_connection()

    def bpm(name: str) -> int | None:
        return positive_integer(zones.get(name))

    return GarminSettingsPreview(
        sport=zones.get("sport"),
        max_heart_rate_bpm=bpm("maxHeartRateUsed"),
        resting_heart_rate_bpm=bpm("restingHeartRateUsed"),
        threshold_heart_rate_bpm=bpm("lactateThresholdHeartRateUsed"),
        zone_floors_bpm=[bpm(f"zone{i}Floor") for i in range(1, ZONE_COUNT + 1)],
        body_mass_kg=weight,
        weight_date=day,
    )
