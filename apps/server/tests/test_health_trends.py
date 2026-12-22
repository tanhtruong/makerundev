import datetime as dt

import httpx2
from fastapi.testclient import TestClient
from garmin_fake import FakeGarmin, save_key
from makerundev_server import create_app
from settings_payload import SETTINGS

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


def test_health_trends_show_empty_dates_and_use_only_prior_observations_in_the_baseline(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    client = app(tmp_path, fake)
    assert client.get("/api/garmin/health").json()["available"] is False
    assert client.get("/api/health/trends").json()["series"] == []
    for age, value in [(0, 80), (2, 52), (28, 62), (29, 100)]:
        day = (TODAY.date() - dt.timedelta(days=age)).isoformat()
        fake.health.report(day)
        fake.health.days[day]["hrv"]["lastNightAvg"] = value
    save_key(client)
    client.post("/api/garmin/health/sync")
    client.app.state.garmin_sync.join(timeout=10)
    client.delete("/api/garmin/key")
    assert client.get("/api/garmin/health").json()["available"] is True
    for size, expected in [("90", 90), ("180", 180), ("365", 365), ("all", 30)]:
        response = client.get("/api/health/trends", params={"days": size})
        assert response.headers["cache-control"] == "no-store"
        body = response.json()
        assert len(body["dates"]) == expected
        assert body["dates"][-1] == "2026-03-02"
        series = {line["field"]: line for line in body["series"]}
        assert len(series) == 8
        assert series["average_stress"]["bounds"] == {"low": 0, "high": 1}
        assert series["sleep_s"]["bounds"] == {"low": 27300, "high": 27900}
        assert series["hrv_ms"]["bounds"] == {"low": 47.2, "high": 104.8}
        assert series["hrv_ms"]["values"][-3:] == [52, None, 80]
        assert series["hrv_ms"]["baseline"] == 57
        assert series["average_stress"]["baseline"] == 0
        assert series["sleep_s"]["values"][-1] == 27600
        assert series["weight_kg"]["values"][-1] == 68.25
    assert client.get("/api/health/trends?days=2").status_code == 422


def test_training_load_keeps_yesterdays_readings_on_their_day_across_ranges(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report("2026-03-01")
    fake.health.report("2026-02-26")
    fake.health.days["2026-02-26"]["hrv"]["lastNightAvg"] = 48
    client = app(tmp_path, fake)
    client.put("/api/settings", json=SETTINGS)

    def import_run(start):
        run = make_fit(
            [{"t": 0, "distance": 0, "hr": 140}, {"t": 60, "distance": 200, "hr": 150}], start=start
        )
        client.post(
            "/api/activities", files=[("files", ("run.fit", run, "application/octet-stream"))]
        )

    import_run(TODAY - dt.timedelta(days=2))
    assert client.get("/api/training-load").json()["load"]["health"] == []
    save_key(client)
    client.post("/api/garmin/health/sync")
    client.app.state.garmin_sync.join(timeout=10)
    for older, size, count in [(False, "90", 3), (True, "all", 1000), (False, "180", 180)]:
        if older:
            import_run(dt.datetime(2019, 1, 1, 6, tzinfo=dt.UTC))
        load = client.get("/api/training-load", params={"days": size}).json()["load"]
        assert len(load["days"]) == count
        series = {line["field"]: line for line in load["health"]}
        assert set(series) == {"sleep_s", "hrv_ms", "resting_heart_rate_bpm"}
        assert load["days"][-2]["date"] == "2026-03-01"
        assert series["hrv_ms"]["values"][-3:] == [None, 68, None]
        assert series["hrv_ms"]["baseline"] == 58
        assert len(series["sleep_s"]["values"]) == count
        assert series["sleep_s"]["values"][-2] == 27600
        assert series["resting_heart_rate_bpm"]["values"][-2] == 49

    later = TestClient(create_app(data_dir=tmp_path, clock=lambda: TODAY + dt.timedelta(days=730)))
    history = later.get("/api/training-load?days=all").json()["load"]
    pairs = [
        (day["date"], v)
        for day, v in zip(history["days"], history["health"][1]["values"], strict=True)
    ]
    assert ("2026-03-01", 68) in pairs
    assert ("2026-02-26", 48) in pairs
    assert ("2026-02-27", None) in pairs
    assert ("2026-03-02", None) in pairs
    earlier = TestClient(create_app(data_dir=tmp_path, clock=lambda: TODAY - dt.timedelta(days=1)))
    import_run(TODAY)
    future = earlier.get("/api/training-load").json()["load"]
    assert future["days"][-1]["date"] == "2026-03-02"
    assert future["health"][0]["today"] == 27600
