import datetime as dt

from fit_tool.profile.profile_type import Intensity, Sport, SubSport
from garmin_fake import FakeGarmin, app_with, save_key, sync
from settings_payload import SETTINGS


def test_studio_keeps_the_file_separate_from_the_garmin_listing_and_only_compares_work(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    fake.listed[0]["distance"] = 2852.1
    recording = make_fit(
        [dict(t=i, distance=i * 3, hr=150) for i in range(791)],
        laps=[
            dict(t=0, elapsed=600, intensity=Intensity.WARMUP, distance=1800),
            dict(t=600, elapsed=60, intensity=Intensity.ACTIVE, distance=200),
            dict(t=660, elapsed=70, intensity=Intensity.RECOVERY, distance=140),
            dict(t=730, elapsed=60, intensity=Intensity.ACTIVE, distance=230),
        ],
    )
    fake.files["1"] = make_zip(("run.fit", recording))
    client, store = app_with(tmp_path, fake)
    save_key(client)
    sync(store, fake)
    path = f"/api/activities/{store.list()[0].id}/studio"
    post = client.get(path).json()["story"]
    assert post["distance_m"] == 2370
    assert post["connect_distance_m"] == 2852.1
    assert post["distance_gap_m"] == 480
    assert post["reps"] == {"duration_s": 60, "distances_m": [200, 230]}
    assert post["split_times_s"] == [1000 / 3, 1000 / 3]
    assert set(post["series"][0]) == {"elapsed_s", "distance_m", "pace_s_per_km", "moving_s"}
    store.garmin.keep_entry("1", {"distance": "invalid"})
    assert client.get(path).json()["story"]["connect_distance_m"] is None
    assert (
        client.get(path, params={"connect_distance_m": 2300}).json()["story"]["distance_gap_m"]
        == 70
    )


def test_unequal_work_laps_cannot_be_compared_as_equal_intervals(tmp_path, make_fit, make_zip):
    client, _ = app_with(tmp_path, FakeGarmin(make_fit, make_zip))
    recording = make_fit(
        [dict(t=i, distance=i * 3) for i in range(151)],
        laps=[
            dict(t=0, elapsed=60, intensity=Intensity.ACTIVE, distance=180),
            dict(t=60, elapsed=90, intensity=Intensity.ACTIVE, distance=270),
        ],
    )
    client.post("/api/activities", files={"files": ("varied.fit", recording)})
    post = client.get("/api/activities/1/studio").json()["story"]
    assert post["reps"] is None
    assert post["distance_m"] == 450
    assert post["split_times_s"] == []
    assert post["connect_distance_m"] is None


def test_studio_recaps_the_local_calendar_and_compares_two_blocks_ending_on_the_run(
    tmp_path, make_fit, make_zip
):
    client, store = app_with(tmp_path, FakeGarmin(make_fit, make_zip))
    client.put("/api/settings", json=SETTINGS)
    for date, seconds, speed, sport in [
        ("2025-12-07", 100, 4, Sport.RUNNING),
        ("2025-12-08", 110, 4, Sport.RUNNING),
        ("2026-01-04", 120, 4, Sport.RUNNING),
        ("2026-01-05", 130, 4, Sport.RUNNING),
        ("2026-01-31", 150, 4, Sport.CYCLING),
        ("2026-02-02", 160, 2, Sport.RUNNING),
        ("2026-03-01", 170, 4, Sport.RUNNING),
    ]:
        store.import_file(
            "recording.fit",
            make_fit(
                [dict(t=i, distance=i * speed) for i in range(seconds + 1)],
                start=dt.datetime.fromisoformat(date + "T10:00:00Z"),
                sport=sport,
            ),
        )
    anchor = store.import_file(
        "race.fit",
        make_fit(
            [dict(t=i, distance=i * 4) for i in range(141)],
            start=dt.datetime(2026, 1, 31, 23, 30, tzinfo=dt.UTC),
        ),
    )
    story = client.get(f"/api/activities/{anchor.activity_id}/studio").json()["story"]
    assert story["month"]["distance_m"] == 880
    assert story["month"]["peak"] == {"activities": 1, "distance_m": 560, "moving_s": 160}
    assert story["month"]["activities"] == 2
    assert len(story["month"]["series"]) == 28
    assert story["month"]["series"][0] == {"activities": 1, "distance_m": 560, "moving_s": 140}
    assert story["year"]["moving_s"] == 720
    assert story["year"]["series"][1]["distance_m"] == 880
    assert story["year"]["peak"] == {"activities": 2, "distance_m": 1000, "moving_s": 300}
    assert story["block"] == {"activities": 2, "distance_m": 1080, "moving_s": 270}
    assert story["previous_block"] == {"activities": 2, "distance_m": 920, "moving_s": 230}


def test_studio_celebrates_the_longest_new_best_against_earlier_eligible_runs_only(
    tmp_path, make_fit, make_zip
):
    client, store = app_with(tmp_path, FakeGarmin(make_fit, make_zip))

    def run(day, speed, sub_sport=SubSport.GENERIC):
        data = make_fit(
            [dict(t=i, distance=i * speed) for i in range(1000 // speed + 1)],
            start=dt.datetime(2026, 1, day, tzinfo=dt.UTC),
            sub_sport=sub_sport,
        )
        return store.import_file("run.fit", data).activity_id

    def story(activity_id):
        return client.get(f"/api/activities/{activity_id}/studio").json()["story"]

    first = run(1, 2)
    assert story(first)["personal_best"] is None
    run(2, 5, SubSport.TREADMILL)
    excluded = run(3, 5)
    store.performance.exclude(excluded, True)
    race = run(4, 4)
    tie = run(5, 4)
    run(6, 5)
    assert story(race)["personal_best"] == {"distance_m": 1000, "elapsed_s": 250, "previous_s": 500}
    assert story(tie)["personal_best"] is None
    assert story(excluded)["personal_best"] is None
    assert story(race)["previous_block"] is None
