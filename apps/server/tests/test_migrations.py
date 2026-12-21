import datetime as dt
import hashlib
import sqlite3

import polars as pl
import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from makerundev.model import normalize_records
from makerundev_server import create_app
from makerundev_server.db import MIGRATIONS, Base, connect
from makerundev_server.facts import FACTS_VERSION, PARSER_VERSION
from sqlalchemy import create_engine

SCHEMA_0_1_0 = """
CREATE TABLE activities (
    id INTEGER NOT NULL,
    sha256 VARCHAR(64) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    source_format VARCHAR(8) NOT NULL,
    sport VARCHAR(32) NOT NULL,
    device VARCHAR(128),
    start_time DATETIME NOT NULL,
    distance_m FLOAT NOT NULL,
    elapsed_s FLOAT NOT NULL,
    moving_s FLOAT NOT NULL,
    pace_s_per_km FLOAT,
    avg_heart_rate FLOAT,
    max_heart_rate FLOAT,
    elevation_gain_m FLOAT NOT NULL,
    imported_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (sha256)
);
CREATE INDEX ix_activities_start_time ON activities (start_time);
INSERT INTO activities VALUES (
    1, 'ab', 'old.fit', 'fit', 'running', NULL, '2026-02-01 06:30:00.000000',
    5000.0, 1500.0, 1490.0, 298.0, 150.0, 170.0, 20.0, '2026-02-01 08:00:00.000000'
);
"""


def head_revision() -> str | None:
    return ScriptDirectory(str(MIGRATIONS)).get_current_head()


def assert_at_head_and_matches_models(engine) -> None:
    with engine.connect() as connection:
        context = MigrationContext.configure(connection, opts={"render_as_batch": True})
        assert context.get_current_revision() == head_revision()
        assert compare_metadata(context, Base.metadata) == []


def test_new_data_directory_is_created_at_head_and_matches_the_models(tmp_path):
    engine = connect(tmp_path)

    assert_at_head_and_matches_models(engine)


def test_database_from_before_migrations_upgrades_and_keeps_its_activities(tmp_path):
    with sqlite3.connect(tmp_path / "pacelab.db") as legacy:
        legacy.executescript(SCHEMA_0_1_0)
    (tmp_path / "streams").mkdir()
    stream = normalize_records([{"timestamp": dt.datetime(2026, 2, 1, 6, 30, tzinfo=dt.UTC)}])
    stream.write_parquet(tmp_path / "streams" / "ab.parquet")

    connect(tmp_path)
    with sqlite3.connect(tmp_path / "pacelab.db") as db:
        assert db.execute("SELECT facts_version, laps FROM activities").fetchall() == [(0, None)]

    client = TestClient(create_app(data_dir=tmp_path))

    with sqlite3.connect(tmp_path / "pacelab.db") as db:
        caught_up = db.execute("SELECT facts_version, laps FROM activities").fetchall()
    assert caught_up == [(FACTS_VERSION, "[]")]
    activities = client.get("/api/activities").json()["items"]
    assert [(a["filename"], a["start_time"]) for a in activities] == [
        ("old.fit", "2026-02-01T06:30:00Z")
    ]
    assert_at_head_and_matches_models(connect(tmp_path))
    with sqlite3.connect(tmp_path / "pacelab.db") as db:
        identity = db.execute(
            "SELECT sha256, storage_key, external_source, external_id FROM activities"
        ).fetchall()
    assert identity == [("ab", "ab", None, None)]
    assert len(client.get(f"/api/activities/{activities[0]['id']}/records").json()) == 1
    assert client.get(f"/api/activities/{activities[0]['id']}").status_code == 200
    duplicate = (
        "INSERT INTO activities (sha256, storage_key, filename, source_format, sport,"
        " start_time, distance_m, elapsed_s, moving_s, elevation_gain_m, imported_at)"
        " VALUES ('ab', 'other', 'again.fit', 'fit', 'running', '2026-02-02 06:30:00',"
        " 1.0, 1.0, 1.0, 0.0, '2026-02-02 08:00:00')"
    )
    with sqlite3.connect(tmp_path / "pacelab.db") as db, pytest.raises(sqlite3.IntegrityError):
        db.execute(duplicate)


def test_strava_only_activities_get_the_strava_name_they_were_stored_under(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'makerundev.db'}")
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0006")
    insert = (
        "INSERT INTO activities (sha256, storage_key, external_source, external_id, filename,"
        " source_format, sport, start_time, distance_m, elapsed_s, moving_s, elevation_gain_m,"
        " imported_at) VALUES (?, ?, ?, ?, ?, 'fit', 'running', '2026-02-01 06:30:00',"
        " 1.0, 1.0, 1.0, 0.0, '2026-02-01 08:00:00')"
    )
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(insert, (None, "strava-1", "strava", "1", "Lunch Run"))
        db.execute(insert, ("cd", "cd", "strava", "2", "watch.fit"))
        db.execute(insert, ("ef", "ef", None, None, "other.gpx"))
        db.execute(insert, (None, "strava-3", "strava", "3", "Strava activity"))
        db.execute(insert, (None, "strava-4", "strava", "4", " Hill reps\t"))
        db.execute(insert, (None, "strava-5", "strava", "5", "  "))

    connect(tmp_path)

    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        names = db.execute("SELECT storage_key, name FROM activities ORDER BY id").fetchall()
    assert names == [
        ("strava-1", "Lunch Run"),
        ("cd", None),
        ("ef", None),
        ("strava-3", None),
        ("strava-4", "Hill reps"),
        ("strava-5", None),
    ]


