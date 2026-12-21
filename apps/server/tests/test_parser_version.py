import dataclasses

from makerundev import Activity, Lap
from makerundev.model import STREAM_SCHEMA, Pause
from makerundev_server.facts import PARSER_VERSION

PARSED_BY_VERSION = {
    3: (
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
        ("sport", "start_time", "records", "source_format", "device", "laps", "name", "pauses"),
        ("start_time", "elapsed_s", "distance_m", "trigger", "intensity"),
        ("start_time", "end_time"),
    ),
}


def test_a_new_stream_column_or_model_field_comes_with_a_parser_version_bump():
    parsed = (
        tuple(STREAM_SCHEMA),
        tuple(field.name for field in dataclasses.fields(Activity)),
        tuple(field.name for field in dataclasses.fields(Lap)),
        tuple(field.name for field in dataclasses.fields(Pause)),
    )

    assert parsed == PARSED_BY_VERSION[PARSER_VERSION]
