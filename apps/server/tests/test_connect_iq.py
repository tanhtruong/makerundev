from fastapi.testclient import TestClient
from fit_tool.profile.profile_type import Sport
from makerundev_server import create_app

STRYD_ID = bytes.fromhex("18fb2cf01a4b430dad66988c847421f4")
FIELDS = {
    "stryd_power": 267,
    "stryd_form_power": 51,
    "stryd_leg_spring_stiffness": 10.25,
    "stryd_cadence": 87,
    "stryd_ground_contact_time": 233,
    "stryd_vertical_oscillation": 8.5,
    "stryd_air_power": 7,
    "stryd_humidity": 79,
    "stryd_temperature": 18,
}


def imported(tmp_path, make_fit, app_id, sport=Sport.RUNNING):
    client = TestClient(create_app(data_dir=tmp_path))
    rows = [
        dict(
            t=0,
            distance=0,
            power=300,
            cadence=90,
            temperature=20,
            stance_time=215,
            vertical_oscillation=91,
            **FIELDS,
        ),
        dict(t=1, distance=4, **FIELDS),
        dict(t=2, distance=8, **FIELDS),
    ]
    data = make_fit(rows, stryd_app=app_id, sport=sport)
    result = client.post("/api/activities", files=[("files", ("iq.fit", data))]).json()["results"][
        0
    ]
    assert result["status"] == "imported"
    url = f"/api/activities/{result['activity_id']}"
    return client.get(url + "/records").json(), client.get(url).json()


def test_stryd_fields_reach_the_stream_and_charts_without_overwriting_native_samples(
    tmp_path, make_fit
):
    records, detail = imported(tmp_path, make_fit, STRYD_ID)
    assert [row["power"] for row in records] == [300, 267, 267]
    assert [row["cadence"] for row in records] == [180, 174, 174]
    assert [row["temperature"] for row in records] == [20, 18, 18]
    assert [row["ground_contact_time"] for row in records] == [215, 233, 233]
    assert [row["vertical_oscillation"] for row in records] == [91, 85, 85]
    assert detail["avg_power_w"] == 283.5
    readings = FIELDS | {"stryd_cadence": 174, "stryd_vertical_oscillation": 85}
    for key, expected in readings.items():
        assert records[0][key] == expected
    chart = {
        "stryd_power_w": 267,
        "stryd_form_power_w": 51,
        "stryd_leg_spring_stiffness_kn_per_m": 10.25,
        "stryd_cadence_spm": 174,
        "stryd_ground_contact_time_ms": 233,
        "stryd_vertical_oscillation_mm": 85,
        "stryd_air_power_w": 7,
        "stryd_humidity_percent": 79,
        "stryd_temperature_c": 18,
    }
    for key, value in chart.items():
        assert detail["series"][0][key] == value
        assert detail["series_bounds"][key] == {"low": value, "high": value}


def test_another_apps_matching_field_descriptions_do_not_supply_stryd_power(tmp_path, make_fit):
    records, detail = imported(tmp_path, make_fit, bytes(range(16)))
    assert records[1]["power"] is None
    assert records[1]["stryd_power"] is None
    assert detail["series_bounds"]["stryd_form_power_w"] is None


def test_stryd_cadence_counts_both_feet_and_never_substitutes_for_pedals(tmp_path, make_fit):
    records, walk = imported(tmp_path / "walk", make_fit, STRYD_ID, Sport.WALKING)
    assert records[1]["cadence"] == 174
    assert walk["series"][1]["stryd_cadence_spm"] == 174
    records, ride = imported(tmp_path / "ride", make_fit, STRYD_ID, Sport.CYCLING)
    assert records[1]["cadence"] is None
    assert ride["series"][1]["stryd_cadence_spm"] is None


def test_only_exactly_equal_full_series_share_a_chart(tmp_path, make_fit):
    client = TestClient(create_app(data_dir=tmp_path))
    rows = [
        dict(t=i, distance=4 * i, power=300 if i == 1001 else 267, **FIELDS) for i in range(3000)
    ]
    data = make_fit(rows, stryd_app=STRYD_ID)
    result = client.post("/api/activities", files=[("files", ("iq.fit", data))]).json()["results"][
        0
    ]
    detail = client.get(f"/api/activities/{result['activity_id']}").json()
    bounds = detail["series_bounds"]
    assert bounds["power_w"] == {"low": 267, "high": 300}
    assert bounds["stryd_power_w"]["high"] == 267
    assert bounds["temperature_c"] is None
    assert bounds["stryd_temperature_c"]["high"] == 18
