import datetime as dt
import sqlite3

from fastapi.testclient import TestClient
from makerundev_server import create_app
from settings_payload import SETTINGS


def test_trends_match_list_filters_and_average_the_last_seven_recorded_values(tmp_path, make_fit):
    client = TestClient(create_app(data_dir=tmp_path))
    client.put("/api/settings", json=SETTINGS)
    for day in reversed(range(1, 11)):
        session = {} if day == 4 else {"total_calories": day * 100}
        data = make_fit(
            [dict(t=i, distance=i * 4, hr=140, cadence=90) for i in range(251)],
            start=dt.datetime(2026, 1, day, 23, 30, tzinfo=dt.UTC),
            session_fields=session,
        )
        client.post("/api/activities", files=[("files", (f"{day}.fit", data))])
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(
            "UPDATE activities SET device_calories_kcal=0, storage_key='x' WHERE filename='2.fit'"
        )
    filters = {
        "from": "2026-01-03",
        "to": "2026-01-10",
        "sport": ["running", "walking"],
        "min_distance_m": 1000,
        "max_distance_m": 1000,
    }
    listed = client.get("/api/activities", params=filters).json()
    response = client.get("/api/trends", params=filters | {"figure": "device_calories_kcal"})
    assert response.status_code == 200
    view = response.json()
    assert view["total"] == listed["total"] == 8
    assert view["missing"] == 1
    assert [p["activity_id"] for p in view["series"]] == [
        item["id"] for item in reversed(listed["items"]) if item["filename"] != "4.fit"
    ]
    assert [p["value"] for p in view["series"]] == [0, 300, 500, 600, 700, 800, 900]
    assert view["series"][1]["rolling_average"] == 150
    all_runs = client.get("/api/trends?figure=device_calories_kcal").json()
    assert all_runs["series"][-1]["rolling_average"] == 4800 / 7
    for extra in ("sport=cycling", "min_distance_m=1001", "max_distance_m=999"):
        assert client.get("/api/trends?figure=distance_m&" + extra).json()["total"] == 0
    for figure, value in [
        ("avg_cadence_spm", 180),
        ("avg_heart_rate_bpm", 140),
        ("speed_mps", 4),
        ("best_1000m_s", 250),
    ]:
        trend = client.get("/api/trends", params={"figure": figure}).json()
        assert trend["series"][1]["value"] == value


def test_trends_refuse_unknown_figures_and_reversed_ranges(tmp_path):
    client = TestClient(create_app(data_dir=tmp_path))
    for query, key in [
        ("figure=storage_key", "figure"),
        ("figure=distance_m&min_distance_m=2&max_distance_m=1", "min_distance_m"),
        ("figure=trimp&from=2026-03-02&to=2026-03-01", "from"),
    ]:
        result = client.get("/api/trends?" + query)
        assert result.status_code == 422
        assert result.json()["detail"][0]["loc"] == ["query", key]
