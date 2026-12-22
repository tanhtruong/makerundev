import datetime as dt
import gzip
import json

import httpx2
import pytest
from fastapi.testclient import TestClient
from garmin_fake import FakeGarmin, save_key
from makerundev_server import create_app

TODAY = dt.datetime(2026, 3, 2, 12, tzinfo=dt.UTC)
DAY = "2026-03-02"
YESTERDAY = "2026-03-01"
STATUS = "/api/garmin/health"
SYNC = STATUS + "/sync"


def app(tmp_path, fake):
    return TestClient(
        create_app(
            data_dir=tmp_path,
            garmin_transport=httpx2.MockTransport(fake),
            garmin_pause=0,
            clock=lambda: TODAY,
        )
    )


def run(client):
    assert client.post(SYNC).status_code == 202
    client.app.state.garmin_sync.join(timeout=10)
    progress = client.get(STATUS).json()
    assert not progress["syncing"]
    return progress


def test_health_sync_reads_calendar_dates_and_keeps_each_range_body(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(DAY)
    fake.health.days[YESTERDAY] = {"sleep": {"calendarDate": YESTERDAY, "sleepTimeSeconds": 23456}}
    client = app(tmp_path, fake)
    assert client.post(SYNC).status_code == 409
    save_key(client)
    assert fake.health.calls == []
    progress = run(client)
    assert progress["outcome"] == "partial"
    assert progress["requests"] == len(fake.health.calls) == 10
    assert progress["remaining"] == 50
    assert client.get("/api/health?limit=1").json() == {
        "total": 2,
        "items": [
            {
                "day": DAY,
                "sleep_s": 27600,
                "hrv_ms": 68,
                "resting_heart_rate_bpm": 49,
                "body_battery_high": 86,
                "body_battery_low": 24,
                "average_stress": 0,
                "weight_kg": 68.25,
                "vo2_max_ml_per_kg_min": 52.3,
            }
        ],
    }
    earlier = client.get("/api/health?limit=1&offset=1").json()["items"][0]
    assert earlier["day"] == YESTERDAY
    assert earlier["sleep_s"] == 23456
    assert earlier["average_stress"] is earlier["weight_kg"] is None
    originals = [
        json.loads(gzip.decompress(file.read_bytes()))
        for file in (tmp_path / "garmin" / "health").rglob("*.gz")
    ]
    assert len(originals) == 10
    assert [fake.health.days[DAY]["vo2"]] in originals
    assert not fake.downloads
    assert fake.tokens_issued == 1


def test_throttled_health_resumes_the_pending_source_across_restarts_then_refreshes_sleep(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(YESTERDAY)
    client = app(tmp_path, fake)
    save_key(client)
    fake.throttle_after = 2
    first = run(client)
    assert first["outcome"] == "paused" and first["resume_at"]
    assert first["remaining"] == 58
    assert client.get("/api/health").json()["items"][0]["sleep_s"] == 27600
    fake.throttle_after = None
    client = app(tmp_path, fake)
    for remaining in [48, 38, 28, 18, 8, 0]:
        progress = run(client)
        assert progress["remaining"] == remaining
    assert progress["outcome"] == "up_to_date"
    assert len(set(fake.health.calls)) == len(fake.health.calls) == 60
    assert min(start for _, start, _ in fake.health.calls) == "2025-03-03"
    fake.health.empty_hrv = True
    fake.health.days[YESTERDAY]["sleep"]["sleepTimeSeconds"] = 28500
    assert run(client)["requests"] == 5
    assert {call[1:] for call in fake.health.calls[-5:]} == {("2026-02-24", DAY)}
    days = client.get("/api/health").json()
    assert days["total"] == 1
    assert days["items"][0]["sleep_s"] == 28500
    assert days["items"][0]["hrv_ms"] == 68


@pytest.mark.parametrize("reconnect", [True, False])
def test_removing_the_key_mid_range_keeps_days_and_discards_the_in_flight_response(
    tmp_path, make_fit, make_zip, reconnect
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(DAY)
    client = app(tmp_path, fake)
    save_key(client)

    def disconnect():
        if len(fake.health.calls) == 2:
            client.delete("/api/garmin/key")
            if reconnect:
                save_key(client)

    fake.health.after_read = disconnect
    run(client)
    assert len(fake.health.calls) == 2
    record = client.get("/api/health").json()["items"][0]
    assert record["sleep_s"] is None
    assert record["resting_heart_rate_bpm"] == 49
    if not reconnect:
        assert client.post(SYNC).status_code == 409
    assert len(list((tmp_path / "garmin" / "health").rglob("*.gz"))) == 1


def test_an_interrupted_health_run_can_start_again_at_the_next_unfinished_request(
    tmp_path, make_fit, make_zip
):
    import sqlite3

    fake = FakeGarmin(make_fit, make_zip)
    client = app(tmp_path, fake)
    save_key(client)
    fake.throttle_after = 1
    run(client)
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute(
            "UPDATE garmin_connection "
            "SET health_progress=json_set(health_progress,'$.run_id','lost')"
        )
    client = app(tmp_path, fake)
    assert client.get(STATUS).json()["outcome"] == "interrupted"
    fake.throttle_after = None
    assert run(client)["remaining"] == 49
    assert len(set(fake.health.calls)) == 11


def test_a_partial_backfill_refreshes_revised_sleep_on_the_next_day(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(DAY)
    client = app(tmp_path, fake)
    save_key(client)
    run(client)
    fake.health.days[DAY]["sleep"]["sleepTimeSeconds"] = 29000
    tomorrow = TestClient(
        create_app(
            data_dir=tmp_path,
            garmin_transport=httpx2.MockTransport(fake),
            garmin_pause=0,
            clock=lambda: TODAY + dt.timedelta(days=1),
        )
    )
    assert run(tomorrow)["remaining"] == 45
    assert tomorrow.get("/api/health").json()["items"][0]["sleep_s"] == 29000


def test_a_key_replaced_during_a_request_cancels_the_old_health_worker(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(DAY)
    client = app(tmp_path, fake)
    save_key(client)

    def replace():
        fake.key = "replacement-personal-key"
        save_key(client, fake.key)

    fake.health.after_read = replace
    run(client)
    assert len(fake.health.calls) == 1
    assert client.get("/api/health").json()["total"] == 0


def test_repeated_health_start_reports_progress_but_activity_sync_waits(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    client = app(tmp_path, fake)
    save_key(client)
    codes = []

    def repeat():
        if not codes:
            codes.append(client.post(SYNC).status_code)
            codes.append(client.post("/api/garmin/sync").status_code)

    fake.health.after_read = repeat
    run(client)
    assert codes == [202, 409]
    assert len(fake.health.calls) == 10


def test_invalid_integer_readings_cannot_make_a_health_page_unreadable(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(DAY)
    fake.health.days[DAY]["hrv"]["lastNightAvg"] = 12.5
    fake.health.days[DAY]["summary"]["heartRate"]["restingValue"] = 60.5
    client = app(tmp_path, fake)
    save_key(client)
    run(client)
    record = TestClient(client.app, raise_server_exceptions=False).get("/api/health")
    assert record.status_code == 200
    day = record.json()["items"][0]
    assert day["hrv_ms"] is day["resting_heart_rate_bpm"] is None
    assert day["weight_kg"] == 68.25


def test_key_rotation_during_token_renewal_discards_the_old_token(tmp_path, make_fit, make_zip):
    import sqlite3

    fake = FakeGarmin(make_fit, make_zip)
    replacements = []

    def transport(request):
        response = fake(request)
        if fake.tokens_issued == 2 and not replacements:
            replacements.append(None)
            fake.key = "replacement-personal-key"
            save_key(client, fake.key)
            with sqlite3.connect(tmp_path / "makerundev.db") as db:
                replacements.append(db.execute("SELECT token FROM garmin_connection").fetchone()[0])
        return response

    client = app(tmp_path, transport)
    save_key(client)
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        db.execute("UPDATE garmin_connection SET token=NULL")
    run(client)
    with sqlite3.connect(tmp_path / "makerundev.db") as db:
        assert db.execute("SELECT token FROM garmin_connection").fetchone()[0] == replacements[1]
    assert fake.health.calls == []


def test_a_refresh_paused_overnight_finishes_its_window_then_fetches_today(
    tmp_path, make_fit, make_zip
):
    fake = FakeGarmin(make_fit, make_zip)
    client = app(tmp_path, fake)
    save_key(client)
    for _ in range(6):
        run(client)
    fake.throttle_after = fake.data_requests + 2
    assert run(client)["outcome"] == "paused"
    fake.throttle_after = None
    fake.health.report("2026-03-03")
    tomorrow = TestClient(
        create_app(
            data_dir=tmp_path,
            garmin_transport=httpx2.MockTransport(fake),
            garmin_pause=0,
            clock=lambda: TODAY + dt.timedelta(days=1),
        )
    )
    assert run(tomorrow)["requests"] == 8
    assert [end for _, _, end in fake.health.calls[-8:]] == [DAY] * 3 + ["2026-03-03"] * 5
    assert tomorrow.get("/api/health").json()["total"] == 1


def test_garmin_stress_can_be_zero_while_body_battery_starts_at_five(tmp_path, make_fit, make_zip):
    fake = FakeGarmin(make_fit, make_zip)
    fake.health.report(DAY)
    fake.health.days[DAY]["summary"]["bodyBattery"] = {"minValue": 0, "maxValue": 5}
    client = app(tmp_path, fake)
    save_key(client)
    run(client)
    record = client.get("/api/health").json()["items"][0]
    assert record["body_battery_low"] is None
    assert record["body_battery_high"] == 5
    assert record["average_stress"] == 0
