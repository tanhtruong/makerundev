import math
from collections.abc import Sequence
from decimal import ROUND_HALF_EVEN, Decimal
from enum import StrEnum

from makerundev.model import Sport

METRES_PER_MILE = 1609.344


class Unit(StrEnum):
    KM = "km"
    MI = "mi"

    @property
    def metres(self) -> float:
        return METRES_PER_MILE if self is Unit.MI else 1000.0


def _rounded(
    value: float, digits: int = 0, shift: int = 0, factor: Decimal = Decimal(1)
) -> Decimal:
    exact = (Decimal(repr(float(value))) * factor).scaleb(shift)
    rounded = exact.quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_EVEN)
    return rounded.copy_abs() if rounded.is_zero() else rounded


def _fixed(value: float, digits: int = 0, shift: int = 0) -> str:
    return f"{_rounded(value, digits, shift):f}"


def _signed(rounded: Decimal) -> str:
    return f"+{rounded:f}" if rounded > 0 else f"{rounded:f}"


def distance(meters: float | None, unit: Unit = Unit.KM) -> str:
    if meters is None:
        return "-"
    if unit is Unit.KM:
        return f"{_fixed(meters, 2, shift=-3)} km"
    return f"{_fixed(meters / unit.metres, 2)} {unit}"


def duration(seconds: float | None) -> str:
    if seconds is None:
        return "-"
    total = int(_rounded(seconds))
    hours, rest = divmod(total, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours}:{minutes:02d}:{secs:02d}" if hours else f"{minutes}:{secs:02d}"


def swim_pace(seconds_per_100m: float | None) -> str:
    return "-" if seconds_per_100m is None else f"{duration(seconds_per_100m)} /100 m"


def pace(seconds_per_km: float | None, unit: Unit = Unit.KM) -> str:
    if seconds_per_km is None:
        return "-"
    per_unit = seconds_per_km if unit is Unit.KM else seconds_per_km * (unit.metres / 1000)
    return f"{duration(per_unit)} /{unit}"


SECONDS_PER_HOUR = Decimal(3600)


def speed(metres_per_second: float | None, unit: Unit = Unit.KM) -> str:
    if metres_per_second is None:
        return "-"
    per_hour = SECONDS_PER_HOUR / Decimal(repr(unit.metres))
    label = "km/h" if unit is Unit.KM else "mph"
    return f"{_rounded(metres_per_second, 1, factor=per_hour):f} {label}"


def heart_rate(bpm: float | None) -> str:
    return "-" if bpm is None else f"{_fixed(bpm)} bpm"


def metres(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value)} m"


def trimp(value: float | None) -> str:
    return "-" if value is None else _fixed(value)


def training_load(value: float) -> str:
    return _fixed(value)


def form(fitness: float, fatigue: float) -> str:
    return _signed(_rounded(fitness) - _rounded(fatigue))


def decoupling(percent: float | None) -> str:
    return "-" if percent is None else f"{_signed(_rounded(percent, 1))}%"


def power(watts: float | None) -> str:
    return "-" if watts is None else f"{_fixed(watts)} W"


def power_per_kg(watts_per_kg: float | None) -> str:
    return "-" if watts_per_kg is None else f"{_fixed(watts_per_kg, 2)} W/kg"


def ground_contact(milliseconds: float | None) -> str:
    return "-" if milliseconds is None else f"{_fixed(milliseconds)} ms"


def vertical_oscillation(millimetres: float | None) -> str:
    return "-" if millimetres is None else f"{_fixed(millimetres, 1, shift=-1)} cm"


def step_length(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value, 2)} m"


def vertical_ratio(percent: float | None) -> str:
    return "-" if percent is None else f"{_fixed(percent, 1)}%"


def ground_contact_balance(percent: float | None) -> str:
    return "-" if percent is None else f"{_fixed(percent, 1)}%"


def respiration_rate(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value, 1)} breaths/min"


def cadence(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value)} steps/min"


def cycling_cadence(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value)} rpm"


def leg_spring_stiffness(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value, 1)} kN/m"


def humidity(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value)}%"


def temperature(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value, 1)} °C"


def training_effect(value: float | None) -> str:
    return "-" if value is None else _fixed(value, 1)


def exercise_load(value: float | None) -> str:
    return "-" if value is None else _fixed(value)


def calories(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value)} kcal"


def hrv(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value)} ms"


def health_score(value: float | None) -> str:
    return "-" if value is None else _fixed(value)


def vo2_max(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value, 1)} mL/kg/min"


def weight(value: float | None) -> str:
    return "-" if value is None else f"{_fixed(value, 1)} kg"


def vdot(value: float | None) -> str:
    return "-" if value is None else _fixed(value, 1)


def zone_share(share: float) -> str:
    return f"{_fixed(share, shift=2)}%"


NAMED_DISTANCES_M = {21097.5: "Half marathon", 42195.0: "Marathon"}


def distance_name(meters: float) -> str:
    if meters in NAMED_DISTANCES_M:
        return NAMED_DISTANCES_M[meters]
    miles = round(meters / METRES_PER_MILE, 6)
    if miles >= 1 and miles.is_integer():
        return "1 mile" if miles == 1 else f"{miles:g} miles"
    if meters < 1000:
        return f"{meters:g} m"
    return f"{meters / 1000:g} km"


def zone_starts(boundaries_bpm: Sequence[float]) -> list[int]:
    return [math.ceil(boundary) for boundary in boundaries_bpm]


def zone_bounds(boundaries_bpm: Sequence[float]) -> list[tuple[int | None, int | None]]:
    starts = zone_starts(boundaries_bpm)
    lows: list[int | None] = [None, *starts]
    highs: list[int | None] = [start - 1 for start in starts]
    return list(zip(lows, [*highs, None], strict=True))


def zone_range(low_bpm: int | None, high_bpm: int | None) -> str:
    if low_bpm is None and high_bpm is not None:
        return f"up to {high_bpm} bpm"
    if high_bpm is None and low_bpm is not None:
        return f"{low_bpm} bpm and up"
    return f"{'-' if low_bpm is None else low_bpm}-{'-' if high_bpm is None else high_bpm} bpm"


SPORTS = {
    Sport.RUNNING: "Run",
    Sport.TRAIL_RUNNING: "Trail run",
    Sport.TREADMILL_RUNNING: "Treadmill",
    Sport.WALKING: "Walk",
    Sport.HIKING: "Hike",
    Sport.CYCLING: "Ride",
    Sport.SWIMMING: "Swim",
    Sport.OTHER: "Other",
}


def sport(value: Sport) -> str:
    return SPORTS[value]
