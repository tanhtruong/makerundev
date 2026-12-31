import re
from pathlib import Path

import polars as pl
import pytest
from fit_tool.profile.profile_type import Intensity, LapTrigger, LengthType, Sport, SubSport
from makerundev.cli import app
from makerundev.io import load
from makerundev.model import STREAM_SCHEMA
from typer.testing import CliRunner


@pytest.fixture(autouse=True)
def default_units(monkeypatch):
    monkeypatch.delenv("MAKERUNDEV_UNITS", raising=False)


def test_splits_prints_each_kilometre_with_its_moving_time_and_pace(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(i), "distance": i * 4.0} for i in range(626)]))

    result = CliRunner().invoke(app, ["splits", str(path)])

    assert result.exit_code == 0
    assert result.output.splitlines() == [
        " 1  1.00 km  4:10  4:10 /km",
        " 2  1.00 km  4:10  4:10 /km",
        " 3  0.50 km  2:05  4:10 /km",
    ]


def test_splits_in_miles_prints_each_mile_with_its_pace_per_mile(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(i), "distance": i * 4.0} for i in range(926)]))

    result = CliRunner().invoke(app, ["splits", "--units", "mi", str(path)])

    assert result.exit_code == 0
    assert result.output.splitlines() == [
        " 1  1.00 mi  6:42  6:42 /mi",
        " 2  1.00 mi  6:42  6:42 /mi",
        " 3  0.30 mi  2:00  6:42 /mi",
    ]


def test_a_ride_prints_speed_and_splits_every_5_km_or_5_miles(tmp_path, make_fit):
    path = tmp_path / "ride.fit"
    laps = [
        {"t": 0.0, "elapsed": 625.0, "distance": 5000.0},
        {"t": 625.0, "elapsed": 700.0, "distance": 5400.0},
    ]
    path.write_bytes(
        make_fit(
            [{"t": float(i), "distance": i * 8.0} for i in range(1301)],
            sport=Sport.CYCLING,
            laps=laps,
        )
    )

    summary = CliRunner().invoke(app, ["summary", str(path)])
    kilometres = CliRunner().invoke(app, ["splits", str(path)])
    miles = CliRunner().invoke(app, ["splits", "--units", "mi", str(path)])
    recorded = CliRunner().invoke(app, ["laps", str(path)])
    efforts = CliRunner().invoke(app, ["efforts", str(path)])

    assert summary.output.splitlines() == [
        "ride.fit  2026-03-01 07:00 UTC  Ride  10.40 km  21:40  28.8 km/h  -  -",
    ]
    assert kilometres.output.splitlines() == [
        " 1  5.00 km  10:25  28.8 km/h",
        " 2  5.00 km  10:25  28.8 km/h",
        " 3  0.40 km   0:50  28.8 km/h",
    ]
    assert miles.output.splitlines() == [
        " 1  5.00 mi  16:46  17.9 mph",
        " 2  1.46 mi   4:54  17.9 mph",
    ]
    assert recorded.output.splitlines() == [
        " 1  5.00 km  10:25  28.8 km/h",
        " 2  5.40 km  11:40  27.8 km/h",
    ]
    assert efforts.output.splitlines() == [
        "         400 m   0:50  28.8 km/h",
        "          1 km   2:05  28.8 km/h",
        "        1 mile   3:21  28.8 km/h",
        "          3 km   6:15  28.8 km/h",
        "          5 km  10:25  28.8 km/h",
        "         10 km  20:50  28.8 km/h",
    ]


