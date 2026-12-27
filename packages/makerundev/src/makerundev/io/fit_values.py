import datetime as dt
from typing import Any

MAX_NUMBER = 2**32 / 100  # The most a FIT distance can hold, in metres: 32 bits of centimetres.


def number(value: object) -> int | float | None:
    if isinstance(value, (int, float)) and abs(value) <= MAX_NUMBER:
        return value
    return None


def within_range(value: Any) -> Any:
    """Leave out a number too large for FIT, and pass on a wrong type for the stream to refuse."""
    return number(value) if isinstance(value, (int, float)) else value


def count(value: object) -> int | None:
    return value if isinstance(value, int) and 0 <= value <= MAX_NUMBER else None


def moment(value: object) -> dt.datetime | None:
    return value if isinstance(value, dt.datetime) else None


def text(value: object) -> str | None:
    return value if isinstance(value, str) else None
