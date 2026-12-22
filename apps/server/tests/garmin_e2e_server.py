import datetime as dt
import importlib.util
import threading
from pathlib import Path
from types import ModuleType

import httpx2
from fastapi import FastAPI
from fit_tool.profile.profile_type import Intensity, LapTrigger
from garmin_fake import FakeGarmin, listing
from makerundev_server import create_app

ROOT_CONFTEST = Path(__file__).resolve().parents[3] / "conftest.py"


def fit_fixtures() -> ModuleType:
    spec = importlib.util.spec_from_file_location("fit_fixtures", ROOT_CONFTEST)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def create() -> FastAPI:
    fixtures = fit_fixtures()
    fake = FakeGarmin(fixtures.build_fit, fixtures.build_zip)
    now = dt.datetime.now(dt.UTC)
    fake.health.report((now.date() - dt.timedelta(days=1)).isoformat())
    fake.health.zones = [
        {
            "sport": "RUNNING",
            "maxHeartRateUsed": 198,
            "restingHeartRateUsed": 46,
            "lactateThresholdHeartRateUsed": 174,
            "zone2Floor": 121,
            "zone3Floor": 139,
            "zone4Floor": 158,
            "zone5Floor": 175,
        }
    ]
    fake.run(1, 1)
    intervals = fixtures.build_fit(
        [
            {
                "t": float(i),
                "distance": i * 3,
                "speed": 3.0,
                "cadence": 85,
                "power": 275 if i < 300 else 175,
                "hr": 140,
                **({"temperature": 12} if i == 600 else {}),
            }
            for i in range(5000)
        ],
        laps=[
            dict(
                t=0,
                elapsed=300,
                intensity=Intensity.ACTIVE,
                trigger=LapTrigger.DISTANCE,
            ),
            dict(
                t=300,
                elapsed=90,
                intensity=Intensity.RECOVERY,
                trigger=LapTrigger.TIME,
            ),
        ],
        workout=fixtures.INTERVALS,
        timer=[
            (0, fixtures.EventType.START),
            (400, fixtures.EventType.STOP_ALL),
            (415, fixtures.EventType.START),
        ],
    )
    fake.files["1"] = fixtures.build_zip(("1_ACTIVITY.fit", intervals))
    fake.run(2, 2)
    fake.listed.append(listing(3, 3, manualActivity=True, startTimeGMT="2026-03-04 03:00:00"))
    released = threading.Event()
    fake.after_download = {"2": lambda: released.wait(timeout=60)}
    app = create_app(
        garmin_transport=httpx2.MockTransport(fake), garmin_pause=0.0, clock=lambda: now
    )

    @app.post("/e2e/garmin/release", include_in_schema=False)
    def release() -> None:
        released.set()

    @app.post("/e2e/garmin/hold-health", include_in_schema=False)
    def hold_health() -> None:
        fake.health.after_read = lambda: len(fake.health.calls) == 2 and released.wait(timeout=60)

    return app
