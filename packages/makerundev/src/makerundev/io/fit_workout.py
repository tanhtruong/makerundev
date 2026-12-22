from dataclasses import dataclass
from typing import Any

from makerundev.model import LapIntensity, Sport, Workout, WorkoutStep, WorkoutTarget

MAX_REPEAT_DEPTH = 16


def intensity(value: object) -> LapIntensity | None:
    if value is None:
        return None
    if value == "interval":
        return LapIntensity.ACTIVE
    try:
        return LapIntensity(str(value))
    except ValueError:
        return LapIntensity.OTHER


@dataclass(frozen=True, slots=True)
class _IndexedStep:
    index: int | None
    step: WorkoutStep
    depth: int = 0


def read_workout(name: str | None, frames: list[Any], sport: Sport) -> Workout | None:
    if not frames:
        return None
    steps: list[_IndexedStep] = []
    starts: dict[int, int] = {}
    for frame in frames:
        index = frame.get_value("message_index", fallback=None)
        duration = frame.get_value("duration_type", fallback=None)
        if duration == "repeat_until_steps_cmplt" and _repeat(frame, steps, starts):
            continue
        if isinstance(index, int):
            starts[index] = len(steps)
        step = WorkoutStep(
            intensity=intensity(frame.get_value("intensity", fallback=None)),
            duration_s=frame.get_value("duration_time", fallback=None),
            distance_m=frame.get_value("duration_distance", fallback=None),
            open_end=duration == "open",
            target=_target(frame, sport),
            repeat_count=None,
            steps=(),
        )
        steps.append(_IndexedStep(index, step))
    return Workout(name, tuple(entry.step for entry in steps))


def _repeat(frame: Any, steps: list[_IndexedStep], starts: dict[int, int]) -> bool:
    index = frame.get_value("duration_step", fallback=None)
    start = starts.get(index)
    count = frame.get_value("repeat_steps", fallback=None)
    if start is None or not isinstance(count, int) or count <= 0:
        return False
    group = steps[start:]
    depth = max(entry.depth for entry in group) + 1
    if depth > MAX_REPEAT_DEPTH:
        return False
    for entry in group[1:]:
        if entry.index is not None:
            starts.pop(entry.index, None)
    repeat = WorkoutStep(
        intensity=None,
        duration_s=None,
        distance_m=None,
        open_end=False,
        target=None,
        repeat_count=count,
        steps=tuple(entry.step for entry in group),
    )
    steps[start:] = [_IndexedStep(index, repeat, depth)]
    return True


def _target(frame: Any, sport: Sport) -> WorkoutTarget | None:
    kind = frame.get_value("target_type", fallback=None)
    if kind not in ("speed", "heart_rate", "power", "cadence"):
        return None
    zone = "hr" if kind == "heart_rate" else kind
    if frame.get_value(f"target_{zone}_zone", fallback=None):
        return None
    low = frame.get_value(f"custom_target_{kind}_low", fallback=None)
    high = frame.get_value(f"custom_target_{kind}_high", fallback=None)
    if (
        not isinstance(low, (int, float))
        or not isinstance(high, (int, float))
        or low > high
        or high <= 0
    ):
        return None
    if kind == "speed" and low > 0:
        return WorkoutTarget("m/s", low, high)
    if kind == "heart_rate" and low > 100:
        return WorkoutTarget("bpm", low - 100, high - 100)
    if kind == "power" and low > 1000:
        return WorkoutTarget("W", low - 1000, high - 1000)
    if kind == "cadence":
        if sport.is_running or sport in (Sport.HIKING, Sport.WALKING):
            return WorkoutTarget("steps/min", low, high)
        if sport is Sport.CYCLING:
            return WorkoutTarget("rpm", low, high)
    return None