def test_athlete_settings_hold_at_most_one_row(tmp_path):
    connect(tmp_path)
    insert = (
        "INSERT INTO athlete_settings"
        " (id, max_hr, resting_hr, trimp_coefficients, timezone, zone_model, zone_thresholds)"
        " VALUES (2, 190, 50, 'male', 'UTC', 'max_hr_percent', '[60, 70, 80, 90]')"
    )

    with sqlite3.connect(tmp_path / "makerundev.db") as db, pytest.raises(sqlite3.IntegrityError):
        db.execute(insert)


def test_activities_without_a_file_are_told_apart_by_their_external_identity(tmp_path):
    connect(tmp_path)
    insert = (
        "INSERT INTO activities (storage_key, external_source, external_id, filename,"
        " source_format, sport, start_time, distance_m, elapsed_s, moving_s, elevation_gain_m,"
        " imported_at) VALUES (?, 'strava', ?, 'Run', 'strava', 'running',"
        " '2026-02-01 06:30:00', 1.0, 1.0, 1.0, 0.0, '2026-02-01 08:00:00')"
    )

    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(insert, ("strava-1", "1"))
        db.execute(insert, ("strava-2", "2"))
        with pytest.raises(sqlite3.IntegrityError):
            db.execute(insert, ("strava-3", "2"))


def test_activities_synced_from_strava_before_laps_are_marked_to_fetch_their_laps(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'makerundev.db'}")
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0007")
    insert = (
        "INSERT INTO activities (sha256, storage_key, external_source, external_id, filename,"
        " source_format, sport, start_time, distance_m, elapsed_s, moving_s, elevation_gain_m,"
        " laps, imported_at) VALUES (?, ?, 'strava', ?, 'Run', 'strava', 'running',"
        " '2026-02-01 06:30:00', 1.0, 1.0, 1.0, 0.0, ?, '2026-02-01 08:00:00')"
    )
    file_laps = '[{"start_time": "2026-02-01T06:30:00+00:00", "elapsed_s": 1.0, "distance_m": 1.0}]'
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(insert, (None, "strava-1", "1", "[]"))
        db.execute(insert, ("ab", "ab", "2", file_laps))

    connect(tmp_path)

    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        laps = db.execute("SELECT storage_key, laps FROM activities ORDER BY id").fetchall()
    assert laps == [("strava-1", None), ("ab", file_laps)]


def test_stored_sync_messages_become_outcome_codes(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'makerundev.db'}")
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0010")
    columns = "(id, backfill_done, syncing, sync_message, imported, matched, skipped{})"
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(
            f"INSERT INTO strava_connection {columns.format('')} VALUES (1, 0, 0, ?, 0, 0, '[]')",
            ("Paused at Strava's 15-minute rate limit. Sync again in a quarter of an hour.",),
        )
        db.execute(
            f"INSERT INTO garmin_connection {columns.format(', api_key')}"
            " VALUES (1, 0, 0, ?, 0, 0, '[]', 'key')",
            ("Garmin asked to slow down. Sync again in 7 minutes.",),
        )

    connect(tmp_path)

    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        outcomes = [
            db.execute(f"SELECT sync_outcome, resume_at FROM {table}").fetchone()
            for table in ("strava_connection", "garmin_connection")
        ]
    assert outcomes == [("paused_short", None), ("paused", None)]


def test_a_data_directory_from_0_10_0_gains_newly_parsed_columns_after_one_start_up(
    tmp_path, make_fit
):
    rows = [
        {
            "t": float(i),
            "distance": i * 3.0,
            "step_length": 1200.0,
            "stance_time": 250.0,
            "vertical_ratio": 7.8,
            "stance_time_balance": 48.9,
            "enhanced_respiration_rate": 24.2,
        }
        for i in range(601)
    ]
    fit = make_fit(rows)
    client = TestClient(create_app(data_dir=tmp_path))
    response = client.post(
        "/api/activities", files=[("files", ("run.fit", fit, "application/octet-stream"))]
    )
    activity_id = response.json()["results"][0]["activity_id"]
    engine = create_engine(f"sqlite:///{tmp_path / 'makerundev.db'}")
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.downgrade(config, "0014")
    stream = tmp_path / "streams" / f"{hashlib.sha256(fit).hexdigest()}.parquet"
    pl.read_parquet(stream).drop(
        "step_length", "vertical_ratio", "ground_contact_balance", "respiration_rate"
    ).write_parquet(stream)

    restarted = TestClient(create_app(data_dir=tmp_path))

    records = restarted.get(f"/api/activities/{activity_id}/records").json()
    assert {record["step_length"] for record in records} == {1.2}
    assert {
        (r["vertical_ratio"], r["ground_contact_balance"], r["respiration_rate"]) for r in records
    } == {(7.8, 48.9, 24.2)}
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        versions = db.execute("SELECT facts_version, parser_version FROM activities").fetchall()
    assert versions == [(FACTS_VERSION, PARSER_VERSION)]
    assert_at_head_and_matches_models(connect(tmp_path))
