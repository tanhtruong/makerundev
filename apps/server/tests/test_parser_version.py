import dataclasses

from makerundev import Activity, Lap
from makerundev.model import STREAM_SCHEMA, Pause, Sensor, Workout, WorkoutStep, WorkoutTarget
from makerundev_server.facts import PARSER_VERSION

PARSED_BY_VERSION = {
    5: (
        (
            "timestamp",
            "latitude",
            "longitude",
            "distance",
            "speed",
            "altitude",
            "heart_rate",
            "cadence",
            "power",
            "temperature",
            "ground_contact_time",
            "vertical_oscillation",
            "step_length",
            "vertical_ratio",
            "ground_contact_balance",
            "respiration_rate",
        ),
        (
            "sport",
            "start_time",
            "records",
            "source_format",
            "device",
            "laps",
            "name",
            "pauses",
            "sensors",
            "workout",
        ),
        ("start_time", "elapsed_s", "distance_m", "trigger", "intensity"),
        ("start_time", "end_time"),
        ("kind", "name", "battery"),
        ("name", "steps"),
        ("intensity", "duration_s", "distance_m", "open_end", "target", "repeat_count", "steps"),
        ("unit", "low", "high"),
    ),
}


def test_a_new_stream_column_or_model_field_comes_with_a_parser_version_bump():
    parsed = (
        tuple(STREAM_SCHEMA),
        tuple(field.name for field in dataclasses.fields(Activity)),
        tuple(field.name for field in dataclasses.fields(Lap)),
        tuple(field.name for field in dataclasses.fields(Pause)),
        tuple(field.name for field in dataclasses.fields(Sensor)),
        tuple(field.name for field in dataclasses.fields(Workout)),
        tuple(field.name for field in dataclasses.fields(WorkoutStep)),
        tuple(field.name for field in dataclasses.fields(WorkoutTarget)),
    )

    assert parsed == PARSED_BY_VERSION[PARSER_VERSION]
