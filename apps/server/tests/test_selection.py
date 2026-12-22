import pytest
from fastapi.testclient import TestClient
from makerundev_server import create_app


def import_run(tmp_path, make_fit):
    rows = [
        {
            "t": i,
            "distance": i * 4,
            "speed": 4,
            "power": 240 if 200 <= i < 1800 else 500,
            "hr": 140 if i < 1000 else 160,
            "cadence": 86,
            "altitude": 10 + min(i, 2000 - i) * 0.02,
            "stance_time": 230,
            "vertical_oscillation": 80,
            "step_length": 1300,
            "vertical_ratio": 7,
            "stance_time_balance": 49,
            "enhanced_respiration_rate": 24,
        }
        for i in range(2001)
    ]
    client = TestClient(create_app(data_dir=tmp_path))
    response = client.post("/api/activities", files=[("files", ("run.fit", make_fit(rows)))])
    activity_id = response.json()["results"][0]["activity_id"]
    return client, f"/api/activities/{activity_id}"


def test_a_selection_reads_full_samples_with_absolute_coordinates_and_relative_metrics(
    tmp_path, make_fit
):
    client, url = import_run(tmp_path, make_fit)
    initial = client.get(url).json()
    response = client.get(f"{url}/selection", params={"start_s": 200, "end_s": 1800})
    assert response.status_code == 200
    view = response.json()
    assert len(initial["series"]) == 1000
    assert len(view["series"]) == 1601
    assert view["series"][1]["distance_m"] == 804
    assert view["series"][-1]["elapsed_s"] == 1800
    stats = view["figures"]
    assert stats["distance_m"] == 6400
    assert stats["moving_s"] == stats["elapsed_s"] == 1600
    assert stats["pace_s_per_km"] == 250
    assert stats["grade_adjusted_pace_s_per_km"] == pytest.approx(250, abs=1)
    assert stats["avg_power_w"] == 240
    assert stats["avg_heart_rate_bpm"] == 150
    assert stats["avg_cadence_spm"] == 172
    assert stats["elevation_gain_m"] == stats["elevation_loss_m"] == pytest.approx(16)
    assert stats["ground_contact_time_ms"] == 230
    assert stats["vertical_oscillation_mm"] == 80
    assert stats["step_length_m"] == pytest.approx(1.3)
    assert stats["vertical_ratio_percent"] == 7
    assert stats["ground_contact_balance_percent"] == 49
    assert stats["respiration_rate_breaths_per_min"] == 24


def test_ranges_outside_the_activity_or_with_no_interval_are_refused(tmp_path, make_fit):
    client, url = import_run(tmp_path, make_fit)
    for start, end in [
        (-1, 200),
        (2, 2),
        (200, 20),
        (2000, 2100),
        (0, 2001),
        (0.1, 0.2),
        (0.5, 1.5),
    ]:
        response = client.get(f"{url}/selection", params={"start_s": start, "end_s": end})
        assert response.status_code == 422
