import datetime as dt
from dataclasses import dataclass
from typing import Any

from makerundev.model import PoolSwim, SwimLength


@dataclass(frozen=True, slots=True)
class LengthMessage:
    start: dt.datetime | None
    end: dt.datetime | None
    rest: bool
    stroke: str | None
    strokes: int | None
    seconds: float | None
    elapsed: float | None

    def duration(self) -> float | None:
        if not self.rest:
            return self.seconds if self.seconds is not None else self.elapsed
        if self.elapsed is not None:
            return self.elapsed
        if self.start and self.end and self.end >= self.start:
            return (self.end - self.start).total_seconds()
        return self.seconds

    def length(self, metres: float | None) -> SwimLength:
        seconds = self.duration()
        return SwimLength(
            is_rest=self.rest,
            stroke=None if self.rest else self.stroke,
            stroke_count=None if self.rest else self.strokes,
            duration_s=seconds,
            pace_s_per_100m=seconds * 100 / metres
            if not self.rest and metres and seconds
            else None,
        )


def pool_swim(
    messages: list[LengthMessage],
    metres: float | None,
    rows: list[dict[str, Any]],
    start: dt.datetime | None,
) -> PoolSwim | None:
    if not messages:
        return None
    if not metres or metres <= 0:
        metres = None
    messages.sort(key=lambda part: part.end or part.start or dt.datetime.max.replace(tzinfo=dt.UTC))
    lengths = tuple(part.length(metres) for part in messages)
    active = [length for length in lengths if not length.is_rest]
    if not active:
        return None
    times = [length.duration_s for length in active if length.duration_s is not None]
    counts = [length.stroke_count for length in active if length.stroke_count is not None]
    seconds = sum(times) if len(times) == len(active) else None
    _distances(messages, metres, rows, messages[0].start or start)
    return PoolSwim(
        pool_length_m=metres,
        active_lengths=len(active),
        stroke_count=sum(counts) if len(counts) == len(active) else None,
        active_s=seconds,
        pace_s_per_100m=seconds * 100 / (metres * len(active)) if seconds and metres else None,
        lengths=lengths,
    )


def _distances(
    messages: list[LengthMessage],
    metres: float | None,
    rows: list[dict[str, Any]],
    origin: dt.datetime | None,
) -> None:
    records = {row["timestamp"]: row for row in reversed(rows) if row["timestamp"] is not None}

    def boundary(time: dt.datetime, distance: float) -> None:
        if time not in records:
            records[time] = dict(timestamp=time)
            rows.append(records[time])
        if not records[time].get("distance"):
            records[time]["distance"] = distance

    if origin is not None:
        boundary(origin, 0.0)
    distance = 0.0
    previous = origin
    for part in messages:
        if part.start and (previous is None or part.start > previous):
            boundary(part.start, distance)
        if not part.rest and metres:
            distance += metres
        if part.end:
            boundary(part.end, distance)
            previous = part.end
    if not metres:
        return
    left = None
    missing = []
    for time in sorted(records):
        row = records[time]
        if row.get("distance") is None:
            missing.append(row)
            continue
        if left is not None and missing:
            span = (time - left["timestamp"]).total_seconds()
            for gap in missing:
                fraction = (gap["timestamp"] - left["timestamp"]).total_seconds() / span
                gap["distance"] = left["distance"] + fraction * (row["distance"] - left["distance"])
        left = row
        missing = []
