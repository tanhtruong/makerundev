import datetime as dt

import httpx2
from fastapi.testclient import TestClient
from garmin_fake import FakeGarmin, save_key
from makerundev_server import create_app


def test_health_trends_show_empty_dates_and_use_only_prior_observations_in_the_baseline(
    tmp_path, make_fit, make_zip
):
    today = dt.datetime(2026, 3, 2, 12, tzinfo=dt.UTC)
    fake = FakeGarmin(make_fit, make_zip)
    client = TestClient(
        create_app(
            data_dir=tmp_path,
            garmin_transport=httpx2.MockTransport(fake),
            garmin_pause=0,
            clock=lambda: today,
        )
    )
    assert client.get("/api/garmin/health").json()["available"] is False
    assert client.get("/api/health/trends").json()["series"] == []
    for age, value in [(0, 80), (2, 52), (28, 62), (29, 100)]:
        day = (today.date() - dt.timedelta(days=age)).isoformat()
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