def test_zones_prints_the_time_and_share_of_heart_rate_time_in_each_zone(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    rows = [
        {"t": float(t), "distance": t * 3.0, "hr": 100 if t < 60 else 150 if t < 180 else 185}
        for t in range(301)
    ]
    path.write_bytes(make_fit(rows))

    result = CliRunner().invoke(app, ["zones", str(path), "--max-hr", "200"])

    assert result.exit_code == 0
    assert result.output.splitlines() == [
        "Zone 1  up to 119 bpm   1:00  20%",
        "Zone 2  120-139 bpm     0:00   0%",
        "Zone 3  140-159 bpm     2:00  40%",
        "Zone 4  160-179 bpm     0:00   0%",
        "Zone 5  180 bpm and up  2:00  40%",
    ]


def test_zones_with_the_reserve_model_start_at_resting_plus_a_share_of_the_reserve(
    tmp_path, make_fit
):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(t), "distance": t * 3.0, "hr": 150} for t in range(61)]))

    result = CliRunner().invoke(
        app,
        ["zones", str(path), "--max-hr", "200", "--resting-hr", "50", "--model", "reserve"],
    )

    assert result.exit_code == 0
    assert result.output.splitlines() == [
        "Zone 1  up to 139 bpm   0:00    0%",
        "Zone 2  140-154 bpm     1:00  100%",
        "Zone 3  155-169 bpm     0:00    0%",
        "Zone 4  170-184 bpm     0:00    0%",
        "Zone 5  185 bpm and up  0:00    0%",
    ]


@pytest.mark.parametrize(
    ("arguments", "reason"),
    [
        ([], "must be given with --model reserve"),
        (["--resting-hr", "200"], "must be below --max-hr"),
    ],
)
def test_zones_with_the_reserve_model_refuse_a_missing_or_too_high_resting_heart_rate(
    tmp_path, make_fit, arguments, reason
):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(t), "hr": 150} for t in range(60)]))

    result = CliRunner().invoke(
        app, ["zones", str(path), "--max-hr", "190", "--model", "reserve", *arguments]
    )

    error = re.sub(r"\x1b\[[0-9;]*m", "", result.stderr)
    assert result.exit_code == 2
    assert "--resting-hr" in error
    assert reason in error


def test_trimp_prints_the_banister_score_as_a_whole_number(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    rows = [{"t": t * 2.0, "distance": t * 6.0, "hr": 120} for t in range(1801)]
    path.write_bytes(make_fit(rows))

    result = CliRunner().invoke(app, ["trimp", str(path), "--max-hr", "190", "--resting-hr", "50"])

    assert result.exit_code == 0
    assert result.output == "50\n"


@pytest.mark.parametrize("reading", [{}, {"hr": 0}], ids=["absent", "zero"])
@pytest.mark.parametrize(
    "arguments",
    [["zones", "--max-hr", "190"], ["trimp", "--max-hr", "190", "--resting-hr", "50"]],
)
def test_heart_rate_commands_fail_without_usable_readings(tmp_path, make_fit, arguments, reading):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(t), "distance": t * 3.0, **reading} for t in range(60)]))

    result = CliRunner().invoke(app, [arguments[0], str(path), *arguments[1:]])

    assert result.exit_code == 1
    assert result.stderr == f"{path}: no heart rate data\n"


def test_zones_rejects_thresholds_that_do_not_ascend(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(t), "hr": 150} for t in range(60)]))

    result = CliRunner().invoke(
        app, ["zones", str(path), "--max-hr", "190", "--thresholds", "60,80,70,90"]
    )

    assert result.exit_code == 2
    assert "ascending" in result.stderr


