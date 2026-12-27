import datetime as dt
import gzip
import random
import struct
import zipfile
from pathlib import Path

import makerundev.io
import polars as pl
import pytest
from fit_tool.profile.profile_type import Sport as FitSport
from fit_tool.profile.profile_type import (
    SubSport,
)
from fit_tool.profile.profile_type import (
    WorkoutStepDuration as End,
)
from fit_tool.profile.profile_type import (
    WorkoutStepTarget as Target,
)
from fitdecode import profile
from fitdecode.utils import compute_crc
from makerundev import ActivityFileError, Lap, Sport, load
from makerundev.io import unzip
from makerundev.model import DeviceFigures, LapIntensity, LapTrigger

FIXTURES = Path(__file__).parent / "fixtures"
START = dt.datetime(2026, 3, 1, 7, 0, tzinfo=dt.UTC)
FIT_EPOCH = dt.datetime(1989, 12, 31, tzinfo=dt.UTC)
ONE_ROW = [{"t": 0.0, "distance": 0.0}]
REGIONS = {
    "asia",
    "apac",
    "japan",
    "jpn",
    "china",
    "chn",
    "taiwan",
    "twn",
    "korea",
    "kor",
    "sea",
    "russia",
    "thai",
    "emea",
    "ww",
    "hebrew",
}


def test_fit_file_is_normalised_to_canonical_units(make_fit, tmp_path):
    rows = [
        {
            "t": 0.0,
            "lat": 55.67,
            "lon": 12.56,
            "distance": 0.0,
            "speed": 3.0,
            "altitude": 10.5,
            "hr": 140,
            "cadence": 85,
            "power": 250,
        },
        {
            "t": 1.0,
            "lat": 55.67003,
            "lon": 12.56,
            "distance": 3.0,
            "speed": 3.0,
            "altitude": 10.5,
            "hr": 141,
            "cadence": 86,
            "power": 251,
        },
    ]
    data = make_fit(rows, sport=FitSport.RUNNING, sub_sport=SubSport.TRAIL)

    activity = load(data)

    assert activity.source_format == "fit"
    assert activity.sport is Sport.TRAIL_RUNNING
    assert activity.start_time == START
    assert activity.device == "Garmin FR965"
    first = activity.records.row(0, named=True)
    assert first["timestamp"] == START
    assert first["latitude"] == pytest.approx(55.67, abs=1e-6)
    assert first["longitude"] == pytest.approx(12.56, abs=1e-6)
    assert first["heart_rate"] == 140
    assert first["cadence"] == 170
    assert first["power"] == 250
    assert first["speed"] == pytest.approx(3.0)
    assert activity.records["distance"].to_list() == [0.0, 3.0]

    gz = tmp_path / "run.fit.gz"
    gz.write_bytes(gzip.compress(data))
    assert load(gz).records.equals(activity.records)


@pytest.mark.parametrize(
    ("manufacturer", "product", "product_name", "device"),
    [
        (1, 4315, None, "Garmin FR965"),
        (1, 4374, None, "Garmin Fenix 7S Pro Solar"),
        (1, 3843, None, "Garmin Edge 1040"),
        (1, 3145, None, "Garmin FR245"),
        (1, 4584, None, "Garmin Instinct E 45mm"),
        (123, None, "Grit X2 Pro", "Polar Grit X2 Pro"),
    ],
)
def test_fit_device_is_named_in_its_usual_case(
    make_fit, manufacturer, product, product_name, device
):
    data = make_fit(ONE_ROW, manufacturer=manufacturer, product=product, product_name=product_name)

    assert load(data).device == device


@pytest.mark.parametrize(
    ("manufacturer", "product", "product_name", "device"),
    [
        (1, 65000, None, "Garmin 65000"),
        (1, 65000, "Forerunner", "Garmin Forerunner"),
        (294, None, "PACE 3", "COROS PACE 3"),
        (87, 3, None, "nielsen_kellerman 3"),
        (5000, 7, None, "5000 7"),
    ],
)
def test_fit_device_the_profile_does_not_name_shows_as_the_file_says(
    make_fit, manufacturer, product, product_name, device
):
    data = make_fit(ONE_ROW, manufacturer=manufacturer, product=product, product_name=product_name)

    assert load(data).device == device


def test_every_garmin_model_in_the_fit_profile_is_named_in_words_without_its_region(make_fit):
    models = profile.FIELD_TYPES["garmin_product"].enum

    names = {model: load(make_fit(ONE_ROW, product=model)).device for model in models}

    assert len(names) > 400
    for model, name in names.items():
        assert name is not None and name.startswith("Garmin "), model
        words = name.split(" ")
        assert "_" not in name, (model, name)
        assert not REGIONS & {word.lower() for word in words}, (model, name)
        assert not [word for word in words if word[0].islower()], (model, name)


