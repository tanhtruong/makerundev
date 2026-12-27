import datetime as dt

# Past any reading, and the largest whole number a float still holds exactly.
MAX_NUMBER = 2**53


def number(value: object) -> int | float | None:
    if isinstance(value, (int, float)) and abs(value) <= MAX_NUMBER:
        return value
    return None


def count(value: object) -> int | None:
    return value if isinstance(value, int) and 0 <= value <= MAX_NUMBER else None


def moment(value: object) -> dt.datetime | None:
    return value if isinstance(value, dt.datetime) else None


def text(value: object) -> str | None:
    return value if isinstance(value, str) else None
