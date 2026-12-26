import datetime as dt
from collections.abc import Sequence
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from makerundev import ActivityFileError, Sport, format
from makerundev.analysis import ZoneTime, analyse
from makerundev.breakdown import lap_ranges, split_ranges
from makerundev.model import (
    Activity,
    DeviceFigures,
    LapIntensity,
    LapTrigger,
    Pause,
    PoolSwim,
    Sensor,
    SourceFormat,
    WorkoutTarget,
    seconds_per_km,
    speed_mps,
)
from pydantic import BaseModel, field_validator

from makerundev_server import charts, garmin
from makerundev_server.charts import Bounds, PauseMarker, SeriesBounds, SeriesRow
from makerundev_server.db import ActivityRow
from makerundev_server.listing import ActivityFilter, ActivitySort
from makerundev_server.lookups import activity_or_404
from makerundev_server.performance import COUNTED_SPORTS
from makerundev_server.performance_store import effort_times
from makerundev_server.selection import ActivityRange, ActivitySelection, selection
from makerundev_server.settings import ZONE_COUNT, AthleteSettings
from makerundev_server.store import Store
from makerundev_server.strava import ACTIVITY_URL
from makerundev_server.studio import StudioRun, studio_run
from makerundev_server.trends import ActivityTrend, TrendFigure, trend

DEFAULT_PAGE_LIMIT = 50
MAX_PAGE_LIMIT = 200
MAX_QUERY_LENGTH = 100
MAX_UPLOAD_BYTES = 64 * 1024 * 1024


def operation_id(route: APIRoute) -> str:
    first, *rest = route.name.split("_")
    return first + "".join(word.capitalize() for word in rest)


class Problem(BaseModel):
    detail: str


class ActivitySummary(BaseModel):
    id: int
    name: str | None
    filename: str
    sport: Sport
    device: str | None
    source_format: SourceFormat
    start_time: dt.datetime
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None
    speed_mps: float | None
    shows_speed: bool
    avg_heart_rate_bpm: float | None
    max_heart_rate_bpm: float | None
    elevation_gain_m: float | None
    trimp: float | None
    external_source: str | None
    external_id: str | None


class ActivityPage(BaseModel):
    items: list[ActivitySummary]
    total: int


class RunningDynamics(BaseModel):
    vertical_ratio_percent: float | None
    ground_contact_balance_percent: float | None
    ground_contact_time_ms: float | None
    vertical_oscillation_mm: float | None
    step_length_m: float | None


class Split(BaseModel):
    range: ActivityRange | None
    distance_m: float
    elapsed_s: float
    moving_s: float
    pace_s_per_km: float | None
    speed_mps: float | None


class Lap(BaseModel):
    range: ActivityRange | None
    trigger: LapTrigger | None
    intensity: LapIntensity | None
    number: int
    distance_m: float | None
    elapsed_s: float | None
    pace_s_per_km: float | None
    speed_mps: float | None


class BestEffort(BaseModel):
    distance_m: float
    elapsed_s: float
    pace_s_per_km: float | None
    speed_mps: float | None


class Zone(BaseModel):
    name: str
    low_bpm: int | None
    high_bpm: int | None
    elapsed_s: float
    share: float


class RoutePoint(BaseModel):
    latitude_deg: float
    longitude_deg: float


class ShapePoint(BaseModel):
    x: float
    y: float


class RouteShape(BaseModel):
    points: list[ShapePoint]
    width: float
    height: float


class TargetRanges(BaseModel):
    speed_mps: Bounds | None
    pace_s_per_km: Bounds | None
    heart_rate_bpm: Bounds | None
    power_w: Bounds | None
    cadence_spm: Bounds | None
    cadence_rpm: Bounds | None


class PlannedStep(BaseModel):
    intensity: LapIntensity | None
    duration_s: float | None
    distance_m: float | None
    open_end: bool
    target: TargetRanges | None
    repeat_count: int | None
    steps: list["PlannedStep"]

    @field_validator("target", mode="before")
    @classmethod
    def target_ranges(cls, value: Any) -> Any:
        if not isinstance(value, WorkoutTarget):
            return value
        bounds = Bounds(low=value.low, high=value.high)
        speed = value.unit == "m/s"
        return TargetRanges(
            speed_mps=bounds if speed else None,
            pace_s_per_km=Bounds(low=1000 / value.high, high=1000 / value.low) if speed else None,
            heart_rate_bpm=bounds if value.unit == "bpm" else None,
            power_w=bounds if value.unit == "W" else None,
            cadence_spm=bounds if value.unit == "steps/min" else None,
            cadence_rpm=bounds if value.unit == "rpm" else None,
        )


