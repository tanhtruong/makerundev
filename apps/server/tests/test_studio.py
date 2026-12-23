from fit_tool.profile.profile_type import Intensity
from garmin_fake import FakeGarmin, app_with, save_key, sync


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
