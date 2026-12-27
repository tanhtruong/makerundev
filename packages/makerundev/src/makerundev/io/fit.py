import contextlib
import datetime as dt
import io
import re
import struct
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

import fitdecode
import polars as pl

from makerundev.errors import ActivityFileError
from makerundev.io.fit_stryd import APPLICATION_ID, read_stryd
from makerundev.io.fit_swim import LengthMessage, pool_swim
from makerundev.io.fit_values import count, moment, number, text, within_range
from makerundev.io.fit_workout import intensity, read_workout
from makerundev.model import Activity, DeviceFigures, Lap, LapTrigger, Pause, Sensor, Sport

SEMICIRCLE_TO_DEGREES = 180 / 2**31
MILLIMETRES_PER_METRE = 1000

FIT_SPORTS = {
    "running": Sport.RUNNING,
    "walking": Sport.WALKING,
    "hiking": Sport.HIKING,
    "cycling": Sport.CYCLING,
    "swimming": Sport.SWIMMING,
}
FIT_RUNNING_SUB_SPORTS = {"trail": Sport.TRAIL_RUNNING, "treadmill": Sport.TREADMILL_RUNNING}
MANUFACTURERS = {
    "garmin": "Garmin",
    "dynastream": "Dynastream",
    "dynastream_oem": "Dynastream",
    "tacx": "Tacx",
    "coros": "COROS",
    "coros_byte": "COROS",
    "suunto": "Suunto",
    "polar_electro": "Polar",
    "wahoo_fitness": "Wahoo",
    "hammerhead": "Hammerhead",
    "bryton": "Bryton",
    "bryton_sensors": "Bryton",
    "stryd": "Stryd",
    "zwift": "Zwift",
    "zwift_byte": "Zwift",
    "strava": "Strava",
    "decathlon": "Decathlon",
    "decathlon_byte": "Decathlon",
    "timex": "Timex",
    "tomtom": "TomTom",
    "lezyne": "Lezyne",
    "sigmasport": "SIGMA",
    "igpsport": "iGPSPORT",
    "magene": "Magene",
    "xplova": "Xplova",
    "mywhoosh": "MyWhoosh",
    "trainer_road": "TrainerRoad",
    "the_sufferfest": "The Sufferfest",
}
GARMIN_REGIONS = {
    "asia",
    "apac",
    "japan",
    "jpn",
    "china",
    "chn",
    "taiwan",
    "twn",
    "korea",
    "kor",
    "sea",
    "russia",
    "thai",
    "emea",
    "ww",
    "hebrew",
}
GARMIN_ACRONYMS = {
    "hrm",
    "hr",
    "xt",
    "lte",
    "gps",
    "gpsmap",
    "gnss",
    "amoled",
    "ohr",
    "bsm",
    "bcm",
    "sdm",
    "rct",
    "nfc",
    "id",
}
# What fitdecode and the stream raise when a value has the wrong type, size or range. The
# OSError is a timestamp out of range, since the data is already in memory.
_DAMAGED = (
    AssertionError,
    IndexError,
    KeyError,
    OSError,
    OverflowError,
    TypeError,
    ValueError,
    pl.exceptions.PanicException,
    pl.exceptions.PolarsError,
    struct.error,
)
MODEL_WORD = re.compile(r"([a-z]*)(\d+)([a-z]*)")
CAMEL_CASE = re.compile(r"(?<=[a-z])(?=[A-Z])")


@contextlib.contextmanager
def refuse_damaged_fit() -> Iterator[None]:
    try:
        yield
    except ActivityFileError:
        raise
    except fitdecode.FitError as error:
        raise ActivityFileError(f"unreadable FIT file: {error}") from error
    except _DAMAGED as error:
        raise ActivityFileError(
            f"unreadable FIT file: damaged data ({type(error).__name__})"
        ) from error


