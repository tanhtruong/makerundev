import datetime as dt
import io
import zipfile
from collections.abc import Callable, Sequence
from typing import Any

import pytest
from fit_tool.base_type import BaseType
from fit_tool.developer_field import DeveloperField
from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.developer_data_id_message import DeveloperDataIdMessage
from fit_tool.profile.messages.device_info_message import DeviceInfoMessage
from fit_tool.profile.messages.event_message import EventMessage
from fit_tool.profile.messages.field_description_message import FieldDescriptionMessage
from fit_tool.profile.messages.file_id_message import FileIdMessage
from fit_tool.profile.messages.lap_message import LapMessage
from fit_tool.profile.messages.length_message import LengthMessage
from fit_tool.profile.messages.record_message import RecordMessage
from fit_tool.profile.messages.session_message import SessionMessage
from fit_tool.profile.messages.workout_message import WorkoutMessage
from fit_tool.profile.messages.workout_step_message import WorkoutStepMessage
from fit_tool.profile.profile_type import (
    Event,
    EventType,
    FileType,
    Intensity,
    Manufacturer,
    Sport,
    SubSport,
)
from fit_tool.profile.profile_type import (
    WorkoutStepDuration as End,
)
from fit_tool.profile.profile_type import (
    WorkoutStepTarget as Target,
)

FIT_START = dt.datetime(2026, 3, 1, 7, 0, tzinfo=dt.UTC)

FitRow = dict[str, float]
MakeFit = Callable[..., bytes]
MakeZip = Callable[..., bytes]


def _millis(seconds: float, start: dt.datetime = FIT_START) -> int:
    return round((start.timestamp() + seconds) * 1000)


STRYD_ID = bytes.fromhex("18fb2cf01a4b430dad66988c847421f4")
STRYD_FIELDS = (
    ("stryd_power", 0, "Power", "Watts", BaseType.UINT16, 7),
    ("stryd_form_power", 8, "Form Power", "Watts", BaseType.UINT16, None),
    ("stryd_leg_spring_stiffness", 9, "Leg Spring Stiffness", "kN/m", BaseType.FLOAT32, None),
    ("stryd_cadence", 2, "Cadence", "RPM", BaseType.UINT8, 4),
    ("stryd_ground_contact_time", 3, "Ground Time", "Milliseconds", BaseType.UINT16, 41),
    ("stryd_vertical_oscillation", 4, "Vertical Oscillation", "Centimeters", BaseType.FLOAT32, 39),
    ("stryd_air_power", 11, "Air Power", "Watts", BaseType.UINT8, None),
    ("stryd_humidity", 15, "Stryd Humidity", "%", BaseType.UINT8, None),
    ("stryd_temperature", 16, "Stryd Temperature", "c", BaseType.SINT8, 13),
)


def define_stryd(builder: FitFileBuilder, app_id: bytes) -> None:
    developer = DeveloperDataIdMessage()
    developer.application_id = app_id
    developer.developer_data_index = 2
    builder.add(developer)
    for _, number, name, units, base, native in STRYD_FIELDS:
        desc = FieldDescriptionMessage()
        desc.developer_data_index = 2
        desc.field_definition_number = number
        desc.fit_base_type_id = base.value
        desc.field_name = name
        desc.units = units
        desc.native_mesg_num = 20
        if native is not None:
            desc.native_field_num = native
        builder.add(desc)


def build_fit(
    rows: Sequence[FitRow],
    sport: Any = Sport.RUNNING,
    sub_sport: Any = SubSport.GENERIC,
    laps: Sequence[FitRow] = (),
    devices: Sequence[dict[str, Any]] = (),
    workout: Sequence[dict[str, Any]] = (),
    session_fields: dict[str, float] | None = None,
    timer: Sequence[tuple[float, EventType]] = (),
    start: dt.datetime = FIT_START,
    manufacturer: int = Manufacturer.GARMIN.value,
    product: int | None = 4315,
    product_name: str | None = None,
    stryd_app: bytes | None = None,
    lengths: Sequence[dict[str, Any]] = (),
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
        "temperature": "temperature",
        "stance_time": "stance_time",
        "vertical_oscillation": "vertical_oscillation",
        "step_length": "step_length",
        "vertical_ratio": "vertical_ratio",
        "stance_time_balance": "stance_time_balance",
        "respiration_rate": "respiration_rate",
        "enhanced_respiration_rate": "enhanced_respiration_rate",
    }
    if workout:
        plan = WorkoutMessage()
        plan.workout_name = "Track intervals"
        plan.num_valid_steps = len(workout)
        builder.add(plan)
        for index, fields_for_step in enumerate(workout):
            step = WorkoutStepMessage()
            step.message_index = index
            for key, value in fields_for_step.items():
                setattr(step, key, value)
            builder.add(step)
    if stryd_app is not None:
        define_stryd(builder, stryd_app)
    for row in rows:
        record = RecordMessage()
        if stryd_app is not None:
            for field, number, name, units, base, _ in STRYD_FIELDS:
                if field in row:
                    dev = DeveloperField(
                        field_id=number,
                        name=name,
                        base_type=base,
                        units=units,
                        developer_data_index=2,
                        growable=True,
                    )
                    dev.set_value(0, row[field])
                    record.developer_fields.append(dev)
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
    for length in lengths:
        part = LengthMessage()
        part.start_time = _millis(length["start"], start)
        part.timestamp = _millis(length["end"], start)
        for key, value in length.items():
            if key not in {"start", "end"}:
                setattr(part, key, value)
        builder.add(part)
    session = SessionMessage()
    session.timestamp = _millis(rows[-1]["t"] if rows else lengths[-1]["end"], start)
    session.start_time = _millis(0, start)
    session.sport = sport
    session.sub_sport = sub_sport
    for key, value in (session_fields or {}).items():
        setattr(session, key, value)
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


INTERVALS = [
    dict(
        duration_type=End.TIME,
        duration_time=900,
        target_type=Target.HEART_RATE,
        target_hr_zone=0,
        custom_target_heart_rate_low=230,
        custom_target_heart_rate_high=245,
        intensity=Intensity.WARMUP,
    ),
    dict(
        duration_type=End.DISTANCE,
        duration_distance=800,
        target_type=Target.SPEED,
        target_speed_zone=0,
        custom_target_speed_low=4,
        custom_target_speed_high=5,
        intensity=Intensity.ACTIVE,
    ),
    dict(
        duration_type=End.TIME,
        duration_time=90,
        target_type=Target.OPEN,
        intensity=Intensity.RECOVERY,
    ),
    dict(
        duration_type=End.REPEAT_UNTIL_STEPS_CMPLT,
        duration_step=1,
        target_type=Target.OPEN,
        target_repeat_steps=6,
    ),
    dict(duration_type=End.OPEN, target_type=Target.OPEN, intensity=Intensity.COOLDOWN),
]


@pytest.fixture
def interval_run():
    return build_fit([{"t": 0}, {"t": 1}], workout=INTERVALS)
