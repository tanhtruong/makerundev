import datetime as dt

import httpx2
from fastapi.testclient import TestClient
from garmin_fake import FakeGarmin, save_key
from makerundev_server import create_app
from settings_payload import SETTINGS

PREVIEW = "/api/garmin/settings"
TODAY = dt.datetime(2026, 3, 2, 12, tzinfo=dt.UTC)


def app(tmp_path, fake):
    return TestClient(
        create_app(
            data_dir=tmp_path,
            garmin_transport=httpx2.MockTransport(fake),
            garmin_pause=0,
            clock=lambda: TODAY,
        )
    )


def test_preview_prefers_running_zones_and_latest_weight_without_updating_settings(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.zones = [
        {"sport": "DEFAULT", "maxHeartRateUsed": 191},
        {
            "sport": "RUNNING",
            "maxHeartRateUsed": 198,
            "restingHeartRateUsed": 45,
            "lactateThresholdHeartRateUsed": 173,
            "zone1Floor": 100,
            "zone2Floor": 121,
            "zone3Floor": 142,
            "zone4Floor": 163,
            "zone5Floor": 181,
        },
        {"sport": "CYCLING", "maxHeartRateUsed": 176},
    ]
    fake.health.report("2026-03-01")
    fake.health.report("2026-02-25")
    fake.health.days["2026-02-25"]["weight"]["latestWeight"]["weight"] = 74
    fake.health.previous_weight = {"calendarDate": "2024-01-01", "weight": 79}
    client = app(tmp_path, fake)
    client.put("/api/settings", json=SETTINGS)
    original = client.get("/api/settings").json()
    assert client.post(PREVIEW).status_code == 409
    save_key(client)
    response = client.post(PREVIEW)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {
        "sport": "RUNNING",
        "max_heart_rate_bpm": 198,
        "resting_heart_rate_bpm": 45,
        "threshold_heart_rate_bpm": 173,
        "zone_floors_bpm": [100, 121, 142, 163, 181],
        "body_mass_kg": 68.25,
        "weight_date": "2026-03-01",
    }
    assert client.get("/api/settings").json() == original
    assert client.get("/api/health").json()["total"] == 0


def test_preview_leaves_missing_figures_blank_and_can_use_the_previous_weigh_in(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.zones = [
        {
            "sport": "DEFAULT",
            "maxHeartRateUsed": 188,
            "restingHeartRateUsed": 0,
            "zone2Floor": 115,
            "zone3Floor": False,
            "zone4Floor": 0,
        }
    ]
    fake.health.previous_weight = {"calendarDate": "2024-07-14", "weight": 79.4}
    client = app(tmp_path, fake)
    save_key(client)
    assert client.post(PREVIEW).json() == {
        "sport": "DEFAULT",
        "max_heart_rate_bpm": 188,
        "resting_heart_rate_bpm": None,
        "threshold_heart_rate_bpm": None,
        "zone_floors_bpm": [None, 115, None, None, None],
        "body_mass_kg": 79.4,
        "weight_date": "2024-07-14",
    }
    fake.health.zones = []
    fake.health.previous_weight = None
    missing = client.post(PREVIEW).json()
    assert missing["sport"] is None
    assert missing["body_mass_kg"] is None
    assert missing["max_heart_rate_bpm"] is None


def test_preview_discards_the_response_if_the_connection_changes(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report("2026-03-01")
    client = app(tmp_path, fake)
    save_key(client)
    fake.health.after_read = lambda: client.delete("/api/garmin/key")
    assert client.post(PREVIEW).status_code == 409
    assert client.get("/api/settings").json()["settings"] is None


def test_preview_and_garmin_sync_use_the_same_worker_slot(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    client = app(tmp_path, fake)
    save_key(client)

    def attempt_sync():
        assert client.post("/api/garmin/health/sync").status_code == 409
        assert client.post("/api/garmin/sync").status_code == 409

    fake.health.after_read = attempt_sync
    assert client.post(PREVIEW).json()["zone_floors_bpm"] == [None] * 5
    fake.health.after_read = None
    assert client.post("/api/garmin/health/sync").status_code == 202
    client.app.state.garmin_sync.join(timeout=10)
