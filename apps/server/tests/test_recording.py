import sqlite3

from fastapi.testclient import TestClient
from fit_tool.profile.profile_type import (
    BatteryStatus,
    EventType,
    Intensity,
    LapTrigger,
    SourceType,
    Sport,
)
from fit_tool.profile.profile_type import WorkoutStepDuration as End
from fit_tool.profile.profile_type import WorkoutStepTarget as Target
from makerundev_server import create_app
from settings_payload import SETTINGS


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
    assert detail["pause_markers"] == [
        {"distance_m": 8.0, "elapsed_s": 2.0, "moving_s": 2.0, "duration_s": 5.0},
        {"distance_m": 88.0, "elapsed_s": 22.0, "moving_s": 22.0, "duration_s": 8.0},
    ]
    assert detail["pauses"] == [
        {"start_time": "2026-03-01T07:00:02Z", "end_time": "2026-03-01T07:00:07Z"},
        {"start_time": "2026-03-01T07:00:22Z", "end_time": "2026-03-01T07:00:30Z"},
    ]
    assert [(lap["trigger"], lap["intensity"]) for lap in detail["laps"]] == [
        ("manual", "active"),
        ("time", "rest"),
        ("distance", "active"),
    ]


def test_external_sensor_keeps_its_last_battery_without_watch_or_identifiers(tmp_path, make_fit):
    strap = {
        "device_index": 3,
        "source_type": SourceType.ANTPLUS,
        "device_type": 120,
        "manufacturer": 1,
        "product_name": "HRM",
        "product": 55555,
        "serial_number": 12345,
        "ant_device_number": 991,
    }
    devices = [
        {"device_index": 0, "source_type": SourceType.LOCAL, "manufacturer": 1, "product": 4315},
        {"device_index": 2, "source_type": SourceType.LOCAL, "manufacturer": 1, "product": 3107},
        strap | {"battery_status": BatteryStatus.GOOD},
        {"device_index": 3, "battery_status": BatteryStatus.LOW},
        {"device_index": 3, "manufacturer": 1},
        {"device_index": 3, "product_name": "HRM"},
    ]
    detail = recorded(tmp_path, make_fit([{"t": 0}, {"t": 1}], devices=devices))
    assert detail["device"] == "Garmin FR965"
    assert detail["sensors"] == [{"kind": "heart_rate", "name": "Garmin HRM", "battery": "low"}]


def test_battery_reports_before_identification_belong_only_to_connected_sensors(tmp_path, make_fit):
    devices = [
        {"device_index": 1, "battery_status": BatteryStatus.GOOD},
        {"device_index": 2, "battery_status": BatteryStatus.LOW},
        {
            "device_index": 2,
            "source_type": SourceType.BLUETOOTH_LOW_ENERGY,
            "device_type": 6,
            "manufacturer": 1,
        },
    ]
    detail = recorded(tmp_path, make_fit([{"t": 0}], devices=devices))
    assert detail["sensors"] == [{"kind": "footpod", "name": "Garmin", "battery": "low"}]


def test_deeply_nested_workout_keeps_its_steps_readable_after_import(tmp_path, make_fit):
    loop = dict(
        duration_type=End.REPEAT_UNTIL_STEPS_CMPLT,
        duration_step=0,
        target_type=Target.OPEN,
        target_repeat_steps=2,
    )
    steps = [dict(duration_type=End.TIME, duration_time=30), *([loop] * 300)]
    detail = recorded(tmp_path, make_fit([{"t": 0}], workout=steps))
    pending = list(detail["workout"]["steps"])
    durations = []
    while pending:
        step = pending.pop()
        pending.extend(step["steps"])
        durations.append(step["duration_s"])
    assert len(durations) == 301
    assert durations[-1] == 30


def test_device_figures_survive_import_without_changing_the_calculated_figures(tmp_path, make_fit):
    rows = [{"t": i, "distance": i * 4, "hr": 150} for i in range(301)]
    fields = {
        "total_training_effect": 3.7,
        "total_anaerobic_training_effect": 0.0,
        "training_load_peak": 84.25,
        "total_calories": 317,
    }
    client = TestClient(create_app(data_dir=tmp_path))
    client.put("/api/settings", json=SETTINGS)
    plain = recorded(tmp_path, make_fit(rows))
    watch = recorded(tmp_path, make_fit(rows, session_fields=fields))

    assert watch.pop("device_figures") == {
        "aerobic_training_effect": 3.7,
        "anaerobic_training_effect": 0.0,
        "exercise_load": 84.25,
        "calories_kcal": 317,
    }
    assert plain.pop("device_figures") is None
    assert plain["trimp"] > 0
    assert {**watch, "id": plain["id"]} == plain


