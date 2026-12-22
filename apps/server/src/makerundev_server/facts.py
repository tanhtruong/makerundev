import gzip
import json
import logging
import os
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import polars as pl
from makerundev import Activity, Lap, Sport, load
from makerundev.io.strava import read_strava
from makerundev.metrics import best_efforts, summarize, trimp
from makerundev.model import STREAM_SCHEMA, DeviceFigures, Pause, PoolSwim, Sensor, Workout
from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from makerundev_server.db import ActivityRow
from makerundev_server.settings import AthleteSettings

FACTS_VERSION = 5
PARSER_VERSION = 8
PROGRESS_EVERY = 100

POOL_SWIM = TypeAdapter(PoolSwim | None)
WORKOUT = TypeAdapter(Workout | None)
SENSORS = TypeAdapter(tuple[Sensor, ...])
PAUSES = TypeAdapter(tuple[Pause, ...])
LAPS = TypeAdapter(tuple[Lap, ...])

log = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Refreshed:
    recomputed: int
    unreadable: int


class StoredFacts:
    def __init__(self, data_dir: Path) -> None:
        self.originals = data_dir / "originals"
        self.streams = data_dir / "streams"
        self.originals.mkdir(parents=True, exist_ok=True)
        self.streams.mkdir(parents=True, exist_ok=True)

    def write(
        self,
        session: Session,
        row: ActivityRow,
        activity: Activity,
        original: bytes,
        settings: AthleteSettings | None,
    ) -> None:
        _parsed(row, activity, laps=True)
        _derive(row, activity, settings)
        session.add(row)
        session.flush()
        (self.originals / row.storage_key).write_bytes(original)
        activity.records.write_parquet(self._stream(row))

    def keep_strava_laps(self, row: ActivityRow, listed: Any, laps: tuple[Lap, ...]) -> None:
        if listed is not None:
            path = self.originals / row.storage_key
            try:
                original = json.loads(gzip.decompress(path.read_bytes()))
                original["activity"]["laps"] = listed
                replace_file(path, lambda temporary: temporary.write_bytes(_gzip_json(original)))
            except (OSError, ValueError) as error:
                log.warning(
                    "cannot store the laps of activity %s in its original: %s", row.id, error
                )
        row.laps = _encode_laps(laps)

    def refresh_trimp(self, session: Session, settings: AthleteSettings) -> Refreshed:
        recomputed = unreadable = 0
        for row in session.scalars(select(ActivityRow)):
            try:
                activity = self.read(row)
            except (OSError, pl.exceptions.PolarsError) as error:
                log.warning("cannot read the stream of activity %s: %s", row.id, error)
                row.trimp = None
                unreadable += 1
                continue
            row.trimp = _trimp(activity, settings)
            recomputed += 1
        return Refreshed(recomputed=recomputed, unreadable=unreadable)

    def catch_up(self, engine: Engine, settings: AthleteSettings | None) -> int:
        with Session(engine) as session:
            behind = session.execute(
                select(ActivityRow.id, ActivityRow.parser_version < PARSER_VERSION).where(
                    (ActivityRow.facts_version < FACTS_VERSION)
                    | (ActivityRow.parser_version < PARSER_VERSION)
                )
            ).all()
        rereads = sum(1 for _, reread in behind if reread)
        if rereads:
            log.info("re-reading %s activities from their originals", rereads)
        done = 0
        for activity_id, reread in behind:
            with Session(engine) as session:
                row = session.get(ActivityRow, activity_id)
                if row is None:
                    continue
                try:
                    if reread:
                        self._reread(row, settings)
                    else:
                        _derive(row, self.read(row), settings)
                except Exception:
                    log.exception(
                        "activity %s could not catch up; its missing facts stay empty", row.id
                    )
                row.facts_version = FACTS_VERSION
                row.parser_version = PARSER_VERSION
                session.commit()
            if reread:
                done += 1
                if done % PROGRESS_EVERY == 0:
                    log.info("re-read %s of %s activities", done, rereads)
        return len(behind)

    def read(self, row: ActivityRow) -> Activity:
        return _activity(row, self.records(row))

    def records(self, row: ActivityRow) -> pl.DataFrame:
        return pl.read_parquet(self._stream(row))

    def remove(self, storage_key: str) -> None:
        (self.originals / storage_key).unlink(missing_ok=True)
        (self.streams / f"{storage_key}.parquet").unlink(missing_ok=True)

    def _stream(self, row: ActivityRow) -> Path:
        return self.streams / f"{row.storage_key}.parquet"

    def _reread(self, row: ActivityRow, settings: AthleteSettings | None) -> None:
        parsed = self._original(row)
        if parsed is None:
            records = self.records(row)
            missing = [name for name in STREAM_SCHEMA if name not in records.columns]
            if missing:
                records = records.with_columns(
                    pl.lit(None, STREAM_SCHEMA[name]).alias(name) for name in missing
                ).select(*STREAM_SCHEMA)
                replace_file(self._stream(row), records.write_parquet)
            if row.sha256 is not None and row.laps is None:
                row.laps = []
            _derive(row, _activity(row, records), settings)
            return
        activity, laps = parsed
        replace_file(self._stream(row), activity.records.write_parquet)
        _parsed(row, activity, laps=laps)
        _derive(row, activity, settings)

    def _original(self, row: ActivityRow) -> tuple[Activity, bool] | None:
        path = self.originals / row.storage_key
        try:
            if row.sha256 is None:
                stored = json.loads(gzip.decompress(path.read_bytes()))
                return read_strava(stored["activity"], stored["streams"]), (
                    "laps" in stored["activity"]
                )
            return load(path), True
        except Exception as error:
            log.warning(
                "cannot re-read the original of activity %s; it keeps its stream: %s",
                row.id,
                error,
            )
            return None