def test_fit_running_dynamics_are_read_in_canonical_units(make_fit):
    rows = [
        {
            "t": 0.0,
            "distance": 0.0,
            "stance_time": 250.0,
            "vertical_oscillation": 85.0,
            "step_length": 1100.0,
            "vertical_ratio": 7.95,
            "stance_time_balance": 49.25,
            "respiration_rate": 29,
            "enhanced_respiration_rate": 28.75,
        },
        {
            "t": 1.0,
            "distance": 3.0,
            "stance_time": 0.0,
            "vertical_oscillation": 0.0,
            "step_length": 0.0,
            "respiration_rate": 25,
        },
        {"t": 2.0, "distance": 6.0},
    ]

    records = load(make_fit(rows, sport=FitSport.HIKING)).records

    assert records["vertical_ratio"].to_list() == [7.95, None, None]
    assert records["ground_contact_balance"].to_list() == [49.25, None, None]
    assert records["respiration_rate"].to_list() == [28.75, 25.0, None]
    assert records["ground_contact_time"].to_list() == [250.0, 0.0, None]
    assert records["vertical_oscillation"].to_list() == [85.0, 0.0, None]
    assert records["step_length"].to_list() == pytest.approx([1.1, 0.0, None])


@pytest.mark.parametrize("filename", ["run.gpx", "run.tcx", None])
def test_recordings_without_dynamics_leave_the_columns_empty(filename, make_fit):
    records = load(FIXTURES / filename if filename else make_fit(ONE_ROW)).records
    for name in ("vertical_ratio", "ground_contact_balance", "respiration_rate"):
        assert records[name].null_count() == records.height


def test_workout_preserves_order_repeat_boundaries_and_absolute_targets(interval_run):
    workout = load(interval_run).workout
    assert workout.name == "Track intervals"
    warmup, repeat, cooldown = workout.steps
    assert (warmup.intensity, warmup.duration_s) == ("warmup", 900)
    assert (warmup.target.unit, warmup.target.low, warmup.target.high) == ("bpm", 130, 145)
    assert repeat.repeat_count == 6
    work, recovery = repeat.steps
    assert (work.intensity, work.distance_m) == ("active", 800)
    assert (work.target.unit, work.target.low, work.target.high) == ("m/s", 4, 5)
    assert (recovery.intensity, recovery.duration_s, recovery.target) == ("recovery", 90, None)
    assert (cooldown.intensity, cooldown.open_end) == ("cooldown", True)


def test_unsupported_workout_conditions_keep_their_place_without_inventing_targets(make_fit):
    plan = [
        dict(
            duration_type=End.CALORIES,
            duration_calories=200,
            target_type=Target.HEART_RATE,
            target_hr_zone=0,
            custom_target_heart_rate_low=60,
            custom_target_heart_rate_high=100,
        ),
        dict(
            duration_type=End.OPEN,
            target_type=Target.POWER,
            target_power_zone=0,
            custom_target_power_low=1200,
            custom_target_power_high=1250,
        ),
        dict(
            duration_type=End.TIME,
            duration_time=30,
            target_type=Target.CADENCE,
            target_cadence_zone=3,
            custom_target_cadence_low=155,
            custom_target_cadence_high=165,
        ),
        dict(
            duration_type=End.REPEAT_UNTIL_STEPS_CMPLT,
            duration_step=8,
            target_type=Target.OPEN,
            target_repeat_steps=2,
        ),
    ]
    first, second, third, fourth = load(make_fit(ONE_ROW, workout=plan)).workout.steps
    assert (first.duration_s, first.distance_m, first.open_end, first.target) == (
        None,
        None,
        False,
        None,
    )
    assert (second.target.low, second.target.high, second.target.unit) == (200, 250, "W")
    assert (third.duration_s, third.target) == (30, None)
    assert (fourth.steps, fourth.repeat_count) == ((), None)


@pytest.mark.parametrize(
    ("sport", "unit"),
    [
        (FitSport.RUNNING, "steps/min"),
        (FitSport.HIKING, "steps/min"),
        (FitSport.CYCLING, "rpm"),
        (FitSport.SWIMMING, None),
    ],
)
def test_workout_cadence_uses_the_sports_unit_only_when_supported(make_fit, sport, unit):
    plan = [
        dict(
            duration_type=End.OPEN,
            target_type=Target.CADENCE,
            target_cadence_zone=0,
            custom_target_cadence_low=80,
            custom_target_cadence_high=90,
        )
    ]
    target = load(make_fit(ONE_ROW, sport=sport, workout=plan)).workout.steps[0].target
    assert (target.unit if target else None) == unit


