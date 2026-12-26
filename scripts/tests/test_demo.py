import datetime as dt
from dataclasses import replace
from pathlib import Path

import pytest
from demo import fill
from demo_runs import Route, Run, Segment
from fastapi.testclient import TestClient
from makerundev import load, metrics
from makerundev_server import create_app

RUN = Run(
    slug="hand-checked",
    name="Hand-checked run",
    sport="running",
    start=dt.datetime(2026, 3, 1, 7, 0, tzinfo=dt.UTC),
    route=Route(55.67, 12.56, legs=((0.0, 5000.0),)),
    altitude_cm=1000,
    segments=(
        Segment(600, 300, heart_rate=(150, 150), rise_cm=1000),
        Segment(20, 0, heart_rate=(150, 150)),
        Segment(600, 250, heart_rate=(160, 160), rise_cm=-1000),
    ),
)

RIDE = Run(
    slug="hand-checked-ride",
    name="Hand-checked ride",
    sport="cycling",
    start=dt.datetime(2026, 3, 2, 7, 0, tzinfo=dt.UTC),
    route=Route(55.67, 12.56, legs=((0.0, 11000.0),)),
    altitude_cm=1000,
    segments=(Segment(1300, 800, heart_rate=(140, 140)),),
)
RIDE_SPLITS = [*(5000.0, 8.0), *(5000.0, 8.0), *(400.0, 8.0)]
RIDE_EFFORTS = [
    *(400.0, 50.0, 125.0, 8.0),
    *(1000.0, 125.0, 125.0, 8.0),
    *(1609.344, 201.168, 125.0, 8.0),
    *(3000.0, 375.0, 125.0, 8.0),
    *(5000.0, 625.0, 125.0, 8.0),
    *(10000.0, 1250.0, 125.0, 8.0),
]

HAND_COMPUTED = {
    "distance_m": 3300.0,
    "elapsed_s": 1220.0,
    "moving_s": 1200.0,
    "pace_s_per_km": 1200 / 3.3,
    "avg_heart_rate_bpm": 155.0,
    "max_heart_rate_bpm": 160.0,
    "elevation_gain_m": 10.0,
}
HAND_SPLITS = [
    *(1000.0, 1000 / 3, 1000 / 3),
    *(1000.0, 800 / 3 + 20 + 80, 800 / 3 + 80),
    *(1000.0, 400.0, 400.0),
    *(300.0, 120.0, 120.0),
]


WHOLE_RUN_LAP = [3300.0, 1220.0]


def figures(source: dict[str, object]) -> dict[str, object]:
    return {key: source[key] for key in HAND_COMPUTED}


def splits(source: list[dict[str, float]]) -> list[float]:
    return [split[key] for split in source for key in ("distance_m", "elapsed_s", "moving_s")]


def ride_splits(source: list[dict[str, float]]) -> list[float]:
    return [split[key] for split in source for key in ("distance_m", "speed_mps")]


def laps(source: list[dict[str, float]]) -> list[float]:
    return [lap[key] for lap in source for key in ("distance_m", "elapsed_s")]


def efforts(source: list[dict[str, float]]) -> list[float]:
    return [
        effort[key]
        for effort in source
        for key in ("distance_m", "elapsed_s", "pace_s_per_km", "speed_mps")
    ]


def test_a_demo_run_shows_the_figures_it_was_built_with(tmp_path: Path) -> None:
    entry, tcx, ride = fill(tmp_path, [replace(RUN, formats=("fit", "tcx")), RIDE])
    client = TestClient(create_app(data_dir=tmp_path))
    detail = client.get(f"/api/activities/{entry['activity_id']}")
    tcx_detail = client.get(f"/api/activities/{tcx['activity_id']}").json()
    ride_detail = client.get(f"/api/activities/{ride['activity_id']}").json()

    expected = pytest.approx(HAND_COMPUTED, abs=0.05)
    assert figures(entry["expected"]) == expected
    assert figures(detail.json()) == expected
    assert splits(entry["expected"]["splits"]) == pytest.approx(HAND_SPLITS, abs=0.05)
    assert splits(detail.json()["splits"]) == pytest.approx(HAND_SPLITS, abs=0.05)
    assert (ride["expected"]["speed_mps"], ride_detail["speed_mps"]) == pytest.approx((8.0, 8.0))
    assert ride_splits(ride["expected"]["splits"]) == pytest.approx(RIDE_SPLITS)
    assert ride_splits(ride_detail["splits"]) == pytest.approx(RIDE_SPLITS, abs=0.05)
    assert efforts(ride["expected"]["best_efforts"]) == pytest.approx(RIDE_EFFORTS)
    assert efforts(ride_detail["best_efforts"]) == pytest.approx(RIDE_EFFORTS, abs=0.05)
    assert laps(tcx["expected"]["laps"]) == pytest.approx(WHOLE_RUN_LAP)
    assert laps(tcx_detail["laps"]) == pytest.approx(WHOLE_RUN_LAP, abs=0.05)


def test_public_workout_reproduces_the_guides_split_effort_and_training_load() -> None:
    run = load(Path(__file__).parents[2] / "apps/landing/assets/intervals-6x800.tcx.gz")
    best_split = min(split.moving_s for split in metrics.splits(run) if split.distance_m == 1000)
    assert round(best_split) == 253
    assert round(metrics.best_efforts(run)[1000]) == 236
    load_score = metrics.trimp(run, resting_hr=48, max_hr=190)
    assert load_score is not None and round(load_score) == 106
