from fastapi.testclient import TestClient
from fit_tool.profile.profile_type import EventType, Intensity, LapTrigger
from makerundev_server import create_app


def recorded(tmp_path, data):
    client = TestClient(create_app(data_dir=tmp_path))
    response = client.post("/api/activities", files=[("files", ("run.fit", data))])
    activity_id = response.json()["results"][0]["activity_id"]
    return client.get(f"/api/activities/{activity_id}").json()


def test_timer_stops_and_lap_kinds_survive_import_without_changing_moving_time(tmp_path, make_fit):
    rows = [{"t": i, "distance": i * 4} for i in range(31)]
    laps = [
        {"t": 0, "elapsed": 10, "trigger": LapTrigger.MANUAL, "intensity": Intensity.INTERVAL},
        {"t": 10, "elapsed": 10, "trigger": LapTrigger.TIME, "intensity": Intensity.REST},
        {"t": 20, "elapsed": 10, "trigger": LapTrigger.DISTANCE, "intensity": Intensity.ACTIVE},
    ]
    timer = [
        (0, EventType.START),
        (2, EventType.STOP_ALL),
        (7, EventType.START),
        (22, EventType.STOP),
    ]
    detail = recorded(tmp_path, make_fit(rows, laps=laps, timer=timer))

    assert detail["moving_s"] == 30
    assert detail["pauses"] == [
        {"start_time": "2026-03-01T07:00:02Z", "end_time": "2026-03-01T07:00:07Z"},
        {"start_time": "2026-03-01T07:00:22Z", "end_time": "2026-03-01T07:00:30Z"},
    ]
    assert [(lap["trigger"], lap["intensity"]) for lap in detail["laps"]] == [
        ("manual", "active"),
        ("time", "rest"),
        ("distance", "active"),
    ]
