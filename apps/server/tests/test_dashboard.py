import datetime as dt

from fastapi.testclient import TestClient
from fit_tool.profile.profile_type import Sport
from makerundev_server import create_app
from settings_payload import SETTINGS


def test_dashboard_compares_the_same_local_weekdays_and_opens_complete_past_weeks(
    tmp_path, make_fit
):
    now = dt.datetime(2026, 3, 31, 22, 30, tzinfo=dt.UTC)
    client = TestClient(create_app(data_dir=tmp_path, clock=lambda: now))
    for day, hour, seconds, sport in [
        (23, 8, 100, Sport.RUNNING),
        (27, 8, 200, Sport.RUNNING),
        (29, 22, 300, Sport.RUNNING),
        (30, 7, 400, Sport.RUNNING),
        (30, 19, 500, Sport.CYCLING),
        (31, 22, 600, Sport.RUNNING),
    ]:
        data = make_fit(
            [dict(t=i, distance=i * 4) for i in range(seconds + 1)],
            start=dt.datetime(2026, 3, day, hour, 15, tzinfo=dt.UTC),
            sport=sport,
        )
        client.post("/api/activities", files=[("files", (f"{seconds}.fit", data))])

    utc = client.get("/api/dashboard").json()
    assert utc["through"] == "2026-03-31"
    assert utc["totals"]["distance_m"] == 6000

    client.put("/api/settings", json=SETTINGS)
    view = client.get("/api/dashboard?sport=running").json()
    assert view["through"] == "2026-04-01"
    assert view["totals"] == {
        "distance_m": 5200,
        "moving_s": 1300,
        "elapsed_s": 1300,
        "active_days": 2,
        "elevation_gain_m": None,
        "activities": 3,
    }
    assert view["previous"]["distance_m"] == 400
    assert view["previous"]["active_days"] == 1
    assert view["weeks"][-2]["moving_s"] == 300
    assert view["weeks"][-2]["active_days"] == 2
    assert view["weeks"][-2]["activities"] == 2
    assert view["weeks"][-1]["elevation_gain_m"] is None
    assert view["weeks"][-1]["active_days"] == 2
    assert view["weeks"][-1]["activities"] == 3
    assert view["weeks"][0]["active_days"] == 0
    assert [day["distance_m"] for day in view["days"]] == [2800, 0, 2400, None, None, None, None]
    assert [week["distance_m"] for week in view["weeks"]] == [0] * 6 + [1200, 5200]

    past = client.get("/api/dashboard?week=2026-03-23&sport=running").json()
    assert past["through"] == "2026-03-29"
    assert past["totals"]["distance_m"] == 1200
    assert past["days"][4]["distance_m"] == 800
    assert past["previous"]["distance_m"] == 0