def test_fit_laps_are_sorted_and_those_without_a_start_are_dropped(make_fit):
    rows = [{"t": float(i), "distance": i * 3.0} for i in range(3)]
    laps = [
        {"t": 1.0, "elapsed": 0.5},
        {"t": 0.0, "elapsed": 1.0, "distance": 3.0},
        {"elapsed": 1.0, "distance": 6.0},
    ]

    activity = load(make_fit(rows, laps=laps))

    assert activity.laps == (
        Lap(start_time=START, elapsed_s=1.0, distance_m=3.0),
        Lap(start_time=START + dt.timedelta(seconds=1), elapsed_s=0.5, distance_m=None),
    )


def test_gpx_track_gets_distance_and_speed_from_positions():
    activity = load(FIXTURES / "run.gpx")

    assert activity.source_format == "gpx"
    assert activity.pauses == ()
    assert activity.sensors == ()
    assert activity.name == "Morning Run"
    assert activity.laps == ()
    assert activity.sport is Sport.RUNNING
    assert activity.start_time == START
    assert activity.records["heart_rate"].to_list() == [130, 135, 140]
    assert activity.records["cadence"].to_list() == [168, 170, 172]
    assert activity.records["distance"].to_list() == pytest.approx([0.0, 111.19, 222.39], abs=0.05)
    assert activity.records["speed"][1] == pytest.approx(111.19 / 30, abs=0.01)


@pytest.mark.parametrize(
    ("header", "first_track", "name"),
    [
        ("<metadata><name>Exported</name></metadata>", "<name>Harbour loop</name>", "Harbour loop"),
        ("<metadata><name>Exported</name></metadata>", "<name> </name>", "Exported"),
        ("", "", None),
    ],
)
def test_gpx_name_falls_back_from_the_first_track_to_the_metadata(header, first_track, name):
    point = '<trkpt lat="55.67" lon="12.56"><time>2026-03-01T07:00:00Z</time></trkpt>'
    gpx = (
        f'<gpx xmlns="http://www.topografix.com/GPX/1/1">{header}'
        f"<trk>{first_track}<trkseg>{point}</trkseg></trk>"
        f"<trk><name>Second track</name><trkseg>{point}</trkseg></trk></gpx>"
    )

    assert load(gpx.encode()).name == name


def test_tcx_trackpoints_are_read_with_extensions():
    activity = load(FIXTURES / "run.tcx")

    assert activity.source_format == "tcx"
    assert activity.sensors == ()
    assert activity.sport is Sport.RUNNING
    assert activity.start_time == START
    assert activity.records["distance"].to_list() == [0.0, 95.0, 190.0]
    assert activity.records["heart_rate"].to_list() == [128, 133, 138]
    assert activity.records["cadence"].to_list() == [166, 168, 170]
    assert activity.records["speed"].to_list() == [3.1, 3.2, 3.3]
    assert activity.records["altitude"].to_list() == [12.0, 12.4, 12.8]
    assert activity.laps == (Lap(start_time=START, elapsed_s=60.0, distance_m=190.0),)


def test_tcx_laps_are_read_in_utc_and_those_without_a_start_are_dropped():
    point = "<Track><Trackpoint><Time>2026-03-01T07:00:00Z</Time></Trackpoint></Track>"
    tcx = f"""<?xml version="1.0"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities><Activity Sport="Running">
    <Lap StartTime="2026-03-01T08:05:00+01:00"><DistanceMeters>1000.0</DistanceMeters>
    <Intensity>Resting</Intensity><TriggerMethod>HeartRate</TriggerMethod>{point}</Lap>
    <Lap><TotalTimeSeconds>60.0</TotalTimeSeconds>{point}</Lap>
  </Activity></Activities>
</TrainingCenterDatabase>"""

    activity = load(tcx.encode())

    assert activity.laps == (
        Lap(
            start_time=START + dt.timedelta(minutes=5),
            distance_m=1000.0,
            trigger=LapTrigger.HEART_RATE,
            intensity=LapIntensity.REST,
        ),
    )
    assert activity.laps[0].start_time.utcoffset() == dt.timedelta(0)


