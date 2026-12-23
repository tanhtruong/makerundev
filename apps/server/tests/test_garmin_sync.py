import datetime as dt
import gzip
import hashlib
import json
import sqlite3

import httpx2
import pytest
from fit_tool.profile.profile_type import Sport
from garmin_fake import FakeGarmin, app_with, listing, run_start, save_key, sync
from makerundev_server import garmin
from makerundev_server.garmin import Token
from makerundev_server.strava import Tokens
from strava_fake import FAR, FakeStrava, summary, upload
from strava_fake import sync as strava_sync


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def kept_entry(tmp_path, garmin_id: str) -> dict | None:
    path = tmp_path / "garmin" / f"{garmin_id}.json.gz"
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else None


def garmin_ids(store) -> dict[int, str | None]:
    return {row.start_time.day: row.garmin_id for row in store.list()}


def test_a_saved_key_syncs_every_activity_as_a_file_newest_first(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    fake.run(2, 2)
    fake.run(3, 3, entry_name="3.x.fit")
    client, store = app_with(tmp_path, fake)

    save_key(client)
    client.post("/api/garmin/sync")
    client.app.state.garmin_sync.join(timeout=10)

    assert fake.downloads == ["3", "2", "1"]
    activities = client.get("/api/activities").json()["items"]
    assert [
        (a["filename"], a["name"], a["external_source"], a["start_time"]) for a in activities
    ] == [
        ("garmin-3.fit", "Run 3", None, "2026-03-03T07:00:00Z"),
        ("2_ACTIVITY.fit", "Run 2", None, "2026-03-02T07:00:00Z"),
        ("1_ACTIVITY.fit", "Run 1", None, "2026-03-01T07:00:00Z"),
    ]
    assert {row.sha256 for row in store.list()} == {sha256(fake.fit(day)) for day in (1, 2, 3)}
    assert garmin_ids(store) == {1: "1", 2: "2", 3: "3"}
    assert kept_entry(tmp_path, "3") == fake.listed[2]
    newest = client.get(f"/api/activities/{activities[0]['id']}").json()
    assert (newest["garmin_url"], newest["strava_url"]) == (
        "https://connect.garmin.com/modern/activity/3",
        None,
    )
    assert client.get("/api/garmin").json()["sync"]["outcome"] == "up_to_date"

    fake.run(4, 4)
    client.post("/api/garmin/sync")
    client.app.state.garmin_sync.join(timeout=10)

    assert fake.downloads == ["3", "2", "1", "4"]
    assert garmin_ids(store)[4] == "4"
    assert kept_entry(tmp_path, "4") == fake.listed[3]
    assert fake.tokens_issued == 1
    assert store.garmin.connection().imported == 1


def test_runs_already_here_are_not_downloaded_and_strava_only_ones_are_replaced(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    fake.run(2, 2)
    fake.run(3, 3)
    client, store = app_with(tmp_path, fake)
    upload(client, "watch.fit", fake.fit(1, heart_rate=150))
    upload(client, "unnamed.fit", fake.fit(3, heart_rate=150))
    store.save_strava_tokens(Tokens("access", "refresh", FAR))
    assert strava_sync(store, FakeStrava([summary(8, 1), summary(7, 2)])) == "up_to_date"
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["2"]
    rows = {row.start_time.day: row for row in store.list()}
    assert sorted(rows) == [1, 2, 3]
    assert (rows[1].filename, rows[1].name) == ("watch.fit", "Run 8")
    assert (rows[2].filename, rows[2].name, rows[2].sha256, rows[2].external_id) == (
        "2_ACTIVITY.fit",
        "Run 7",
        sha256(fake.fit(2)),
        "7",
    )
    assert (rows[3].filename, rows[3].name) == ("unnamed.fit", "Run 3")
    assert [(rows[day].garmin_id, rows[day].external_id) for day in (1, 2, 3)] == [
        ("1", "8"),
        ("2", "7"),
        ("3", None),
    ]
    assert [kept_entry(tmp_path, str(day)) for day in (1, 2, 3)] == fake.listed
    connection = store.garmin.connection()
    assert (connection.imported, connection.matched) == (1, 2)

    upload(client, "later.fit", fake.fit(4, heart_rate=150))
    fake.run(4, 4)
    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["2"]
    assert garmin_ids(store)[4] == "4"


def test_a_garmin_file_strava_matches_keeps_both_ids_and_is_not_imported_twice(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    client, store = app_with(tmp_path, fake)
    save_key(client)
    assert sync(store, fake) == "up_to_date"
    store.save_strava_tokens(Tokens("access", "refresh", FAR))

    assert strava_sync(store, FakeStrava([summary(8, 1)])) == "up_to_date"

    assert [(row.garmin_id, row.external_source, row.external_id) for row in store.list()] == [
        ("1", "strava", "8")
    ]
    detail = client.get(f"/api/activities/{store.list()[0].id}").json()
    assert (detail["garmin_url"], detail["strava_url"]) == (
        "https://connect.garmin.com/modern/activity/1",
        "https://www.strava.com/activities/8",
    )


def test_a_download_already_stored_takes_its_garmin_id(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    fake.listed[0]["distance"] = 9000.0
    client, store = app_with(tmp_path, fake)
    upload(client, "watch.fit", fake.fit(1))
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["1"]
    assert [(row.filename, row.garmin_id) for row in store.list()] == [("watch.fit", "1")]
    assert kept_entry(tmp_path, "1") == fake.listed[0]


def test_the_closest_of_several_matching_files_takes_the_garmin_id(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    client, store = app_with(tmp_path, fake)
    for seconds in (40, 10):
        start = run_start(1) + dt.timedelta(seconds=seconds)
        rows = [{"t": float(i), "distance": i * 3.0, "hr": 150} for i in range(1001)]
        upload(client, f"after-{seconds}.fit", make_fit(rows, start=start))
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == []
    assert {row.filename: row.garmin_id for row in store.list()} == {
        "after-10.fit": "1",
        "after-40.fit": None,
    }


def test_activities_imported_before_ids_were_kept_get_them_from_one_listing_pass(
    tmp_path, make_fit, make_zip, monkeypatch
):
    monkeypatch.setattr(garmin, "PAGE_SIZE", 2)
    fake = FakeGarmin(make_fit, make_zip)
    for day in range(1, 6):
        fake.run(day, day)
    client, store = app_with(tmp_path, fake)
    save_key(client)
    assert sync(store, fake) == "up_to_date"
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute("UPDATE activities SET garmin_id = NULL")
        db.execute("UPDATE garmin_connection SET ids_done = 0, ids_before = NULL")
    for path in (tmp_path / "garmin").iterdir():
        path.unlink()
    fake.throttle_after = fake.data_requests + 5

    assert sync(store, fake) == "paused"

    assert garmin_ids(store) == {1: None, 2: "2", 3: "3", 4: "4", 5: "5"}
    fake.throttle_after = None
    searches = fake.searches
    assert sync(store, fake) == "up_to_date"

    assert fake.searches == searches + 5

    assert fake.downloads == ["5", "4", "3", "2", "1"]
    assert garmin_ids(store) == {day: str(day) for day in range(1, 6)}
    assert [kept_entry(tmp_path, str(day)) for day in range(1, 6)] == fake.listed
    searches = fake.searches
    assert sync(store, fake) == "up_to_date"
    assert fake.searches == searches + 2


def test_the_garmin_name_wins_over_the_name_in_the_downloaded_file(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    gpx = (
        '<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">'
        "<trk><name>Track name</name><trkseg>"
        '<trkpt lat="55.67" lon="12.56"><time>2026-03-01T07:00:00Z</time></trkpt>'
        '<trkpt lat="55.68" lon="12.56"><time>2026-03-01T07:05:00Z</time></trkpt>'
        "</trkseg></trk></gpx>"
    )
    fake.files["1"] = make_zip(("1_ACTIVITY.gpx", gpx.encode()))
    client, store = app_with(tmp_path, fake)
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert [(row.source_format, row.name) for row in store.list()] == [("gpx", "Run 1")]


def test_a_throttled_sync_stops_and_the_next_one_resumes_where_it_stopped(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    for day in range(1, 5):
        fake.run(day, day)
    client, store = app_with(tmp_path, fake)
    save_key(client)
    fake.throttle_after = 3

    before = dt.datetime.now(dt.UTC)
    assert sync(store, fake) == "paused"
    resume_at = dt.datetime.fromisoformat(client.get("/api/garmin").json()["sync"]["resume_at"])
    assert (
        before + dt.timedelta(seconds=120)
        <= resume_at
        <= dt.datetime.now(dt.UTC) + dt.timedelta(seconds=120)
    )

    assert fake.downloads == ["4", "3"]
    assert store.garmin.connection().backfill_done is False
    fake.throttle_after = None
    token = store.garmin.connection().token
    store.garmin.save_token(Token(token, dt.datetime.now(dt.UTC) + dt.timedelta(minutes=10)))

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["4", "3", "2", "1"]
    assert len(store.list()) == 4
    connection = store.garmin.connection()
    assert (connection.imported, connection.matched) == (2, 1)
    assert fake.tokens_issued == 2


def test_activities_deleted_on_garmin_during_a_sync_do_not_hide_older_ones(
    tmp_path, make_fit, make_zip, monkeypatch
):
    monkeypatch.setattr(garmin, "PAGE_SIZE", 3)
    fake = FakeGarmin(make_fit, make_zip)
    for day in range(1, 8):
        fake.run(day, day)
    fake.after_download = {"5": lambda: fake.delete("7")}
    client, store = app_with(tmp_path, fake)
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["7", "6", "5", "4", "3", "2", "1"]
    assert len(store.list()) == 7


def test_a_crowded_day_does_not_end_the_backfill_early(tmp_path, make_fit, make_zip, monkeypatch):
    monkeypatch.setattr(garmin, "PAGE_SIZE", 3)
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    for activity_id, minute in ((2, 0), (3, 10), (4, 20), (5, 30)):
        fake.run(activity_id, 5, minute=minute)
    client, store = app_with(tmp_path, fake)
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["5", "4", "3", "2", "1"]
    assert len(store.list()) == 5


def test_runs_starting_in_the_same_second_are_both_imported(
    tmp_path, make_fit, make_zip, monkeypatch
):
    monkeypatch.setattr(garmin, "PAGE_SIZE", 3)
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(5, 4)
    fake.run(4, 3)
    fake.run(3, 2)
    fake.run(2, 2, step=5.0)
    fake.run(1, 1)
    client, store = app_with(tmp_path, fake)
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["5", "4", "3", "2", "1"]
    assert sorted(row.distance_m for row in store.list()) == [3000.0] * 4 + [5000.0]


def test_two_garmin_activities_with_the_same_start_and_distance_are_both_imported(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    fake.run(2, 1)
    fake.files["2"] = make_zip(("2_ACTIVITY.fit", fake.fit(1, heart_rate=150)))
    client, store = app_with(tmp_path, fake)
    save_key(client)

    assert sync(store, fake) == "up_to_date"

    assert sorted(fake.downloads) == ["1", "2"]
    assert sorted(row.garmin_id for row in store.list()) == ["1", "2"]


def test_activities_that_cannot_be_imported_are_listed_and_not_downloaded_again(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    fake.listed.append({k: v for k, v in listing(2, 2).items() if k != "startTimeGMT"})
    fake.listed.append(listing(3, 3, manualActivity=True))
    fake.run(4, 4)
    fake.files["4"] = make_zip(("notes.txt", b"no activity"))
    fake.run(5, 5)
    fake.files["5"] = fake.fit(5)
    fake.listed.append(listing(6, 6) | {"activityId": "../6"})
    client, store = app_with(tmp_path, fake)
    save_key(client)

    assert sync(store, fake) == "up_to_date"
    assert sync(store, fake) == "up_to_date"

    assert fake.downloads == ["5", "4", "1"]
    assert [(item["id"], item["reason"]) for item in store.garmin.connection().skipped] == [
        ("3", "a manual entry, with no file"),
        ("4", "ZIP holds no FIT, GPX or TCX file"),
        ("5", "Garmin did not send a ZIP"),
    ]
    assert [a["filename"] for a in client.get("/api/activities").json()["items"]] == [
        "1_ACTIVITY.fit"
    ]


@pytest.mark.parametrize(("status", "outcome"), [(401, "rejected"), (503, "unreachable")])
def test_a_sync_garmin_turns_away_or_cannot_serve_stops_with_why(
    tmp_path, make_fit, make_zip, status, outcome
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(1, 1)
    client, store = app_with(tmp_path, fake)
    save_key(client)

    def answering(request: httpx2.Request) -> httpx2.Response:
        if request.url.path.endswith("/search/activities"):
            return httpx2.Response(status)
        return fake(request)

    assert sync(store, answering) == outcome

    assert fake.downloads == []
    assert client.get("/api/garmin").json()["sync"]["outcome"] == outcome


def test_retry_after_is_read_as_seconds_or_as_a_date():
    now = dt.datetime(2026, 11, 21, 12, 0, tzinfo=dt.UTC)

    assert garmin.retry_at("120", now) == dt.datetime(2026, 11, 21, 12, 2, tzinfo=dt.UTC)
    assert garmin.retry_at("61", now) == dt.datetime(2026, 11, 21, 12, 1, 1, tzinfo=dt.UTC)
    assert garmin.retry_at("Sat, 21 Nov 2026 12:05:00 GMT", now) == dt.datetime(
        2026, 11, 21, 12, 5, tzinfo=dt.UTC
    )
    assert garmin.retry_at("9" * 30, now) is None
    assert garmin.retry_at("soon", now) is None
    assert garmin.retry_at(None, now) is None


def test_a_multisport_download_imports_each_distinct_leg_under_one_garmin_id(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(7, 1, isParent=True, activityName="Brick")
    ride = make_fit(
        [dict(t=0, distance=0), dict(t=600, distance=3000)], sport=Sport.CYCLING, start=run_start(1)
    )
    run = fake.fit(1, minute=11)
    archive = make_zip(
        ("notes.txt", b"ignored"), ("ride.fit", ride), ("subdir/72.fit", run), ("copy.fit", run)
    )
    fake.files["7"] = archive
    client, store = app_with(tmp_path, fake)
    save_key(client)
    upload(client, "first.fit", ride)
    assert sync(store, fake) == "up_to_date"
    assert fake.downloads == ["7"]
    assert store.garmin.connection().skipped == []
    assert store.garmin.connection().imported == 1
    assert [(row.sport, row.filename, row.garmin_id) for row in store.list()] == [
        ("running", "garmin-7.fit", "7"),
        ("cycling", "first.fit", "7"),
    ]
    for row in store.list():
        detail = client.get(f"/api/activities/{row.id}").json()
        assert detail["garmin_url"] == "https://connect.garmin.com/modern/activity/7"
    studio = client.get(f"/api/activities/{store.list()[0].id}/studio")
    assert studio.json()["story"]["connect_distance_m"] is None
    assert kept_entry(tmp_path, "7") == fake.listed[0]
    assert {file.read_bytes() for file in (tmp_path / "originals").iterdir()} == {ride, run}
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute("UPDATE garmin_connection SET backfill_done=0, backfill_before=NULL")
    assert sync(store, fake) == "up_to_date"
    assert fake.downloads == ["7"]
    assert len(store.list()) == 2
    assert (
        client.post("/api/activities", files=[("files", ("brick.zip", archive))])
        .json()["results"][0]["error"]
        .startswith("ZIP holds more than one")
    )


@pytest.mark.parametrize(
    ("leg", "reason"),
    [
        (("run.gpx", b"<gpx><broken>"), "unreadable XML"),
        (("run.FIT", b"truncated"), "unreadable activity"),
    ],
)
def test_a_broken_second_leg_leaves_no_first_leg_or_link(tmp_path, make_fit, make_zip, leg, reason):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(8, 2)
    fake.files["8"] = make_zip(("ride.fit", fake.fit(2)), leg)
    client, store = app_with(tmp_path, fake)
    save_key(client)
    assert sync(store, fake) == "up_to_date"
    assert store.list() == []
    assert reason in store.garmin.connection().skipped[0]["reason"]
    assert list((tmp_path / "originals").iterdir()) == []
    assert list((tmp_path / "streams").iterdir()) == []
    assert kept_entry(tmp_path, "8") is None


def test_an_old_multisport_skip_retries_without_restarting_history(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(9, 3)
    client, store = app_with(tmp_path, fake)
    save_key(client)
    assert sync(store, fake) == "up_to_date"
    store.garmin_state.skip(
        "7",
        "Brick",
        run_start(1),
        "ZIP holds more than one activity file; extract it and import the files",
        "newer",
    )
    fake.run(7, 1, isParent=True, activityName="Brick")
    fake.files["7"] = make_zip(("leg1.fit", fake.fit(1)), ("leg2.fit", fake.fit(1, minute=25)))
    fake.throttle_after = fake.data_requests + 1
    assert sync(store, fake) == "paused"
    assert store.garmin.connection().skipped[0]["id"] == "7"
    fake.throttle_after = None
    assert sync(store, fake) == "up_to_date"
    assert store.garmin.connection().skipped == []
    assert sync(store, fake) == "up_to_date"
    assert fake.downloads == ["9", "7"]
    assert [row.garmin_id for row in store.list()] == ["9", "7", "7"]
    assert store.garmin.connection().newest_synced == run_start(3)


@pytest.mark.parametrize("resume", [True, False])
def test_a_multisport_retry_runs_once_before_new_skips_push_it_out(
    tmp_path, make_fit, make_zip, resume
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.run(7, 1, isParent=True)
    fake.files["7"] = make_zip(("first.fit", fake.fit(1)), ("second.fit", fake.fit(1, minute=25)))
    client, store = app_with(tmp_path, fake)
    save_key(client)
    store.garmin_state.skip(
        "7",
        "Brick",
        run_start(1),
        "ZIP holds more than one activity file; extract it and import the files",
        "backfill",
    )
    if not resume:
        with sqlite3.connect(tmp_path / "makerundev.db") as db:
            db.execute("UPDATE garmin_connection SET backfill_done=1")
        fake.listed.extend(listing(100 + i, 2, minute=i, manualActivity=True) for i in range(50))
    assert sync(store, fake) == "up_to_date"
    assert fake.downloads == ["7"]
    row = store.garmin.connection()
    assert (row.imported, row.matched) == (1, 0)
