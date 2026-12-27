import datetime as dt
from collections.abc import Callable

import polars as pl
import pytest
from makerundev.model import STREAM_SCHEMA, Activity, Sport
from makerundev_server import charts


def positions(lat: list[float | None], lon: list[float | None]) -> pl.DataFrame:
    return pl.DataFrame(
        {"latitude": lat, "longitude": lon},
        schema={"latitude": pl.Float64, "longitude": pl.Float64},
    )


def test_route_shape_puts_north_up_and_east_right():
    shape = charts.route_shape([(55.0, 12.0), (55.01, 12.01)])

    assert shape.points == [(0.0, pytest.approx(1000.0)), (pytest.approx(573.50, abs=0.01), 0.0)]


def test_route_shape_keeps_the_aspect_ratio_of_the_ground():
    shape = charts.route_shape([(60.0, 10.0), (60.01, 10.01)])

    assert shape.height == pytest.approx(1000.0)
    assert shape.width == pytest.approx(499.92, abs=0.01)


def test_route_points_drop_rows_without_a_position():
    sampled = charts.route_points(
        positions([55.0, None, 55.01, 55.02], [12.0, 12.005, None, 12.01])
    )
    assert sampled == [(55.0, 12.0), (55.02, 12.01)]


@pytest.mark.parametrize(
    ("lat", "lon"),
    [([], []), ([None, None], [None, None]), ([55.0, None], [12.0, None])],
)
def test_route_is_none_without_two_positions(lat, lon):
    assert charts.route_points(positions(lat, lon)) is None


@pytest.mark.parametrize("count", [1200, 6000])
def test_route_points_are_at_most_600_and_keep_both_ends(count):
    lat = [55.0 + i * 1e-5 for i in range(count)]
    lon = [12.0 + i * 1e-5 for i in range(count)]

    sampled = charts.route_points(positions(lat, lon))

    assert sampled is not None
    assert 300 < len(sampled) <= 600
    assert sampled[0] == (lat[0], lon[0])
    assert sampled[-1] == (lat[-1], lon[-1])


START = dt.datetime(2026, 3, 1, 7, tzinfo=dt.UTC)


def stream(
    count: int,
    heart_rate: Callable[[int], float | None] = lambda i: 140.0,
    speed: Callable[[int], float] = lambda i: 4.0,
    distance: Callable[[int], float | None] = lambda i: i * 4.0,
) -> pl.DataFrame:
    records = pl.from_dicts(
        [
            {
                "timestamp": START + dt.timedelta(seconds=i),
                "distance": distance(i),
                "speed": speed(i),
                "heart_rate": heart_rate(i),
            }
            for i in range(count)
        ],
        schema=STREAM_SCHEMA,
    )
    return charts.chart_frame(Activity(sport=Sport.RUNNING, records=records, start_time=START))


def test_a_short_activity_returns_every_sample_even_where_it_stood_still():
    rows = charts.chart_series(
        stream(1000, heart_rate=lambda i: 100.0 + i % 7, distance=lambda i: max(0, i - 300) * 4.0)
    )

    assert len(rows) == 1000
    assert [row.heart_rate_bpm for row in rows[:7]] == [
        100.0,
        101.0,
        102.0,
        103.0,
        104.0,
        105.0,
        106.0,
    ]
    assert rows[999] == charts.SeriesRow(
        distance_m=2796.0,
        elapsed_s=999.0,
        moving_s=699.0,
        pace_s_per_km=250.0,
        speed_mps=4.0,
        heart_rate_bpm=100.0 + 999 % 7,
        altitude_m=None,
        cadence_spm=None,
        cadence_rpm=None,
        power_w=None,
        ground_contact_time_ms=None,
        vertical_oscillation_mm=None,
        step_length_m=None,
        vertical_ratio_percent=None,
        ground_contact_balance_percent=None,
        respiration_rate_breaths_per_min=None,
        temperature_c=None,
        stryd_power_w=None,
        stryd_form_power_w=None,
        stryd_leg_spring_stiffness_kn_per_m=None,
        stryd_cadence_spm=None,
        stryd_ground_contact_time_ms=None,
        stryd_vertical_oscillation_mm=None,
        stryd_air_power_w=None,
        stryd_humidity_percent=None,
        stryd_temperature_c=None,
    )


def test_thinning_keeps_a_one_sample_spike_and_dip():
    rows = charts.chart_series(
        stream(5000, heart_rate=lambda i: {1234: 200.0, 3210: 90.0}.get(i, 140.0))
    )

    assert len(rows) <= 1000
    heart_rates = [row.heart_rate_bpm for row in rows]
    assert (max(heart_rates), min(heart_rates)) == (200.0, 90.0)