def test_laps_prints_each_recorded_lap_with_its_distance_time_and_pace(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    laps = [
        {"t": 0.0, "elapsed": 330.0, "distance": 1000.0},
        {"t": 330.0, "elapsed": 270.0, "distance": 800.0},
        {"t": 600.0, "elapsed": 30.0},
    ]
    path.write_bytes(
        make_fit([{"t": float(i), "distance": i * 3.0} for i in range(631)], laps=laps)
    )

    result = CliRunner().invoke(app, ["laps", str(path)])
    miles = CliRunner().invoke(app, ["laps", "--units", "mi", str(path)])

    assert result.exit_code == 0
    assert result.output.splitlines() == [
        " 1  1.00 km  5:30  5:30 /km",
        " 2  0.80 km  4:30  5:38 /km",
        " 3        -  0:30  -",
    ]
    assert miles.output.splitlines() == [
        " 1  0.62 mi  5:30  8:51 /mi",
        " 2  0.50 mi  4:30  9:03 /mi",
        " 3        -  0:30  -",
    ]


def test_laps_and_splits_print_a_single_lap_and_split(tmp_path, make_fit):
    path = tmp_path / "run.fit"
    path.write_bytes(
        make_fit(
            [{"t": float(i), "distance": i * 4.0} for i in range(201)],
            laps=[{"t": 0.0, "elapsed": 200.0, "distance": 800.0}],
        )
    )

    laps = CliRunner().invoke(app, ["laps", str(path)])
    splits = CliRunner().invoke(app, ["splits", str(path)])

    assert laps.output.splitlines() == [" 1  0.80 km  3:20  4:10 /km"]
    assert splits.output.splitlines() == [" 1  0.80 km  3:20  4:10 /km"]


@pytest.mark.parametrize(("first", "second"), [(0, 150), (150, 0)])
def test_long_summary_when_one_half_has_only_zero_heart_rates(tmp_path, make_fit, first, second):
    path = tmp_path / "dropout.fit"
    rows = [dict(t=i, distance=i * 3, hr=first if i < 60 else second) for i in range(121)]
    path.write_bytes(make_fit(rows))

    result = CliRunner().invoke(app, ["summary", "--long", str(path)])

    assert result.exit_code == 0
    assert "150 bpm" in result.output
    assert "aerobic decoupling -" in result.output


def test_summary_prints_each_readable_file_and_long_adds_gap_decoupling_and_estimated_power(
    tmp_path, make_fit
):
    hill = tmp_path / "hill.fit"
    hill.write_bytes(
        make_fit(
            [
                {
                    "t": i * 3.0,
                    "distance": i * 10.0,
                    "altitude": 200 + i * 1.0,
                    "hr": 140 if i < 150 else 147,
                }
                for i in range(301)
            ]
        )
    )
    bare = tmp_path / "bare.fit"
    bare.write_bytes(make_fit([{"t": float(i), "distance": i * 4.0} for i in range(626)]))
    broken = tmp_path / "broken.fit"
    broken.write_bytes(b"not an activity")

    long = CliRunner().invoke(app, ["summary", "--long", str(hill), str(bare)])
    default = CliRunner().invoke(app, ["summary", str(broken), str(hill)])
    miles = CliRunner().invoke(app, ["summary", "--long", "--units", "mi", str(hill)])
    power = CliRunner().invoke(
        app, ["summary", "--long", "--body-mass", "70", str(hill), str(bare)]
    )
    without_long = CliRunner().invoke(app, ["summary", "--body-mass", "70", str(hill)])

    assert long.exit_code == 0
    assert long.output.splitlines() == [
        "hill.fit  2026-03-01 07:00 UTC  Run  3.00 km  15:00  5:00 /km  144 bpm  300 m"
        "  grade-adjusted pace est. 3:01 /km  aerobic decoupling +4.8%  descent 0 m",
        "bare.fit  2026-03-01 07:00 UTC  Run  2.50 km  10:25  4:10 /km  -  -"
        "  grade-adjusted pace est. -  aerobic decoupling -",
    ]
    assert default.exit_code == 1
    assert default.stdout.splitlines() == [
        "hill.fit  2026-03-01 07:00 UTC  Run  3.00 km  15:00  5:00 /km  144 bpm  300 m",
    ]
    assert default.stderr == f"{broken}: unsupported file: expected FIT, GPX or TCX\n"
    assert miles.output.splitlines() == [
        "hill.fit  2026-03-01 07:00 UTC  Run  1.86 mi  15:00  8:03 /mi  144 bpm  300 m"
        "  grade-adjusted pace est. 4:51 /mi  aerobic decoupling +4.8%  descent 0 m",
    ]
    assert power.exit_code == 0
    assert power.output.splitlines() == [
        "hill.fit  2026-03-01 07:00 UTC  Run  3.00 km  15:00  5:00 /km  144 bpm  300 m"
        "  grade-adjusted pace est. 3:01 /km  aerobic decoupling +4.8%  descent 0 m"
        "  estimated power 365 W 5.21 W/kg",
        "bare.fit  2026-03-01 07:00 UTC  Run  2.50 km  10:25  4:10 /km  -  -"
        "  grade-adjusted pace est. -  aerobic decoupling -"
        "  estimated power -",
    ]
    assert without_long.exit_code == 2
    assert without_long.stdout == ""


@pytest.mark.parametrize("args", [[], ["--units", "mi"], ["--long"]])
def test_summary_prints_pool_swim_pace_per_100_metres(tmp_path, make_fit, args):
    path = tmp_path / "pool.fit"
    path.write_bytes(
        make_fit(
            [],
            sport=Sport.SWIMMING,
            sub_sport=SubSport.LAP_SWIMMING,
            session_fields={"pool_length": 25},
            lengths=[
                dict(start=0, end=31, length_type=LengthType.ACTIVE, total_timer_time=22.062),
                dict(start=31, end=41, length_type=LengthType.IDLE, total_timer_time=0),
                dict(start=41, end=66, length_type=LengthType.ACTIVE, total_timer_time=25),
            ],
        )
    )

    result = CliRunner().invoke(app, ["summary", *args, str(path)])

    assert result.exit_code == 0
    assert "  0:47  1:34 /100 m  " in result.output  # 47.062 seconds over 50 metres, excluding rest


def test_summary_shows_unknown_swim_time_without_length_durations(tmp_path, make_fit):
    path = tmp_path / "untimed.fit"
    path.write_bytes(
        make_fit(
            [],
            sport=Sport.SWIMMING,
            sub_sport=SubSport.LAP_SWIMMING,
            session_fields={"pool_length": 25},
            lengths=[dict(start=0, end=35, length_type=LengthType.ACTIVE)],
        )
    )
    result = CliRunner().invoke(app, ["summary", str(path)])
    assert result.exit_code == 0
    assert result.output.split("  ")[4:6] == ["-", "-"]


@pytest.mark.parametrize("units", ["km", "mi"])
def test_pool_swim_paces_keep_each_commands_time_basis(tmp_path, make_fit, units):
    path = tmp_path / "pool.fit"
    lengths = []
    t = 0
    for i in range(40):
        if i and i % 4 == 0:
            lengths.append(dict(start=t, end=t + 40, length_type=LengthType.IDLE))
            t += 40
        lengths.append(
            dict(start=t, end=t + 35, length_type=LengthType.ACTIVE, total_timer_time=35)
        )
        t += 35
    path.write_bytes(
        make_fit(
            [dict(t=second) for second in range(t + 1)],
            sport=Sport.SWIMMING,
            sub_sport=SubSport.LAP_SWIMMING,
            session_fields={"pool_length": 25},
            lengths=lengths,
            laps=[dict(t=0, elapsed=t, distance=1000)],
        )
    )
    for command, expected in [
        ("summary", "23:20  2:20 /100 m"),
        ("laps", "29:20  2:56 /100 m"),
        ("splits", "23:20  2:20 /100 m"),
        ("efforts", "400 m  11:20  2:50 /100 m"),
    ]:
        result = CliRunner().invoke(app, [command, "--units", units, str(path)])
        assert result.exit_code == 0
        assert expected in result.output


def test_summary_does_not_invent_pool_pace_without_pool_length(tmp_path, make_fit):
    path = tmp_path / "pool.fit"
    path.write_bytes(
        make_fit(
            [dict(t=0, distance=0), dict(t=31, distance=25)],
            sport=Sport.SWIMMING,
            sub_sport=SubSport.LAP_SWIMMING,
            lengths=[dict(start=0, end=31, length_type=LengthType.ACTIVE, total_timer_time=22.062)],
        )
    )

    result = CliRunner().invoke(app, ["summary", str(path)])

    assert result.exit_code == 0
    assert result.output.split("  ")[5] == "-"


def test_summary_keeps_open_water_swim_pace_per_kilometre(tmp_path, make_fit):
    path = tmp_path / "open.fit"
    path.write_bytes(
        make_fit(
            [dict(t=t, distance=t) for t in range(101)],
            sport=Sport.SWIMMING,
            sub_sport=SubSport.OPEN_WATER,
        )
    )

    result = CliRunner().invoke(app, ["summary", str(path)])

    assert result.exit_code == 0
    assert result.output.splitlines() == [
        "open.fit  2026-03-01 07:00 UTC  Swim  0.10 km  1:40  16:40 /km  -  -"
    ]


def test_efforts_prints_the_fastest_time_and_its_pace_over_each_distance_the_run_covers(
    tmp_path, make_fit
):
    path = tmp_path / "run.fit"
    path.write_bytes(make_fit([{"t": float(i), "distance": i * 4.0} for i in range(801)]))

    kilometres = CliRunner().invoke(app, ["efforts", str(path)])
    miles = CliRunner().invoke(app, ["efforts", "--units", "mi", str(path)])

    assert kilometres.exit_code == 0
    assert kilometres.output.splitlines() == [
        "         400 m   1:40  4:10 /km",
        "          1 km   4:10  4:10 /km",
        "        1 mile   6:42  4:10 /km",
        "          3 km  12:30  4:10 /km",
    ]
    assert miles.output.splitlines() == [
        "         400 m   1:40  6:42 /mi",
        "          1 km   4:10  6:42 /mi",
        "        1 mile   6:42  6:42 /mi",
        "          3 km  12:30  6:42 /mi",
    ]


@pytest.mark.parametrize(
    ("suffix", "read_back"),
    [
        (".csv", lambda path: pl.read_csv(path, schema=STREAM_SCHEMA)),
        (".parquet", pl.read_parquet),
    ],
)
def test_export_writes_the_record_stream_that_reads_back_unchanged(
    tmp_path, steady_run_fit, suffix, read_back
):
    path = tmp_path / "run.fit"
    path.write_bytes(steady_run_fit)
    output = tmp_path / f"run{suffix}"

    result = CliRunner().invoke(app, ["export", str(path), str(output)])

    assert result.exit_code == 0
    assert read_back(output).equals(load(path).records)


def test_export_rejects_an_output_that_is_not_csv_or_parquet(tmp_path, steady_run_fit):
    path = tmp_path / "run.fit"
    path.write_bytes(steady_run_fit)
    output = tmp_path / "run.json"

    result = CliRunner().invoke(app, ["export", str(path), str(output)])

    assert result.exit_code == 2
    assert ".csv or .parquet" in result.stderr
    assert not output.exists()


def test_anonymize_writes_a_shifted_copy_and_never_overwrites_a_file(tmp_path):
    source = Path(__file__).parent / "fixtures" / "run.gpx"
    output = tmp_path / "shifted.gpx"

    first = CliRunner().invoke(app, ["anonymize", str(source), str(output)])
    written = output.read_bytes()
    onto_itself = CliRunner().invoke(app, ["anonymize", str(output), str(output)])

    assert first.exit_code == 0
    assert first.output.split()[1] == "3"
    assert written != source.read_bytes()
    assert onto_itself.exit_code != 0
    assert output.read_bytes() == written


def test_anonymize_names_the_coordinates_left_in_the_copy(tmp_path):
    source, output = tmp_path / "home.gpx", tmp_path / "shifted.gpx"
    source.write_bytes(
        b"""<gpx><metadata><keywords>start 55.600000,12.500000</keywords></metadata><trk><trkseg>
        <trkpt lat="55.600000" lon="12.500000"><time>2026-03-01T07:00:00Z</time></trkpt>
        <trkpt lat="55.600030" lon="12.500000"><time>2026-03-01T07:00:01Z</time></trkpt>
        </trkseg></trk></gpx>"""
    )

    result = CliRunner().invoke(app, ["anonymize", str(source), str(output)])

    assert result.exit_code == 0
    assert result.output.splitlines()[-1] == (
        "Still in the file: coordinates near the recording, names and notes. "
        "Check them before attaching it."
    )


def test_summary_and_each_lap_print_recorded_figures_at_glossary_precision(tmp_path, make_fit):
    path = tmp_path / "track.fit"
    rows = [
        dict(
            t=i,
            distance=4 * i,
            hr=160 if i < 100 else 125,
            altitude=20 - i * 0.1,
            cadence=90 if i < 100 else 80,
            power=300 if i < 100 else 200,
            temperature=0,
            stance_time=212,
            vertical_oscillation=84,
            step_length=1240,
            vertical_ratio=6.78,
            stance_time_balance=49.32,
            enhanced_respiration_rate=24.36,
        )
        for i in range(201)
    ]
    path.write_bytes(
        make_fit(
            rows,
            laps=[
                dict(
                    t=0,
                    elapsed=100,
                    distance=400,
                    trigger=LapTrigger.DISTANCE,
                    intensity=Intensity.ACTIVE,
                ),
                dict(
                    t=100,
                    elapsed=100,
                    distance=400,
                    trigger=LapTrigger.TIME,
                    intensity=Intensity.RECOVERY,
                ),
            ],
            session_fields={
                "total_training_effect": 2.5,
                "total_anaerobic_training_effect": 0,
                "total_calories": 180,
                "training_load_peak": 67.24,
            },
        )
    )
    summary = CliRunner().invoke(app, ["summary", "--long", str(path)])
    laps = CliRunner().invoke(app, ["laps", str(path)])
    assert summary.exit_code == laps.exit_code == 0
    assert "descent 20 m  cadence 170 steps/min  max cadence 180 steps/min" in summary.output
    assert "power 250 W  max power 300 W" in summary.output
    assert "device aerobic training effect 2.5  anaerobic training effect 0.0" in summary.output
    assert "exercise load 67  calories 180 kcal" in summary.output
    work, recovery = laps.output.splitlines()
    assert "grade-adjusted pace est. 4:47 /km" in work
    miles = CliRunner().invoke(app, ["laps", "--units", "mi", str(path)])
    assert miles.exit_code == 0
    assert miles.output.count("grade-adjusted pace est. 7:42 /mi") == 2
    assert "intensity active  trigger distance  heart rate 160 bpm  climb 0 m  descent 10 m" in work
    assert (
        "intensity recovery  trigger time  heart rate 125 bpm  climb 0 m  descent 10 m" in recovery
    )
    assert "cadence 180 steps/min  max cadence 180 steps/min  power 300 W  max power 300 W" in work
    assert (
        "cadence 160 steps/min  max cadence 160 steps/min  power 200 W  max power 200 W" in recovery
    )
    for line in (summary.output, work, recovery):
        assert "ground contact 212 ms  vertical oscillation 8.4 cm  step length 1.24 m" in line
        assert "vertical ratio 6.8%  left contact balance 49.3%" in line
        assert "respiration 24.4 breaths/min  temperature 0.0 °C" in line


def test_a_ride_prints_pedal_cadence_and_leaves_out_unrecorded_figures(tmp_path, make_fit):
    path = tmp_path / "bike.fit"
    path.write_bytes(
        make_fit(
            [dict(t=i, distance=i * 7, cadence=82) for i in range(101)],
            sport=Sport.CYCLING,
            laps=[dict(t=0, elapsed=100, distance=700)],
        )
    )
    for command in (["summary", "--long"], ["laps"]):
        result = CliRunner().invoke(app, [*command, str(path)])
        assert result.exit_code == 0
        assert "cadence 82 rpm  max cadence 82 rpm" in result.output
        assert "25.2 km/h" in result.output
        assert "power" not in result.output
        assert "trigger" not in result.output
        assert "respiration" not in result.output


def test_device_attribution_survives_when_only_calories_were_recorded(tmp_path, make_fit):
    path = tmp_path / "short.fit"
    path.write_bytes(
        make_fit(
            [dict(t=0, distance=0), dict(t=1, distance=4)], session_fields={"total_calories": 5}
        )
    )
    long = CliRunner().invoke(app, ["summary", "--long", str(path)])
    assert long.exit_code == 0
    assert long.output.rstrip().endswith("device calories 5 kcal")
