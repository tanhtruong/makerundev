import sqlite3

import pytest
from fastapi.testclient import TestClient
from fit_tool.profile.profile_type import LengthType, Sport, SubSport, SwimStroke
from makerundev_server import create_app

LENGTHS = [
    dict(
        start=0,
        end=31,
        length_type=LengthType.ACTIVE,
        swim_stroke=SwimStroke.BREASTSTROKE,
        total_elapsed_time=31,
        total_timer_time=22.062,
        total_strokes=7,
    ),
    dict(start=31, end=41, length_type=LengthType.IDLE, total_timer_time=0),
    dict(
        start=41,
        end=66,
        length_type=LengthType.ACTIVE,
        swim_stroke=SwimStroke.FREESTYLE,
        total_elapsed_time=25,
        total_timer_time=25,
        total_strokes=11,
    ),
]


def upload(tmp_path, data):
    client = TestClient(create_app(data_dir=tmp_path))
    result = client.post("/api/activities", files=[("files", ("pool.fit", data))]).json()[
        "results"
    ][0]
    assert result["status"] == "imported"
    return client.get(f"/api/activities/{result['activity_id']}").json()


@pytest.mark.parametrize(
    "records",
    [
        [],
        [dict(t=31, distance=25), dict(t=66, hr=122)],
        [dict(t=0, hr=101), dict(t=31, hr=113), dict(t=66, hr=122)],
        [dict(t=31, distance=25), dict(t=66, distance=50)],
    ],
)
def test_pool_swim_counts_the_first_length_and_keeps_rests_out_of_pace(tmp_path, make_fit, records):
    fit = make_fit(
        records,
        sport=Sport.SWIMMING,
        sub_sport=SubSport.LAP_SWIMMING,
        session_fields={"pool_length": 25},
        lengths=LENGTHS,
    )
    detail = upload(tmp_path, fit)
    assert detail["distance_m"] == 50
    pool = detail["pool_swim"]
    assert pool["pool_length_m"] == 25
    assert pool["active_lengths"] == 2
    assert pool["stroke_count"] == 18
    assert pool["active_s"] == pytest.approx(47.062)
    assert pool["pace_s_per_100m"] == pytest.approx(94.124)
    first, rest, last = pool["lengths"]
    assert first["stroke"] == "breaststroke"
    assert first["stroke_count"] == 7
    assert first["pace_s_per_100m"] == pytest.approx(88.248)
    assert rest["is_rest"] and rest["duration_s"] == 10
    assert rest["pace_s_per_100m"] is rest["stroke_count"] is None
    assert last["stroke"] == "freestyle"
    assert last["pace_s_per_100m"] == 100
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute("UPDATE activities SET pool_swim=NULL,parser_version=7")
    restarted = TestClient(create_app(data_dir=tmp_path))
    assert restarted.get(f"/api/activities/{detail['id']}").json()["pool_swim"] == pool


def test_open_water_has_no_pool_and_unknown_pool_distance_does_not_invent_pace(tmp_path, make_fit):
    records = [dict(t=0, distance=0), dict(t=31, distance=25)]
    water = make_fit(records, sport=Sport.SWIMMING, sub_sport=SubSport.OPEN_WATER, lengths=LENGTHS)
    assert upload(tmp_path, water)["pool_swim"] is None
    length = LENGTHS[0].copy()
    del length["total_strokes"]
    pool = upload(tmp_path, make_fit(records, sport=Sport.SWIMMING, lengths=[length]))["pool_swim"]
    assert pool["pool_length_m"] is pool["stroke_count"] is pool["pace_s_per_100m"] is None
    assert pool["lengths"][0]["pace_s_per_100m"] is None


@pytest.mark.parametrize("sparse", [False, True])
def test_lengths_in_time_order_fill_missing_distances_between_walls(tmp_path, make_fit, sparse):
    rows = [dict(t=t, hr=125) for t in range(67)]
    if sparse:
        rows[31]["distance"] = 25
    fit = make_fit(
        rows, sport=Sport.SWIMMING, session_fields={"pool_length": 25}, lengths=LENGTHS[::-1]
    )
    detail = upload(tmp_path, fit)
    assert detail["pool_swim"]["lengths"][0]["stroke"] == "breaststroke"
    assert detail["distance_m"] == 50
    assert detail["avg_heart_rate_bpm"] == 125
    assert detail["moving_s"] == 56