def test_pause_events_keep_their_times_even_when_they_share_a_recorded_distance(tmp_path, make_fit):
    rows = [{"t": 0, "distance": 0}, {"t": 10, "distance": 40}, {"t": 50, "distance": 80}]
    timer = [
        (7, EventType.STOP),
        (9, EventType.START),
        (13, EventType.STOP),
        (18, EventType.START),
        (32, EventType.STOP),
        (40, EventType.START),
    ]

    detail = recorded(tmp_path, make_fit(rows, timer=timer))

    assert detail["pause_markers"] == [
        {"distance_m": 0.0, "moving_s": 7.0, "elapsed_s": 7.0, "duration_s": 2.0},
        {"distance_m": 40.0, "moving_s": 10.0, "elapsed_s": 13.0, "duration_s": 5.0},
        {"distance_m": 40.0, "moving_s": 10.0, "elapsed_s": 32.0, "duration_s": 8.0},
    ]


def test_time_axes_keep_moving_and_elapsed_time_apart_and_sample_the_selected_axis(
    tmp_path, make_fit
):
    rows = [
        {"t": i, "distance": max(0, i - 2000) + max(0, i - 2500) * 4, "hr": 140}
        for i in range(3000)
    ]
    recorded_run = recorded(tmp_path, make_fit(rows))
    url = f"/api/activities/{recorded_run['id']}"
    client = TestClient(create_app(data_dir=tmp_path))
    moving = client.get(url, params={"axis": "time"}).json()
    elapsed = client.get(url, params={"axis": "elapsed"}).json()

    assert moving["series_axis"] == "time"
    assert moving["series"][1]["moving_s"] == 1
    assert recorded_run["series"][1]["moving_s"] == 5
    assert moving["series"][-1]["moving_s"] == moving["moving_s"] == 999
    assert elapsed["series_axis"] == "elapsed"
    assert elapsed["series"][-1]["elapsed_s"] == 2999
    rest = [p for p in elapsed["series"] if p["elapsed_s"] < 2000]
    assert len(rest) > 600
    assert {p["moving_s"] for p in rest} == {0}
    assert client.get(url, params={"axis": "bogus"}).status_code == 422


def test_a_treadmill_recording_without_distance_still_charts_heart_rate(tmp_path, make_fit):
    detail = recorded(tmp_path, make_fit([{"t": i, "hr": 130 + i % 10} for i in range(2001)]))

    assert detail["series_axis"] == "elapsed"
    assert len(detail["series"]) == 1000
    assert detail["series"][-1]["elapsed_s"] == 2000
    assert detail["series_bounds"]["heart_rate_bpm"] == {"low": 130, "high": 139}


def test_sensor_facts_come_from_storage_and_version_four_rows_catch_up_at_startup(
    tmp_path, make_fit
):
    rows = [
        {"t": i, "distance": i * 4, "power": 250, "temperature": 5, "vertical_ratio": 8.0}
        for i in range(60)
    ]
    run = recorded(tmp_path, make_fit(rows))
    url = f"/api/activities/{run['id']}"
    client = TestClient(create_app(data_dir=tmp_path))
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(
            "UPDATE activities SET facts_version=4, max_power_w=703,"
            " avg_temperature_c=NULL, avg_vertical_ratio_percent=NULL"
        )
    stored = client.get(url).json()
    assert stored["max_power_w"] == 703
    assert stored["avg_temperature_c"] is None
    assert stored["running_dynamics"]["vertical_ratio_percent"] is None
    restarted = TestClient(create_app(data_dir=tmp_path))
    caught_up = restarted.get(url).json()
    assert caught_up["max_power_w"] == 250
    assert caught_up["avg_temperature_c"] == 5
    assert caught_up["running_dynamics"]["vertical_ratio_percent"] == 8


def test_swim_strokes_never_show_as_steps_or_pedal_revolutions(tmp_path, make_fit):
    rows = [{"t": 0, "distance": 0, "cadence": 29}, {"t": 20, "distance": 25, "cadence": 32}]
    swim = recorded(tmp_path, make_fit(rows, sport=Sport.SWIMMING))

    assert swim["avg_cadence_spm"] is swim["max_cadence_spm"] is None
    assert swim["series_bounds"]["cadence_spm"] is swim["series_bounds"]["cadence_rpm"] is None
