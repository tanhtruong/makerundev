from fastapi.exceptions import RequestValidationError
from makerundev.breakdown import RecordedRange
from makerundev.metrics import Summary, select_range, summarize
from makerundev.model import Activity, Sport
from pydantic import BaseModel

from makerundev_server import charts


class RangeFigures(BaseModel):
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None
    speed_mps: float | None
    grade_adjusted_pace_s_per_km: float | None
    avg_heart_rate_bpm: float | None
    avg_cadence_spm: float | None
    avg_cadence_rpm: float | None
    avg_power_w: float | None
    elevation_gain_m: float | None
    elevation_loss_m: float | None
    ground_contact_time_ms: float | None
    vertical_oscillation_mm: float | None
    step_length_m: float | None
    vertical_ratio_percent: float | None
    ground_contact_balance_percent: float | None
    respiration_rate_breaths_per_min: float | None
    avg_temperature_c: float | None

    @classmethod
    def from_summary(cls, summary: Summary, sport: Sport) -> "RangeFigures":
        return cls(
            distance_m=summary.distance_m,
            elapsed_s=summary.elapsed_s,
            moving_s=summary.moving_s,
            pace_s_per_km=summary.pace_s_per_km,
            speed_mps=summary.speed_mps,
            grade_adjusted_pace_s_per_km=summary.grade_adjusted_pace_s_per_km,
            avg_heart_rate_bpm=summary.avg_heart_rate,
            avg_cadence_spm=summary.avg_cadence if sport.cadence_unit == "steps/min" else None,
            avg_cadence_rpm=summary.avg_cadence if sport.cadence_unit == "rpm" else None,
            avg_power_w=summary.avg_power,
            elevation_gain_m=summary.elevation_gain_m,
            elevation_loss_m=summary.elevation_loss_m,
            ground_contact_time_ms=summary.avg_ground_contact_time,
            vertical_oscillation_mm=summary.avg_vertical_oscillation,
            step_length_m=summary.avg_step_length,
            vertical_ratio_percent=summary.avg_vertical_ratio,
            ground_contact_balance_percent=summary.avg_ground_contact_balance,
            respiration_rate_breaths_per_min=summary.avg_respiration_rate,
            avg_temperature_c=summary.avg_temperature,
        )


class ActivityRange(BaseModel):
    start_s: float
    end_s: float
    figures: RangeFigures

    @classmethod
    def from_recording(
        cls, recording: RecordedRange | None, sport: Sport
    ) -> "ActivityRange | None":
        if recording is None:
            return None
        return cls(
            start_s=recording.start_s,
            end_s=recording.end_s,
            figures=RangeFigures.from_summary(recording.summary, sport),
        )


class ActivitySelection(BaseModel):
    figures: RangeFigures
    series: list[charts.SeriesRow]
    series_bounds: charts.SeriesBounds
    series_axis: charts.ChartAxis
    pause_markers: list[charts.PauseMarker]


def selection(
    activity: Activity, start_s: float, end_s: float, axis: charts.ChartAxis
) -> ActivitySelection:
    try:
        selected = select_range(activity, start_s, end_s)
    except ValueError as exc:
        raise RequestValidationError(
            [
                {
                    "loc": ("query", "start_s"),
                    "msg": str(exc),
                    "type": "value_error",
                    "input": start_s,
                }
            ]
        ) from exc
    summary = summarize(selected)
    frame = charts.chart_frame(activity)
    pauses = charts.pause_markers(frame, activity.pauses)
    start = selected.start_time
    end = selected.records["timestamp"][-1]
    frame = frame.filter(frame["timestamp"].is_between(start, end))
    return ActivitySelection(
        figures=RangeFigures.from_summary(summary, activity.sport),
        series=charts.full_series(frame),
        series_bounds=charts.series_bounds(frame),
        series_axis=axis.available(summary),
        pause_markers=[marker for marker in pauses if start_s <= marker.elapsed_s <= end_s],
    )
