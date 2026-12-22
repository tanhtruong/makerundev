import math
from contextlib import contextmanager

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from makerundev_server import create_app, settings_api
from makerundev_server.db import ActivityRow, connect
from makerundev_server.store import Store
from settings_payload import SETTINGS
from sqlalchemy import select
from sqlalchemy.orm import Session

RESERVE = (140 - 50) / (190 - 50)
STEADY_RUN_TRIMP = 1000 / 60 * RESERVE * 0.64 * math.exp(1.92 * RESERVE)


def stored_trimp(data_dir) -> list[float | None]:
    with Session(connect(data_dir)) as session:
        return list(session.scalars(select(ActivityRow.trimp).order_by(ActivityRow.id)))


def upload(client: TestClient, name: str, data: bytes) -> None:
    response = client.post(
        "/api/activities", files=[("files", (name, data, "application/octet-stream"))]
    )
    assert response.status_code == 200


def test_settings_are_read_and_saved_through_the_api(tmp_path, steady_run_fit, monkeypatch):
    monkeypatch.setenv("TZ", "America/Denver")
    client = TestClient(create_app(data_dir=tmp_path))
    upload(client, "run.fit", steady_run_fit)

    unset = client.get("/api/settings").json()

    assert unset["settings"] is None
    assert unset["zone_starts_bpm"] is None
    assert unset["defaults"] == {
        "trimp_coefficients": "male",
        "zone_model": "max_hr_percent",
        "zone_thresholds_percent": [60, 70, 80, 90],
        "timezone": "America/Denver",
    }
    assert unset["highest_heart_rate_bpm"] == 140
    assert {"Europe/Copenhagen", "UTC"} <= set(unset["timezones"])
    assert "Mars/Olympus" not in unset["timezones"]

    chosen = SETTINGS | {
        "zone_floors_bpm": None,
        "threshold_heart_rate_bpm": None,
        "zone_model": "hr_reserve_percent",
        "zone_thresholds_percent": [60, 72.5, 80, 90],
        "body_mass_kg": 68.5,
    }
    saved = client.put("/api/settings", json=chosen)

    assert saved.status_code == 200
    assert saved.json() == {
        "settings": chosen,
        "zone_starts_bpm": [134, 152, 162, 176],
        "trimp_recomputed": 1,
        "trimp_unreadable": 0,
    }
    assert stored_trimp(tmp_path) == [pytest.approx(STEADY_RUN_TRIMP)]
    reread = TestClient(create_app(data_dir=tmp_path)).get("/api/settings").json()
    assert reread["settings"] == chosen
    assert reread["zone_starts_bpm"] == [134, 152, 162, 176]


def refused(field: str | tuple[str, int], message: str) -> dict[str, object]:
    loc = ["body", *field] if isinstance(field, tuple) else ["body", field]
    return {"loc": loc, "msg": message, "type": "value_error"}


ZONES = "zone_thresholds_percent"
BEATS = "Enter a value from 100 to 250 bpm."
RESTING_BEATS = "Enter a value from 20 to 120 bpm."
PERCENT = "Enter a percentage between 0 and 100."
ASCENDING = "Each zone must start above the one before it."
TIMEZONE = "Enter a timezone name such as Europe/Copenhagen."
MASS = "Enter a body mass from 30 to 200 kg."


@pytest.mark.parametrize(
    ("changes", "errors"),
    [
        ({"max_heart_rate_bpm": 300}, [refused("max_heart_rate_bpm", BEATS)]),
        ({"resting_heart_rate_bpm": 190}, [refused("resting_heart_rate_bpm", RESTING_BEATS)]),
        (
            {"max_heart_rate_bpm": 110, "resting_heart_rate_bpm": 110},
            [refused("resting_heart_rate_bpm", "Resting heart rate must be below max heart rate.")],
        ),
        ({ZONES: [60, 70, 65, 90]}, [refused((ZONES, 2), ASCENDING)]),
        ({ZONES: [60, 70, 80, 100]}, [refused((ZONES, 3), PERCENT)]),
        ({ZONES: [60, 150, 80, 90]}, [refused((ZONES, 1), PERCENT)]),
        ({"timezone": "Mars/Olympus"}, [refused("timezone", TIMEZONE)]),
        ({"body_mass_kg": 29.9}, [refused("body_mass_kg", MASS)]),
        ({"body_mass_kg": 200.1}, [refused("body_mass_kg", MASS)]),
        (
            {"max_heart_rate_bpm": 300, "timezone": "Mars/Olympus"},
            [refused("max_heart_rate_bpm", BEATS), refused("timezone", TIMEZONE)],
        ),
    ],
)
def test_invalid_settings_are_refused_field_by_field_and_not_saved(tmp_path, changes, errors):
    client = TestClient(create_app(data_dir=tmp_path))

    response = client.put("/api/settings", json=SETTINGS | changes)

    assert response.status_code == 422
    assert response.json() == {"detail": errors}
    assert client.get("/api/settings").json()["settings"] is None


def test_a_zone_list_of_the_wrong_length_is_refused(tmp_path):
    client = TestClient(create_app(data_dir=tmp_path))

    response = client.put("/api/settings", json=SETTINGS | {ZONES: [60, 70, 80]})

    assert response.status_code == 422
    assert [error["loc"] for error in response.json()["detail"]] == [["body", ZONES]]


