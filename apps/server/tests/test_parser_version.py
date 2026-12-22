import dataclasses

from makerundev import Activity, Lap
from makerundev.model import (
    STREAM_SCHEMA,
    DeviceFigures,
    Pause,
    PoolSwim,
    Sensor,
    SwimLength,
    Workout,
    WorkoutStep,
    WorkoutTarget,
)
from makerundev_server.facts import PARSER_VERSION

PARSED_BY_VERSION = {
    8: (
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
            "stryd_power",
            "stryd_form_power",
            "stryd_leg_spring_stiffness",
            "stryd_cadence",
            "stryd_ground_contact_time",
            "stryd_vertical_oscillation",
            "stryd_air_power",
            "stryd_humidity",
            "stryd_temperature",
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
            "device_figures",
            "pool_swim",
        ),
        ("start_time", "elapsed_s", "distance_m", "trigger", "intensity"),
        ("start_time", "end_time"),
        ("kind", "name", "battery"),
        ("name", "steps"),
        ("intensity", "duration_s", "distance_m", "open_end", "target", "repeat_count", "steps"),
        ("unit", "low", "high"),
        ("aerobic_training_effect", "anaerobic_training_effect", "exercise_load", "calories_kcal"),
        ("is_rest", "stroke", "stroke_count", "duration_s", "pace_s_per_100m"),
        (
            "pool_length_m",
            "active_lengths",
            "stroke_count",
            "active_s",
            "pace_s_per_100m",
            "lengths",
        ),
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
        tuple(field.name for field in dataclasses.fields(DeviceFigures)),
        tuple(field.name for field in dataclasses.fields(SwimLength)),
        tuple(field.name for field in dataclasses.fields(PoolSwim)),
    )

    assert parsed == PARSED_BY_VERSION[PARSER_VERSION]