class WorkoutPlan(BaseModel):
    name: str | None
    steps: list[PlannedStep]


class ActivityDetail(ActivitySummary):
    strava_url: str | None
    garmin_url: str | None
    is_running: bool
    settings_set: bool
    body_mass_kg: float | None
    counts_for_performance: bool
    excluded_from_performance: bool
    grade_adjusted_pace_s_per_km: float | None
    aerobic_decoupling_percent: float | None
    elevation_loss_m: float | None
    avg_power_w: float | None
    max_power_w: float | None
    avg_temperature_c: float | None
    avg_respiration_rate_breaths_per_min: float | None
    avg_cadence_spm: float | None
    avg_cadence_rpm: float | None
    max_cadence_spm: float | None
    max_cadence_rpm: float | None
    avg_power_w_per_kg: float | None
    estimated_power_w: float | None
    estimated_power_w_per_kg: float | None
    running_dynamics: RunningDynamics
    splits: list[Split]
    laps: list[Lap]
    device_figures: DeviceFigures | None
    workout: WorkoutPlan | None
    pool_swim: PoolSwim | None
    sensors: tuple[Sensor, ...]
    pauses: tuple[Pause, ...]
    best_efforts: list[BestEffort]
    zones: list[Zone]
    pause_markers: list[PauseMarker]
    series_axis: charts.ChartAxis
    series: list[SeriesRow]
    series_bounds: SeriesBounds
    pace_window_s: int
    route: list[RoutePoint] | None
    route_shape: RouteShape | None


class Exclusion(BaseModel):
    excluded: bool


class FileImport(BaseModel):
    filename: str
    status: Literal["imported", "already_imported", "failed"]
    activity_id: int | None
    error: str | None


class ImportReport(BaseModel):
    results: list[FileImport]


def _import_upload(store: Store, upload: UploadFile) -> FileImport:
    name = upload.filename or "upload"
    data = upload.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        return FileImport(
            filename=name,
            status="failed",
            activity_id=None,
            error=f"larger than {MAX_UPLOAD_BYTES // 2**20} MB",
        )
    try:
        result = store.import_file(name, data)
    except ActivityFileError as error:
        return FileImport(filename=name, status="failed", activity_id=None, error=str(error))
    status: Literal["imported", "already_imported"] = (
        "imported" if result.created else "already_imported"
    )
    return FileImport(filename=name, status=status, activity_id=result.activity_id, error=None)


