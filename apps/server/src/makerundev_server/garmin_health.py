import datetime as dt
import json
import math
from enum import StrEnum
from typing import Any

from pydantic import BaseModel

from makerundev_server.garmin import GarminClient
from makerundev_server.sync_errors import SyncError


class Source(StrEnum):
    SUMMARY = "summary"
    SLEEP = "sleep"
    HRV = "hrv"
    VO2 = "vo2"
    WEIGHT = "weight"


PATHS = {
    Source.SUMMARY: "/usersummary-service/v2/dailysummaries",
    Source.SLEEP: "/sleep-service/sleep/dailySleepSummariesByDate",
    Source.HRV: "/hrv-service/hrv/daily",
    Source.VO2: "/metrics-service/metrics/maxmet/daily",
    Source.WEIGHT: "/weight-service/weight/range",
}
ENVELOPES = {
    Source.SUMMARY: "data",
    Source.HRV: "hrvSummaries",
    Source.WEIGHT: "dailyWeightSummaries",
}


class Window(BaseModel):
    source: Source
    start: dt.date
    end: dt.date

    def fetch(self, client: GarminClient, token: str) -> bytes:
        path = PATHS[self.source]
        if self.source in (Source.SUMMARY, Source.SLEEP):
            return client.get(
                token, path, {"startDate": self.start.isoformat(), "endDate": self.end.isoformat()}
            )
        return client.get(token, f"{path}/{self.start}/{self.end}")

    def readings(self, body: bytes) -> dict[dt.date, dict[str, float | None]]:
        if not body and self.source == Source.HRV:
            return {}
        rows = entries(self.source, json.loads(body))
        result = {}
        for row in rows:
            if self.source == Source.VO2:
                if not row.get("generic"):
                    continue
                row = _object(row["generic"])
            key = "summaryDate" if self.source == Source.WEIGHT else "calendarDate"
            day = dt.date.fromisoformat(str(row.get(key)))
            if self.start <= day <= self.end:
                result[day] = _figures(self.source, row)
        return result


def entries(source: Source, payload: Any) -> list[dict[str, Any]]:
    key = ENVELOPES.get(source)
    rows = _object(payload).get(key) if key else payload
    if not isinstance(rows, list):
        raise SyncError("Unexpected Garmin health response")
    return [_object(row) for row in rows]


def _object(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise SyncError("Unexpected Garmin health entry")
    return value


def positive(value: Any) -> float | None:
    if (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and value > 0
    ):
        return value
    return None


def _positive_integer(value: Any) -> int | None:
    return value if type(value) is int and value > 0 else None


def _score(value: Any, minimum: int = 0) -> int | None:
    return value if type(value) is int and minimum <= value <= 100 else None


def _figures(source: Source, row: dict[str, Any]) -> dict[str, float | None]:
    if source == Source.SUMMARY:
        battery = _object(row.get("bodyBattery") or {})
        return {
            "resting_heart_rate_bpm": _positive_integer(
                _object(row.get("heartRate") or {}).get("restingValue")
            ),
            "average_stress": _score(_object(row.get("stress") or {}).get("avgLevel")),
            "body_battery_high": _score(battery.get("maxValue"), 5),
            "body_battery_low": _score(battery.get("minValue"), 5),
        }
    if source == Source.SLEEP:
        seconds = row.get("sleepTimeSeconds")
        return {"sleep_s": seconds if type(seconds) is int and seconds >= 0 else None}
    if source == Source.HRV:
        return {"hrv_ms": _positive_integer(row.get("lastNightAvg"))}
    if source == Source.VO2:
        return {
            "vo2_max_ml_per_kg_min": positive(row.get("vo2MaxPreciseValue"))
            or positive(row.get("vo2MaxValue"))
        }
    return {"weight_kg": positive(_object(row.get("latestWeight") or {}).get("weight"))}
