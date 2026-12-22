from collections.abc import Iterator
from dataclasses import dataclass

from makerundev.metrics import Split, Summary, select_range, splits, summarize
from makerundev.model import Activity, Lap


@dataclass(frozen=True, slots=True)
class RecordedRange:
    start_s: float
    end_s: float
    summary: Summary


def _recorded(activity: Activity, start_s: float, end_s: float) -> RecordedRange | None:
    times = activity.records["timestamp"]
    start_s = max(0.0, start_s)
    end_s = min(end_s, (times[-1] - times[0]).total_seconds())
    try:
        selected = select_range(activity, start_s, end_s)
    except ValueError:
        return None
    return RecordedRange(start_s, end_s, summarize(selected))


def lap_ranges(activity: Activity) -> Iterator[tuple[Lap, RecordedRange | None]]:
    times = activity.records["timestamp"]
    for i, lap in enumerate(activity.laps):
        start = (lap.start_time - times[0]).total_seconds()
        if lap.elapsed_s is not None:
            end = start + lap.elapsed_s
        elif i + 1 < len(activity.laps):
            end = (activity.laps[i + 1].start_time - times[0]).total_seconds()
        else:
            end = (times[-1] - times[0]).total_seconds()
        yield lap, _recorded(activity, start, end)


def split_ranges(activity: Activity) -> Iterator[tuple[Split, RecordedRange | None]]:
    start = 0.0
    for split in splits(activity):
        end = start + split.elapsed_s
        yield split, _recorded(activity, start, end)
        start = end