@refuse_damaged_fit()
def read_fit(data: bytes) -> Activity:
    rows: list[dict[str, Any]] = []
    sport = Sport.OTHER
    start_time: dt.datetime | None = None
    device: str | None = None
    laps: list[Lap] = []
    sensors: dict[int, _DeviceInfo] = {}
    pauses: list[Pause] = []
    stopped: dt.datetime | None = None
    workout_name: str | None = None
    steps: list[Any] = []
    figures: DeviceFigures | None = None
    lengths: list[LengthMessage] = []
    pool_length: float | None = None
    open_water = False
    session_seen = False
    stryd: set[int] = set()
    with fitdecode.FitReader(io.BytesIO(data), check_crc=fitdecode.CrcCheck.ENABLED) as reader:
        for frame in reader:
            if not isinstance(frame, fitdecode.FitDataMessage):
                continue
            if frame.name == "record":
                row = _record(frame)
                if stryd:
                    read_stryd(frame, stryd, row)
                rows.append(row)
            elif frame.name == "developer_data_id":
                developer = _value(frame, "developer_data_index")
                if isinstance(developer, int):
                    if _value(frame, "application_id") == APPLICATION_ID:
                        stryd.add(developer)
                    else:
                        stryd.discard(developer)
            elif frame.name == "event" and _value(frame, "event") == "timer":
                when = _value(frame, "timestamp")
                event = _value(frame, "event_type")
                if not isinstance(when, dt.datetime):
                    continue
                if event in {"stop", "stop_all", "stop_disable", "stop_disable_all"}:
                    stopped = stopped or when
                elif event == "start" and stopped is not None:
                    if when > stopped:
                        pauses.append(Pause(stopped, when))
                    stopped = None
            elif frame.name == "workout":
                workout_name = text(_value(frame, "wkt_name"))
            elif frame.name == "workout_step":
                steps.append(frame)
            elif frame.name == "length" and _value(frame, "length_type") in {"active", "idle"}:
                rest = _value(frame, "length_type") == "idle"
                lengths.append(
                    LengthMessage(
                        start=moment(_value(frame, "start_time")),
                        end=moment(_value(frame, "timestamp")),
                        rest=rest,
                        stroke=text(_value(frame, "swim_stroke")),
                        strokes=count(_value(frame, "total_strokes")),
                        seconds=number(_value(frame, "total_timer_time")),
                        elapsed=number(_value(frame, "total_elapsed_time")),
                    )
                )
            elif frame.name == "lap":
                lap = _lap(frame)
                if lap is not None:
                    laps.append(lap)
            elif frame.name == "session" and not session_seen:
                session_seen = True
                pool_length = number(_value(frame, "pool_length"))
                open_water = _value(frame, "sub_sport") == "open_water"
                figures = DeviceFigures(
                    aerobic_training_effect=number(_value(frame, "total_training_effect")),
                    anaerobic_training_effect=number(
                        _value(frame, "total_anaerobic_training_effect")
                    ),
                    exercise_load=number(_value(frame, "training_load_peak")),
                    calories_kcal=count(_value(frame, "total_calories")),
                )
                sport = _sport(_value(frame, "sport"), _value(frame, "sub_sport"))
                start_time = moment(_value(frame, "start_time"))
            elif frame.name == "device_info":
                index = _value(frame, "device_index")
                if isinstance(index, int) and index > 0:
                    sensors.setdefault(index, _DeviceInfo()).update(frame)
            elif frame.name == "file_id" and device is None:
                creator = _DeviceInfo()
                creator.update(frame)
                device = creator.name
    if stopped is not None:
        end = max(
            (row["timestamp"] for row in rows if isinstance(row["timestamp"], dt.datetime)),
            default=stopped,
        )
        if end > stopped:
            pauses.append(Pause(stopped, end))
    for row in rows:
        if sport.is_running and row["cadence"] is not None:
            row["cadence"] *= 2
        if row.get("stryd_cadence") is not None:
            if sport.cadence_unit == "steps/min":
                row["stryd_cadence"] *= 2
                if row["cadence"] is None:
                    row["cadence"] = row["stryd_cadence"]
            else:
                row["stryd_cadence"] = None
    pool = (
        pool_swim(lengths, pool_length, rows, start_time)
        if sport is Sport.SWIMMING and not open_water
        else None
    )
    return Activity.from_rows(
        rows,
        pool_swim=pool,
        sport=sport,
        source_format="fit",
        device=device,
        start_time=start_time,
        laps=laps,
        device_figures=figures if figures and figures.recorded else None,
        workout=read_workout(workout_name, steps, sport),
        pauses=tuple(pauses),
        sensors=tuple(info.sensor() for info in sensors.values() if info.external),
    )


def _trigger(value: object) -> LapTrigger | None:
    if value is None:
        return None
    if isinstance(value, str) and value.startswith("position_"):
        return LapTrigger.POSITION
    return {
        "manual": LapTrigger.MANUAL,
        "time": LapTrigger.TIME,
        "distance": LapTrigger.DISTANCE,
        "session_end": LapTrigger.END,
    }.get(str(value), LapTrigger.OTHER)


def _lap(frame: Any) -> Lap | None:
    start_time = _value(frame, "start_time")
    if not isinstance(start_time, dt.datetime):
        return None
    elapsed = number(_value(frame, "total_elapsed_time"))
    distance = number(_value(frame, "total_distance"))
    return Lap(
        trigger=_trigger(_value(frame, "lap_trigger")),
        intensity=intensity(_value(frame, "intensity")),
        start_time=start_time.astimezone(dt.UTC),
        elapsed_s=float(elapsed) if elapsed is not None else None,
        distance_m=float(distance) if distance is not None else None,
    )


def _value(frame: Any, name: str) -> Any:
    for field in frame.get_fields(name):
        if getattr(field.field, "dev_data_index", None) is None:
            return field.value
    return None


