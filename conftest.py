import datetime as dt
import io
import zipfile
from collections.abc import Callable, Sequence
from typing import Any

import pytest
from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.device_info_message import DeviceInfoMessage
from fit_tool.profile.messages.event_message import EventMessage
from fit_tool.profile.messages.file_id_message import FileIdMessage
from fit_tool.profile.messages.lap_message import LapMessage
from fit_tool.profile.messages.record_message import RecordMessage
from fit_tool.profile.messages.session_message import SessionMessage
from fit_tool.profile.profile_type import Event, EventType, FileType, Manufacturer, Sport, SubSport

FIT_START = dt.datetime(2026, 3, 1, 7, 0, tzinfo=dt.UTC)

FitRow = dict[str, float]
MakeFit = Callable[..., bytes]
MakeZip = Callable[..., bytes]


def _millis(seconds: float, start: dt.datetime = FIT_START) -> int:
    return round((start.timestamp() + seconds) * 1000)


def build_fit(
    rows: Sequence[FitRow],
    sport: Any = Sport.RUNNING,
    sub_sport: Any = SubSport.GENERIC,
    laps: Sequence[FitRow] = (),
    devices: Sequence[dict[str, Any]] = (),
    timer: Sequence[tuple[float, EventType]] = (),
    start: dt.datetime = FIT_START,
    manufacturer: int = Manufacturer.GARMIN.value,
    product: int | None = 4315,
    product_name: str | None = None,
) -> bytes:
    builder = FitFileBuilder(auto_define=True, min_string_size=50)
    file_id = FileIdMessage()
    file_id.type = FileType.ACTIVITY
    file_id.manufacturer = manufacturer
    file_id.product = product
    file_id.product_name = product_name
    file_id.time_created = _millis(0, start)
    file_id.serial_number = 1
    builder.add(file_id)
    fields = {
        "lat": "position_lat",
        "lon": "position_long",
        "distance": "distance",
        "speed": "enhanced_speed",
        "altitude": "enhanced_altitude",
        "hr": "heart_rate",
        "cadence": "cadence",
        "power": "power",
        "stance_time": "stance_time",
        "vertical_oscillation": "vertical_oscillation",
        "step_length": "step_length",
        "vertical_ratio": "vertical_ratio",
        "stance_time_balance": "stance_time_balance",
        "respiration_rate": "respiration_rate",
        "enhanced_respiration_rate": "enhanced_respiration_rate",
    }
    for row in rows:
        record = RecordMessage()
        record.timestamp = _millis(row["t"], start)
        for key, attribute in fields.items():
            if key in row:
                setattr(record, attribute, row[key])
        builder.add(record)
    for info in devices:
        sensor = DeviceInfoMessage()
        for field, value in info.items():
            setattr(sensor, field, value)
        builder.add(sensor)
    for seconds, event_type in timer:
        event = EventMessage()
        event.timestamp = _millis(seconds, start)
        event.event = Event.TIMER
        event.event_type = event_type
        builder.add(event)
    for row in laps:
        lap = LapMessage()
        if "t" in row:
            lap.start_time = _millis(row["t"], start)
            lap.timestamp = _millis(row["t"] + row.get("elapsed", 0.0), start)
        if "elapsed" in row:
            lap.total_elapsed_time = row["elapsed"]
        if "distance" in row:
            lap.total_distance = row["distance"]
        if "trigger" in row:
            lap.lap_trigger = row["trigger"]
        if "intensity" in row:
            lap.intensity = row["intensity"]
        builder.add(lap)
    session = SessionMessage()
    session.timestamp = _millis(rows[-1]["t"], start)
    session.start_time = _millis(0, start)
    session.sport = sport
    session.sub_sport = sub_sport
    builder.add(session)
    return bytes(builder.build().to_bytes())


@pytest.fixture
def make_fit() -> MakeFit:
    return build_fit


@pytest.fixture
def steady_run_fit() -> bytes:
    rows = [
        {
            "t": float(i),
            "lat": 55.67 + i * 0.00003,
            "lon": 12.56,
            "distance": i * 3.0,
            "speed": 3.0,
            "altitude": 10.0,
            "hr": 140,
            "cadence": 85,
            "power": 250,
        }
        for i in range(1001)
    ]
    return build_fit(rows)


def build_zip(*entries: tuple[str, bytes], method: int = zipfile.ZIP_DEFLATED) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", method) as archive:
        for name, data in entries:
            if name.endswith("/"):
                archive.mkdir(name.rstrip("/"))
            else:
                archive.writestr(name, data)
    return buffer.getvalue()


@pytest.fixture
def make_zip() -> MakeZip:
    return build_zip