def test_unreadable_input_raises_activity_file_error(steady_run_fit):
    with pytest.raises(ActivityFileError):
        load(b"definitely not an activity file")
    with pytest.raises(ActivityFileError):
        load(steady_run_fit[: len(steady_run_fit) // 2])
    with pytest.raises(ActivityFileError):
        load(b"<?xml version='1.0'?><gpx><trk><trkseg></trkseg></trk></gpx>")


@pytest.mark.filterwarnings("ignore:invalid field size")
def test_a_damaged_fit_file_is_read_or_refused_but_never_breaks_the_reader(make_fit):
    rows = [{"t": float(i), "distance": i * 3.0, "hr": 140, "cadence": 85} for i in range(30)]
    original = make_fit(rows, laps=[{"t": 0.0, "elapsed": 29.0, "distance": 87.0}])
    rng = random.Random(1)
    causes = set()
    for _ in range(400):
        damaged = bytearray(original)
        for _ in range(rng.choice((1, 2, 4))):
            damaged[rng.randrange(original[0], len(original) - 2)] = rng.randrange(256)
        damaged[-2:] = compute_crc(bytes(damaged[:-2])).to_bytes(2, "little")
        try:
            load(bytes(damaged))
        except ActivityFileError as error:
            causes.add(type(error.__cause__))

    assert {TypeError, pl.exceptions.ComputeError} <= causes


@pytest.mark.parametrize(
    ("size_and_type", "cause"), [(b"\x08\x8f", OSError), (b"\x08\x89", OverflowError)]
)
def test_a_timestamp_out_of_range_is_refused(make_fit, size_and_type, cause):
    # Eight bytes wide, the timestamp swallows the distance, whose size puts it out of range.
    original = make_fit([{"t": 0.0, "distance": 21_400_000.0}])
    timestamp_field = b"\xfd\x04\x86"
    damaged = original[:-2].replace(timestamp_field, b"\xfd" + size_and_type, 1)

    with pytest.raises(ActivityFileError, match="damaged data") as refused:
        load(damaged + compute_crc(damaged).to_bytes(2, "little"))

    assert isinstance(refused.value.__cause__, cause)


@pytest.mark.parametrize("value", [float("inf"), 1e30])
def test_a_reading_no_fit_field_can_hold_is_left_out(make_fit, value):
    rows = [{"t": float(i), "distance": i * 3.0, "altitude": 12.0} for i in range(30)]
    original = make_fit(rows)
    altitude_field, altitude = b"\x4e\x04\x86", round((12.0 + 500) * 5).to_bytes(4, "little")
    head, _, tail = original[:-2].replace(altitude_field, b"\x4e\x04\x88").rpartition(altitude)
    damaged = head + struct.pack("<f", value) + tail

    records = load(damaged + compute_crc(damaged).to_bytes(2, "little")).records

    assert load(original).records["altitude"].to_list() == [12.0] * 30
    assert records["altitude"][-1] is None
    assert records["distance"].to_list() == load(original).records["distance"].to_list()


def test_device_figures_and_a_start_that_are_not_numbers_or_times_are_left_out(make_fit):
    rows = [{"t": float(i), "distance": i * 3.0} for i in range(30)]
    original = make_fit(rows, session_fields={"total_calories": 300, "total_training_effect": 3.1})
    session = original.rindex(b"\x0b\x02\x84")
    calories_as_bytes = original[:session] + b"\x0b\x02\x02" + original[session + 3 :]
    start = int((START - FIT_EPOCH).total_seconds()).to_bytes(4, "little")
    before_the_clock_was_set = start[:3] + b"\x05"
    head, _, tail = calories_as_bytes[:-2].rpartition(start)
    damaged = head + before_the_clock_was_set + tail
    activity = load(damaged + compute_crc(damaged).to_bytes(2, "little"))

    assert load(original).device_figures == DeviceFigures(3.1, None, None, 300)
    assert activity.device_figures == DeviceFigures(3.1, None, None, None)
    assert activity.start_time == START


def test_single_activity_zip_is_read_as_the_file_inside(steady_run_fit, make_zip, tmp_path):
    data = make_zip(
        ("export/", b""),
        ("export/readme.txt", b"Exported from Garmin Connect"),
        ("export\\123_ACTIVITY.fit", steady_run_fit),
    )

    assert unzip(data) == ("123_ACTIVITY.fit", steady_run_fit)
    path = tmp_path / "123.zip"
    path.write_bytes(data)
    assert load(path).records.equals(load(steady_run_fit).records)


def test_zip_entry_is_recognised_by_its_root_element_not_its_name(make_zip):
    gpx = (FIXTURES / "run.gpx").read_bytes()
    tcx = (FIXTURES / "run.tcx").read_bytes()
    declaration, body = gpx.split(b"?>", 1)
    commented = declaration + b"?><!--" + b" " * 10_000 + b"-->" + body

    assert unzip(make_zip(("notes.xml", b"<notes>about <gpx> files</notes>"), ("track", gpx))) == (
        "track",
        gpx,
    )
    assert unzip(make_zip(("commented.gpx", commented))) == ("commented.gpx", commented)
    assert load(make_zip(("lap.data", tcx))).source_format == "tcx"


def test_zip_must_hold_exactly_one_activity_file(steady_run_fit, make_zip):
    with pytest.raises(ActivityFileError, match="no FIT, GPX or TCX"):
        load(make_zip(("readme.txt", b"nothing here")))
    with pytest.raises(ActivityFileError, match="more than one activity file"):
        load(make_zip(("a.fit", steady_run_fit), ("b.fit", steady_run_fit)))


def test_zip_may_hold_16_files_besides_its_directories(steady_run_fit, make_zip):
    folders = [(f"{i}/", b"") for i in range(4)]
    filler = [(f"{i}.txt", b"") for i in range(15)]

    assert unzip(make_zip(*folders, ("run.fit", steady_run_fit), *filler)) is not None
    with pytest.raises(ActivityFileError, match="more than 16 files"):
        unzip(make_zip(("run.fit", steady_run_fit), *filler, ("extra.txt", b"")))


def test_zip_directory_is_bounded_before_it_is_parsed(steady_run_fit, make_zip):
    flood = [(f"{i:08}.txt", b"") for i in range(1200)]
    with pytest.raises(ActivityFileError, match="directory is larger than 64 KB"):
        unzip(make_zip(("run.fit", steady_run_fit), *flood))


def test_zip64_archive_is_refused(steady_run_fit, make_zip):
    data = make_zip(("run.fit", steady_run_fit))
    end = data.rindex(b"PK\x05\x06")
    locator = b"PK\x06\x07" + bytes(16)
    with pytest.raises(ActivityFileError, match="ZIP64"):
        unzip(data[:end] + locator + data[end:])


def test_zip_with_an_encrypted_entry_is_refused(steady_run_fit, make_zip):
    with pytest.raises(ActivityFileError, match="encrypted"):
        unzip(flag_first_entry_encrypted(make_zip(("run.fit", steady_run_fit))))


def flag_first_entry_encrypted(archive: bytes) -> bytes:
    data = bytearray(archive)
    data[data.index(b"PK\x03\x04") + 6] |= 0x1
    data[data.index(b"PK\x01\x02") + 8] |= 0x1
    return bytes(data)


@pytest.mark.parametrize("method", [zipfile.ZIP_BZIP2, zipfile.ZIP_LZMA])
def test_zip_entry_compressed_other_than_deflate_is_refused(steady_run_fit, make_zip, method):
    with pytest.raises(ActivityFileError, match="compression method"):
        unzip(make_zip(("run.fit", steady_run_fit), method=method))


def test_decompressed_size_cap_is_named_in_the_error(steady_run_fit, make_zip, monkeypatch):
    monkeypatch.setattr(makerundev.io, "MAX_DECOMPRESSED_BYTES", 1024 * 1024)
    padding = bytes(1024 * 1024)

    with pytest.raises(ActivityFileError, match="larger than 1 MB"):
        unzip(make_zip(("run.fit", steady_run_fit), ("padding.bin", padding)))
    with pytest.raises(ActivityFileError, match="larger than 1 MB"):
        load(gzip.compress(steady_run_fit + padding))


def test_damaged_zip_raises_activity_file_error(steady_run_fit, make_zip):
    data = make_zip(("run.fit", steady_run_fit))
    central = data.index(b"PK\x01\x02")
    end = data.rindex(b"PK\x05\x06")

    undecodable_name = bytearray(data)
    undecodable_name[central + 9] |= 0x08
    undecodable_name[central + 46 : central + 53] = b"\xff" * 7
    lying_offset = bytearray(data)
    lying_offset[end + 16 : end + 20] = (len(data) * 2).to_bytes(4, "little")
    future_version = bytearray(data)
    future_version[central + 6] = 99
    bad_signature = bytearray(data)
    bad_signature[central + 3] = 0

    for damaged in (
        data[: len(data) // 2],
        bytes(undecodable_name),
        bytes(lying_offset),
        bytes(future_version),
        bytes(bad_signature),
    ):
        with pytest.raises(ActivityFileError):
            unzip(damaged)