def _record(frame: Any) -> dict[str, Any]:
    lat = _value(frame, "position_lat")
    lon = _value(frame, "position_long")
    cadence = _value(frame, "cadence")
    fractional = _value(frame, "fractional_cadence")
    if cadence is not None and fractional is not None:
        cadence += fractional
    step_length = _value(frame, "step_length")
    readings = {
        "latitude": lat * SEMICIRCLE_TO_DEGREES if lat is not None else None,
        "longitude": lon * SEMICIRCLE_TO_DEGREES if lon is not None else None,
        "distance": _value(frame, "distance"),
        "speed": _first(frame, "enhanced_speed", "speed"),
        "altitude": _first(frame, "enhanced_altitude", "altitude"),
        "heart_rate": _value(frame, "heart_rate"),
        "cadence": cadence,
        "power": _value(frame, "power"),
        "temperature": _value(frame, "temperature"),
        "ground_contact_time": _value(frame, "stance_time"),
        "vertical_oscillation": _value(frame, "vertical_oscillation"),
        "step_length": step_length / MILLIMETRES_PER_METRE if step_length is not None else None,
        "vertical_ratio": _value(frame, "vertical_ratio"),
        "ground_contact_balance": _value(frame, "stance_time_balance"),
        "respiration_rate": _respiration_rate(frame),
    }
    return {
        "timestamp": _value(frame, "timestamp"),
        **{name: within_range(value) for name, value in readings.items()},
    }


def _respiration_rate(frame: Any) -> float | None:
    expanded = None
    for field in frame.get_fields("enhanced_respiration_rate"):
        if getattr(field.field, "dev_data_index", None) is None and field.value is not None:
            if not field.is_expanded:
                return float(field.value)
            expanded = float(field.value)
    return expanded


def _first(frame: Any, *names: str) -> Any:
    for name in names:
        value = _value(frame, name)
        if value is not None:
            return value
    return None


def _sport(sport: Any, sub_sport: Any) -> Sport:
    resolved = FIT_SPORTS.get(str(sport), Sport.OTHER)
    if resolved is Sport.RUNNING:
        return FIT_RUNNING_SUB_SPORTS.get(str(sub_sport), Sport.RUNNING)
    return resolved


SENSOR_KINDS = {
    "stride_speed_distance": "footpod",
    "bike_speed_cadence": "speed_cadence",
    "bike_speed": "speed",
    "bike_cadence": "cadence",
    "bike_power": "power",
}


@dataclass
class _DeviceInfo:
    manufacturer: str | int | None = None
    product: str | int | None = None
    product_name: str | None = None
    source: str | None = None
    kind: str | None = None
    battery: str | None = None

    def update(self, frame: Any) -> None:
        manufacturer = _value(frame, "manufacturer")
        if manufacturer is not None:
            self.manufacturer = manufacturer
        product = _first(frame, "garmin_product", "product")
        if product is not None:
            self.product = product
        self.product_name = _value(frame, "product_name") or self.product_name
        self.source = _value(frame, "source_type") or self.source
        kind = _first(frame, "antplus_device_type", "ble_device_type")
        if isinstance(kind, str):
            self.kind = SENSOR_KINDS.get(kind, kind)
        battery = _value(frame, "battery_status")
        if isinstance(battery, str):
            self.battery = battery

    @property
    def name(self) -> str | None:
        maker = self.manufacturer
        if isinstance(maker, str):
            maker = MANUFACTURERS.get(maker, maker)
        product = (
            _garmin_product(self.product)
            if isinstance(self.product, str)
            else self.product_name or self.product
        )
        return " ".join(str(part) for part in (maker, product) if part is not None) or None

    @property
    def external(self) -> bool:
        return self.source in {"ant", "antplus", "bluetooth", "bluetooth_low_energy", "wifi"} or (
            self.source is None and self.kind is not None
        )

    def sensor(self) -> Sensor:
        return Sensor(self.kind or "other", self.name, self.battery)


def _garmin_product(name: str) -> str:
    words = CAMEL_CASE.sub("_", name).lower().split("_")
    return " ".join(_model_word(word) for word in words if word and word not in GARMIN_REGIONS)


def _model_word(word: str) -> str:
    match = MODEL_WORD.fullmatch(word)
    if match is None:
        return _word(word)
    letters, digits, suffix = match.groups()
    shown = f"{letters.upper()}{digits}" if len(letters) <= 2 else f"{_word(letters)} {digits}"
    if suffix in ("mm", "i") or not suffix:
        return f"{shown}{suffix}"
    if len(suffix) <= 2:
        return f"{shown}{suffix.upper()}"
    return f"{shown} {_word(suffix)}"


def _word(word: str) -> str:
    return word.upper() if word in GARMIN_ACRONYMS else word.capitalize()
