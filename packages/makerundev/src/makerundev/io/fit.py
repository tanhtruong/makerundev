import datetime as dt
import io
import re
from typing import Any

import fitdecode

from makerundev.errors import ActivityFileError
from makerundev.model import Activity, Lap, LapIntensity, LapTrigger, Pause, Sport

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
MODEL_WORD = re.compile(r"([a-z]*)(\d+)([a-z]*)")
CAMEL_CASE = re.compile(r"(?<=[a-z])(?=[A-Z])")


def read_fit(data: bytes) -> Activity:
    rows: list[dict[str, Any]] = []
    sport = Sport.OTHER
    start_time: dt.datetime | None = None
    device: str | None = None
    laps: list[Lap] = []
    pauses: list[Pause] = []
    stopped: dt.datetime | None = None
    session_seen = False
    try:
        with fitdecode.FitReader(io.BytesIO(data), check_crc=fitdecode.CrcCheck.ENABLED) as reader:
            for frame in reader:
                if not isinstance(frame, fitdecode.FitDataMessage):
                    continue
                if frame.name == "record":
                    rows.append(_record(frame))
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
                elif frame.name == "lap":
                    lap = _lap(frame)
                    if lap is not None:
                        laps.append(lap)
                elif frame.name == "session" and not session_seen:
                    session_seen = True
                    sport = _sport(_value(frame, "sport"), _value(frame, "sub_sport"))
                    start_time = _value(frame, "start_time")
                elif frame.name == "file_id" and device is None:
                    device = _device(frame)
    except fitdecode.FitError as error:
        raise ActivityFileError(f"unreadable FIT file: {error}") from error
    if stopped is not None:
        end = max(
            (row["timestamp"] for row in rows if isinstance(row["timestamp"], dt.datetime)),
            default=stopped,
        )
        if end > stopped:
            pauses.append(Pause(stopped, end))
    if sport.is_running:
        for row in rows:
            if row["cadence"] is not None:
                row["cadence"] *= 2
    return Activity.from_rows(
        rows,
        sport=sport,
        source_format="fit",
        device=device,
        start_time=start_time,
        laps=laps,
        pauses=tuple(pauses),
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


def _intensity(value: object) -> LapIntensity | None:
    if value is None:
        return None
    if value == "interval":
        return LapIntensity.ACTIVE
    try:
        return LapIntensity(str(value))
    except ValueError:
        return LapIntensity.OTHER


def _lap(frame: Any) -> Lap | None:
    start_time = _value(frame, "start_time")
    if not isinstance(start_time, dt.datetime):
        return None
    elapsed = _value(frame, "total_elapsed_time")
    distance = _value(frame, "total_distance")
    return Lap(
        trigger=_trigger(_value(frame, "lap_trigger")),
        intensity=_intensity(_value(frame, "intensity")),
        start_time=start_time.astimezone(dt.UTC),
        elapsed_s=float(elapsed) if elapsed is not None else None,
        distance_m=float(distance) if distance is not None else None,
    )


def _value(frame: Any, name: str) -> Any:
    return frame.get_value(name, fallback=None)


def _record(frame: Any) -> dict[str, Any]:
    lat = _value(frame, "position_lat")
    lon = _value(frame, "position_long")
    cadence = _value(frame, "cadence")
    fractional = _value(frame, "fractional_cadence")
    if cadence is not None and fractional is not None:
        cadence += fractional
    step_length = _value(frame, "step_length")
    return {
        "timestamp": _value(frame, "timestamp"),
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


def _respiration_rate(frame: Any) -> float | None:
    expanded = None
    for field in frame.get_fields("enhanced_respiration_rate"):
        if field.value is not None:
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


def _device(frame: Any) -> str | None:
    manufacturer = _value(frame, "manufacturer")
    if isinstance(manufacturer, str):
        manufacturer = MANUFACTURERS.get(manufacturer, manufacturer)
    product = _value(frame, "garmin_product")
    if isinstance(product, str):
        product = _garmin_product(product)
    elif product is None:
        product = _first(frame, "product_name", "product")
    parts = [str(part) for part in (manufacturer, product) if part is not None]
    return " ".join(parts) or None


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