def save(client: TestClient, **changes: object) -> dict[str, object]:
    response = client.put("/api/settings", json=SETTINGS | changes)
    assert response.status_code == 200
    return response.json()


def test_trimp_is_recomputed_only_when_an_input_to_it_changes(tmp_path, steady_run_fit):
    client = TestClient(create_app(data_dir=tmp_path))
    upload(client, "run.fit", steady_run_fit)
    save(client)

    unchanged = save(
        client, zone_thresholds_percent=[65, 70, 80, 90], timezone="UTC", body_mass_kg=70
    )
    assert (unchanged["trimp_recomputed"], unchanged["trimp_unreadable"]) == (0, 0)

    changed = save(client, trimp_coefficients="female")
    assert (changed["trimp_recomputed"], changed["trimp_unreadable"]) == (1, 0)
    assert stored_trimp(tmp_path) == [
        pytest.approx(1000 / 60 * RESERVE * 0.86 * math.exp(1.67 * RESERVE))
    ]


def test_a_null_body_mass_clears_the_saved_one(tmp_path):
    client = TestClient(create_app(data_dir=tmp_path))
    save(client, body_mass_kg=68.5)

    save(client, body_mass_kg=None)

    assert client.get("/api/settings").json()["settings"]["body_mass_kg"] is None


def test_activity_with_an_unreadable_stream_does_not_block_saving(tmp_path, steady_run_fit):
    client = TestClient(create_app(data_dir=tmp_path))
    upload(client, "run.fit", steady_run_fit)
    save(client)
    assert stored_trimp(tmp_path) != [None]
    for stream in (tmp_path / "streams").iterdir():
        stream.unlink()

    saved = save(client, trimp_coefficients="female")

    assert (saved["trimp_recomputed"], saved["trimp_unreadable"]) == (0, 1)
    assert client.get("/api/settings").json()["settings"]["trimp_coefficients"] == "female"
    assert stored_trimp(tmp_path) == [None]


def test_fixed_zone_starts_and_threshold_round_trip_without_changing_trimp(
    tmp_path, steady_run_fit
):
    client = TestClient(create_app(data_dir=tmp_path))
    upload(client, "steady.fit", steady_run_fit)
    client.put("/api/settings", json=SETTINGS)
    custom = SETTINGS | {
        "threshold_heart_rate_bpm": 169,
        "zone_floors_bpm": [95, None, 140, 159, 175],
    }
    saved = client.put("/api/settings", json=custom).json()
    assert saved["zone_starts_bpm"] == [114, 140, 159, 175]
    assert saved["trimp_recomputed"] == 0
    assert client.get("/api/settings").json()["settings"] == custom
    zones = client.get("/api/activities/1").json()["zones"]
    assert [z["name"] for z in zones] == [
        "Below zone 1",
        "Zone 1",
        "Zone 2",
        "Zone 3",
        "Zone 4",
        "Zone 5",
    ]
    assert zones[0]["high_bpm"] == 94
    assert zones[3]["elapsed_s"] == 1000
    legacy = client.put("/api/settings", json=SETTINGS | {"max_heart_rate_bpm": 195}).json()
    assert legacy["zone_starts_bpm"] == [117, 140, 159, 175]
    assert legacy["settings"]["threshold_heart_rate_bpm"] == 169
    assert legacy["trimp_recomputed"] == 1
    cleared = client.put(
        "/api/settings", json=SETTINGS | {"threshold_heart_rate_bpm": None, "zone_floors_bpm": None}
    ).json()
    assert cleared["zone_starts_bpm"] == [114, 133, 152, 171]
    assert len(client.get("/api/activities/1").json()["zones"]) == 5


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"threshold_heart_rate_bpm": 191}, ["threshold_heart_rate_bpm"]),
        ({"threshold_heart_rate_bpm": 45}, ["threshold_heart_rate_bpm"]),
        ({"zone_floors_bpm": [None, 135, None, None, None]}, ["zone_floors_bpm", 1]),
        ({"zone_floors_bpm": [0, None, None, None, None]}, ["zone_floors_bpm", 0]),
        ({"zone_floors_bpm": [None, None, None, None, 195]}, ["zone_floors_bpm", 4]),
    ],
)
def test_bad_bpm_settings_leave_the_saved_profile_intact(tmp_path, changes, field):
    client = TestClient(create_app(data_dir=tmp_path))
    original = client.put("/api/settings", json=SETTINGS).json()["settings"]
    response = client.put("/api/settings", json=SETTINGS | changes)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", *field]
    assert client.get("/api/settings").json()["settings"] == original


def test_legacy_save_preserves_the_threshold_committed_while_it_waited_to_write(tmp_path):
    store = Store(tmp_path, connect(tmp_path))
    app = FastAPI()
    app.include_router(settings_api.router(store))
    client = TestClient(app)
    client.put("/api/settings", json=SETTINGS)
    original = store.writing

    @contextmanager
    def after_other_save():
        store.writing = original
        client.put("/api/settings", json=SETTINGS | {"threshold_heart_rate_bpm": 170})
        with original:
            yield

    store.writing = after_other_save()
    response = client.put("/api/settings", json=SETTINGS | {"body_mass_kg": 69})
    assert response.json()["settings"]["threshold_heart_rate_bpm"] == 170
    assert client.get("/api/settings").json()["settings"]["body_mass_kg"] == 69