def router(store: Store) -> APIRouter:
    api = APIRouter(prefix="/api", generate_unique_id_function=operation_id)
    not_found: dict[int | str, dict[str, Any]] = {
        404: {"model": Problem, "description": "No activity has this id"}
    }

    def activity_filters(
        q: Annotated[str, Query(max_length=MAX_QUERY_LENGTH)] = "",
        sport: Annotated[list[Sport] | None, Query()] = None,
        min_distance_m: Annotated[float | None, Query(ge=0)] = None,
        max_distance_m: Annotated[float | None, Query(ge=0)] = None,
        from_: Annotated[dt.date | None, Query(alias="from")] = None,
        to: Annotated[dt.date | None, Query()] = None,
    ) -> ActivityFilter:
        _refuse_reversed("from", from_, to, "must be on or before to")
        _refuse_reversed(
            "min_distance_m", min_distance_m, max_distance_m, "must not be above max_distance_m"
        )
        settings = store.athlete_settings()
        zone = ZoneInfo(settings.timezone if settings else "UTC")
        return ActivityFilter(
            text=q.strip(),
            sports=sport or (),
            min_distance_m=min_distance_m,
            max_distance_m=max_distance_m,
            starts_from=_local_midnight(from_, zone),
            starts_before=_local_midnight(_day_after(to), zone),
        )

    @api.get("/trends", tags=["activities"])
    def get_activity_trend(
        figure: TrendFigure, wanted: Annotated[ActivityFilter, Depends(activity_filters)]
    ) -> ActivityTrend:
        return trend(store.engine, wanted, figure)

    @api.get("/activities", tags=["activities"])
    def list_activities(
        wanted: Annotated[ActivityFilter, Depends(activity_filters)],
        limit: Annotated[int, Query(ge=1, le=MAX_PAGE_LIMIT)] = DEFAULT_PAGE_LIMIT,
        offset: Annotated[int, Query(ge=0)] = 0,
        sort: ActivitySort = "-start_time",
    ) -> ActivityPage:
        rows, total = store.page(limit, offset, wanted, sort)
        return ActivityPage(items=[_summary(row) for row in rows], total=total)

    @api.post("/activities", tags=["activities"])
    def import_activities(files: Annotated[list[UploadFile], File()]) -> ImportReport:
        return ImportReport(results=[_import_upload(store, upload) for upload in files])

    @api.get("/activities/{activity_id}", tags=["activities"], responses=not_found)
    def get_activity(
        activity_id: int, axis: charts.ChartAxis = charts.ChartAxis.DISTANCE
    ) -> ActivityDetail:
        row = activity_or_404(store, activity_id)
        activity = store.facts.read(row)
        return _detail(row, activity, store.athlete_settings(), axis)

    @api.get("/activities/{activity_id}/studio", tags=["activities"], responses=not_found)
    def get_studio_run(
        activity_id: int,
        connect_distance_m: Annotated[
            float | None, Query(gt=0, le=10_000_000, allow_inf_nan=False)
        ] = None,
    ) -> StudioRun:
        row = activity_or_404(store, activity_id)
        if not Sport(row.sport).is_running:
            raise HTTPException(status_code=404, detail="run not found")
        distance = store.garmin.listed_distance(row.garmin_id)
        return studio_run(
            store,
            row,
            store.facts.read(row),
            distance if distance is not None else connect_distance_m,
        )

    @api.put(
        "/activities/{activity_id}/exclusion",
        tags=["activities"],
        responses={
            **not_found,
            409: {"model": Problem, "description": "The sport does not count towards performance"},
        },
    )
    def set_activity_exclusion(activity_id: int, exclusion: Exclusion) -> Exclusion:
        row = activity_or_404(store, activity_id)
        if row.sport not in COUNTED_SPORTS:
            raise HTTPException(
                status_code=409, detail="activity does not count towards performance"
            )
        store.performance.exclude(activity_id, exclusion.excluded)
        return exclusion

    @api.get("/activities/{activity_id}/selection", tags=["activities"], responses=not_found)
    def get_activity_selection(
        activity_id: int,
        start_s: Annotated[float, Query(ge=0, allow_inf_nan=False)],
        end_s: Annotated[float, Query(gt=0, allow_inf_nan=False)],
        axis: charts.ChartAxis = charts.ChartAxis.DISTANCE,
    ) -> ActivitySelection:
        activity = store.facts.read(activity_or_404(store, activity_id))
        return selection(activity, start_s, end_s, axis)

    @api.get("/activities/{activity_id}/records", tags=["activities"], responses=not_found)
    def list_activity_records(activity_id: int) -> list[dict[str, Any]]:
        return store.facts.records(activity_or_404(store, activity_id)).to_dicts()

    return api


def _refuse_reversed[T: (dt.date, float)](
    name: str, low: T | None, high: T | None, message: str
) -> None:
    if low is not None and high is not None and low > high:
        raise RequestValidationError(
            [{"loc": ("query", name), "msg": message, "type": "value_error", "input": low}]
        )


def _local_midnight(day: dt.date | None, zone: ZoneInfo) -> dt.datetime | None:
    if day is None:
        return None
    try:
        return dt.datetime.combine(day, dt.time(), zone).astimezone(dt.UTC)
    except OverflowError:
        return None


def _day_after(day: dt.date | None) -> dt.date | None:
    return day + dt.timedelta(days=1) if day is not None and day < dt.date.max else None


def _summary(row: ActivityRow) -> ActivitySummary:
    return ActivitySummary(
        id=row.id,
        name=row.name,
        filename=row.filename,
        sport=Sport(row.sport),
        device=row.device,
        source_format=row.source_format,
        start_time=row.start_time,
        distance_m=row.distance_m,
        elapsed_s=row.elapsed_s,
        moving_s=row.moving_s,
        pace_s_per_km=row.pace_s_per_km,
        speed_mps=speed_mps(row.pace_s_per_km),
        shows_speed=Sport(row.sport).shows_speed,
        avg_heart_rate_bpm=row.avg_heart_rate,
        max_heart_rate_bpm=row.max_heart_rate,
        elevation_gain_m=row.elevation_gain_m,
        trimp=row.trimp,
        external_source=row.external_source,
        external_id=row.external_id,
    )


def _per_kg(watts: float | None, body_mass_kg: float | None) -> float | None:
    return watts / body_mass_kg if watts is not None and body_mass_kg is not None else None


def _best_effort(distance_m: float, elapsed_s: float) -> BestEffort:
    pace = seconds_per_km(elapsed_s, distance_m)
    return BestEffort(
        distance_m=distance_m, elapsed_s=elapsed_s, pace_s_per_km=pace, speed_mps=speed_mps(pace)
    )