def test_thinning_keeps_a_single_reading_as_one_point():
    rows = charts.chart_series(stream(5000, heart_rate=lambda i: 145.0 if i == 604 else None))

    assert [row.heart_rate_bpm for row in rows if row.heart_rate_bpm is not None] == [145.0]


def test_each_bucket_keeps_the_order_of_its_extremes_at_its_first_and_last_sample():
    rows = charts.chart_series(
        stream(5000, heart_rate=lambda i: {3: 170.0, 6: 120.0}.get(i, 140.0))
    )

    first, second = rows[0], rows[1]
    assert (first.distance_m, first.elapsed_s, first.heart_rate_bpm) == (0.0, 0.0, 170.0)
    assert (second.distance_m, second.elapsed_s, second.heart_rate_bpm) == (36.0, 9.0, 120.0)


@pytest.mark.parametrize("dropout", [None, 0.0])
def test_a_stretch_without_heart_rate_is_null_while_pace_goes_on(dropout):
    def heart_rate(i: int) -> float | None:
        if i == 2001:
            return 175.0
        return dropout if 2003 <= i < 3000 else 140.0

    frame = stream(5000, heart_rate=heart_rate)
    rows = charts.chart_series(frame)

    assert 175.0 in [row.heart_rate_bpm for row in rows if row.distance_m < 8100.0]
    gap = [row for row in rows if 8100.0 <= row.distance_m <= 11900.0]
    assert gap
    assert {row.heart_rate_bpm for row in gap} == {None}
    assert {row.pace_s_per_km for row in gap} == {250.0}
    assert charts.series_bounds(frame).heart_rate_bpm == charts.Bounds(low=140.0, high=175.0)


def test_without_distance_the_series_still_has_the_readings_over_time():
    records = stream(50, distance=lambda i: None)

    rows = charts.chart_series(records, charts.ChartAxis.ELAPSED)
    assert [(r.elapsed_s, r.heart_rate_bpm) for r in rows] == [(i, 140.0) for i in range(50)]


def test_pace_is_the_mean_speed_over_30_s_so_second_to_second_noise_reads_as_its_average():
    rows = charts.chart_series(stream(5000, speed=lambda i: 3.5 if i % 2 else 4.5))

    assert len(rows) <= 1000
    inside = [row.pace_s_per_km for row in rows if 15 <= row.elapsed_s < 4985]
    assert inside == [pytest.approx(250.0)] * len(inside)


def test_a_change_of_pace_stays_where_it_happened():
    rows = charts.chart_series(stream(1000, speed=lambda i: 4.0 if i < 500 else 5.0))

    assert [rows[i].pace_s_per_km for i in (485, 500, 515)] == [
        pytest.approx(250.0),
        pytest.approx(1000 / 4.5),
        pytest.approx(200.0),
    ]


def test_a_stop_stays_a_gap_and_does_not_slow_the_pace_or_speed_beside_it():
    rows = charts.chart_series(stream(1000, speed=lambda i: 0.0 if 500 <= i < 520 else 4.0))

    assert [rows[i].pace_s_per_km for i in (499, 500, 519, 520)] == [
        pytest.approx(250.0),
        None,
        None,
        pytest.approx(250.0),
    ]
    assert [rows[i].speed_mps for i in (499, 500, 519, 520)] == [
        pytest.approx(4.0),
        None,
        None,
        pytest.approx(4.0),
    ]


def test_pace_and_speed_bounds_leave_out_a_gps_spike_and_a_walk_break_others_span_the_true_range():
    def speed(i: int) -> float:
        if i in (500, 501):
            return 1000 / 21
        if 600 <= i < 610:
            return 1.0
        return 3.5 if i % 2 else 4.5

    records = stream(1000, heart_rate=lambda i: 120.0 + i % 50, speed=speed)

    bounds = charts.series_bounds(records)

    assert bounds.pace_s_per_km == charts.Bounds(
        low=pytest.approx(250.0), high=pytest.approx(250.0)
    )
    assert bounds.speed_mps == charts.Bounds(low=pytest.approx(4.0), high=pytest.approx(4.0))
    assert bounds.heart_rate_bpm == charts.Bounds(low=120.0, high=169.0)
    assert bounds.altitude_m is None


def test_pace_and_speed_bounds_keep_every_smoothed_value_of_a_run_without_outliers():
    records = stream(1000, speed=lambda i: 3.0 + i / 1000)

    bounds = charts.series_bounds(records)

    assert bounds.pace_s_per_km == charts.Bounds(
        low=pytest.approx(1000 / 3.9915), high=pytest.approx(1000 / 3.007)
    )
    assert bounds.speed_mps == charts.Bounds(low=pytest.approx(3.007), high=pytest.approx(3.9915))