def _activity(row: ActivityRow, records: pl.DataFrame) -> Activity:
    figures = DeviceFigures(
        aerobic_training_effect=row.device_aerobic_training_effect,
        anaerobic_training_effect=row.device_anaerobic_training_effect,
        exercise_load=row.device_exercise_load,
        calories_kcal=row.device_calories_kcal,
    )
    return Activity(
        device_figures=figures if figures.recorded else None,
        sport=Sport(row.sport),
        start_time=row.start_time,
        records=records,
        laps=LAPS.validate_python(row.laps or []),
        workout=WORKOUT.validate_python(row.workout),
        pool_swim=POOL_SWIM.validate_python(row.pool_swim),
        sensors=SENSORS.validate_python(row.sensors or []),
        pauses=PAUSES.validate_python(row.pauses or []),
    )


def _parsed(row: ActivityRow, activity: Activity, laps: bool) -> None:
    row.source_format = activity.source_format
    row.sport = activity.sport.value
    row.device = activity.device
    figures = activity.device_figures
    row.device_aerobic_training_effect = figures.aerobic_training_effect if figures else None
    row.device_anaerobic_training_effect = figures.anaerobic_training_effect if figures else None
    row.device_exercise_load = figures.exercise_load if figures else None
    row.device_calories_kcal = figures.calories_kcal if figures else None
    row.workout = WORKOUT.dump_python(activity.workout, mode="json")
    row.pool_swim = POOL_SWIM.dump_python(activity.pool_swim, mode="json")
    row.sensors = SENSORS.dump_python(activity.sensors, mode="json")
    row.pauses = PAUSES.dump_python(activity.pauses, mode="json")
    row.start_time = activity.start_time
    if laps:
        row.laps = _encode_laps(activity.laps)
    row.parser_version = PARSER_VERSION


def _derive(row: ActivityRow, activity: Activity, settings: AthleteSettings | None) -> None:
    summary = summarize(activity)
    row.distance_m = summary.distance_m
    row.elapsed_s = summary.elapsed_s
    row.moving_s = summary.moving_s
    row.pace_s_per_km = summary.pace_s_per_km
    row.avg_heart_rate = summary.avg_heart_rate
    row.max_heart_rate = summary.max_heart_rate
    row.elevation_gain_m = summary.elevation_gain_m
    row.elevation_loss_m = summary.elevation_loss_m
    row.avg_power_w = summary.avg_power
    row.max_power_w = summary.max_power
    row.avg_temperature_c = summary.avg_temperature
    row.avg_ground_contact_time_ms = summary.avg_ground_contact_time
    row.avg_vertical_oscillation_mm = summary.avg_vertical_oscillation
    row.avg_step_length_m = summary.avg_step_length
    row.avg_vertical_ratio_percent = summary.avg_vertical_ratio
    row.avg_ground_contact_balance_percent = summary.avg_ground_contact_balance
    row.avg_respiration_rate_breaths_per_min = summary.avg_respiration_rate
    row.avg_cadence_spm = (
        summary.avg_cadence if activity.sport.cadence_unit == "steps/min" else None
    )
    row.avg_cadence_rpm = summary.avg_cadence if activity.sport.cadence_unit == "rpm" else None
    row.max_cadence_spm = (
        summary.max_cadence if activity.sport.cadence_unit == "steps/min" else None
    )
    row.max_cadence_rpm = summary.max_cadence if activity.sport.cadence_unit == "rpm" else None
    row.trimp = _trimp(activity, settings) if settings else None
    row.best_efforts = [
        {"distance_m": distance, "elapsed_s": seconds}
        for distance, seconds in best_efforts(activity).items()
    ]
    row.facts_version = FACTS_VERSION


def _trimp(activity: Activity, settings: AthleteSettings) -> float | None:
    return trimp(activity, settings.resting_hr, settings.max_hr, settings.coefficients)


def _gzip_json(value: Any) -> bytes:
    return gzip.compress(json.dumps(value).encode())


def replace_file(path: Path, write: Callable[[Path], object]) -> None:
    temporary = path.with_name(f"{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        write(temporary)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def _encode_laps(laps: tuple[Lap, ...]) -> list[dict[str, Any]]:
    return [
        {
            "start_time": lap.start_time.isoformat(),
            "elapsed_s": lap.elapsed_s,
            "distance_m": lap.distance_m,
            **({"trigger": lap.trigger} if lap.trigger is not None else {}),
            **({"intensity": lap.intensity} if lap.intensity is not None else {}),
        }
        for lap in laps
    ]