def _zones(zone_times: Sequence[ZoneTime] | None, boundaries: Sequence[float]) -> list[Zone]:
    if zone_times is None:
        return []
    offset = int(len(boundaries) == ZONE_COUNT)
    return [
        Zone(
            name="Below zone 1" if zone.number == offset else f"Zone {zone.number - offset}",
            low_bpm=low_bpm,
            high_bpm=high_bpm,
            elapsed_s=zone.seconds,
            share=zone.share,
        )
        for zone, (low_bpm, high_bpm) in zip(
            zone_times, format.zone_bounds(boundaries), strict=True
        )
    ]


def _shape(shape: charts.RouteShape) -> RouteShape:
    return RouteShape(
        points=[ShapePoint(x=x, y=y) for x, y in shape.points],
        width=shape.width,
        height=shape.height,
    )


def _detail(
    row: ActivityRow,
    activity: Activity,
    settings: AthleteSettings | None,
    axis: charts.ChartAxis,
) -> ActivityDetail:
    body_mass_kg = settings.body_mass_kg if settings else None
    boundaries = settings.zone_boundaries_bpm() if settings else []
    analysis = analyse(activity, body_mass_kg=body_mass_kg, zone_boundaries_bpm=boundaries)
    summary = analysis.summary
    estimated = analysis.estimated_power_w
    records = activity.records
    route = charts.route_points(records)
    frame = charts.chart_frame(activity)
    axis = axis.available(summary)
    return ActivityDetail(
        **_summary(row).model_dump(),
        strava_url=ACTIVITY_URL.format(row.external_id)
        if row.external_source == "strava"
        else None,
        garmin_url=garmin.ACTIVITY_URL.format(row.garmin_id) if row.garmin_id else None,
        is_running=activity.sport.is_running,
        settings_set=settings is not None,
        body_mass_kg=body_mass_kg,
        counts_for_performance=row.sport in COUNTED_SPORTS,
        excluded_from_performance=row.excluded_from_performance,
        grade_adjusted_pace_s_per_km=summary.grade_adjusted_pace_s_per_km,
        aerobic_decoupling_percent=analysis.aerobic_decoupling_percent,
        elevation_loss_m=row.elevation_loss_m,
        avg_power_w=row.avg_power_w,
        max_power_w=row.max_power_w,
        avg_temperature_c=row.avg_temperature_c,
        avg_respiration_rate_breaths_per_min=row.avg_respiration_rate_breaths_per_min,
        avg_cadence_spm=row.avg_cadence_spm,
        avg_cadence_rpm=row.avg_cadence_rpm,
        max_cadence_spm=row.max_cadence_spm,
        max_cadence_rpm=row.max_cadence_rpm,
        avg_power_w_per_kg=_per_kg(row.avg_power_w, body_mass_kg),
        estimated_power_w=estimated,
        estimated_power_w_per_kg=_per_kg(estimated, body_mass_kg),
        running_dynamics=RunningDynamics(
            ground_contact_time_ms=row.avg_ground_contact_time_ms,
            vertical_oscillation_mm=row.avg_vertical_oscillation_mm,
            step_length_m=row.avg_step_length_m,
            vertical_ratio_percent=row.avg_vertical_ratio_percent,
            ground_contact_balance_percent=row.avg_ground_contact_balance_percent,
        ),
        splits=[
            Split(
                distance_m=split.distance_m,
                elapsed_s=split.elapsed_s,
                moving_s=split.moving_s,
                pace_s_per_km=split.pace_s_per_km,
                speed_mps=split.speed_mps,
                range=ActivityRange.from_recording(recording, activity.sport),
            )
            for split, recording in split_ranges(activity)
        ],
        device_figures=activity.device_figures,
        workout=WorkoutPlan.model_validate(activity.workout, from_attributes=True)
        if activity.workout
        else None,
        sensors=activity.sensors,
        pool_swim=activity.pool_swim,
        pauses=activity.pauses,
        laps=[
            Lap(
                number=number,
                range=ActivityRange.from_recording(recording, activity.sport),
                trigger=lap.trigger,
                intensity=lap.intensity,
                distance_m=lap.distance_m,
                elapsed_s=lap.elapsed_s,
                pace_s_per_km=lap.pace_s_per_km,
                speed_mps=lap.speed_mps,
            )
            for number, (lap, recording) in enumerate(lap_ranges(activity), start=1)
        ],
        best_efforts=[_best_effort(distance, seconds) for distance, seconds in effort_times(row)],
        zones=_zones(analysis.zones, boundaries),
        series_axis=axis,
        series=charts.chart_series(frame, axis),
        series_bounds=charts.series_bounds(frame),
        pause_markers=charts.pause_markers(frame, activity.pauses),
        pace_window_s=charts.PACE_WINDOW_S,
        route=[RoutePoint(latitude_deg=lat, longitude_deg=lon) for lat, lon in route]
        if route is not None
        else None,
        route_shape=_shape(charts.route_shape(route)) if route is not None else None,
    )
