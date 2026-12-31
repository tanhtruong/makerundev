import itertools
from collections.abc import Callable
from enum import StrEnum
from pathlib import Path
from typing import Annotated, NoReturn

import typer

from makerundev import format
from makerundev.analysis import analyse
from makerundev.breakdown import RecordedRange, lap_ranges
from makerundev.errors import ActivityFileError
from makerundev.io import anonymize, load
from makerundev.metrics import (
    BANISTER_FEMALE,
    BANISTER_MALE,
    BODY_MASS_RANGE_KG,
    DEFAULT_ZONE_THRESHOLDS,
    Summary,
    ZoneModel,
    best_efforts,
    split_length_m,
    splits,
    trimp,
    zone_boundaries_bpm,
)
from makerundev.model import Activity, DeviceFigures, Lap, Sport, seconds_per_km, speed_mps

app = typer.Typer(no_args_is_help=True, help="Analyse FIT, GPX and TCX activity files.")

Files = Annotated[list[Path], typer.Argument(exists=True, dir_okay=False, readable=True)]
File = Annotated[Path, typer.Argument(exists=True, dir_okay=False, readable=True)]
MaxHr = Annotated[int, typer.Option("--max-hr", min=1, help="Max heart rate in bpm.")]
RESTING_HR = typer.Option("--resting-hr", min=1, help="Resting heart rate in bpm.")
RestingHr = Annotated[int, RESTING_HR]
OptionalRestingHr = Annotated[int | None, RESTING_HR]


class ZoneModelChoice(StrEnum):
    MAX = "max"
    RESERVE = "reserve"


ZONE_MODELS = {
    ZoneModelChoice.MAX: ZoneModel.MAX_HR_PERCENT,
    ZoneModelChoice.RESERVE: ZoneModel.HR_RESERVE_PERCENT,
}


Units = Annotated[
    format.Unit,
    typer.Option(envvar="MAKERUNDEV_UNITS", help="Print distance, pace and speed in km, or in mi."),
]
Long = Annotated[
    bool,
    typer.Option(
        "--long",
        "-l",
        help="Also print recorded figures, grade-adjusted pace (est., Minetti et al. 2002), "
        "aerobic decoupling and, "
        "with --body-mass, estimated power (est., van Dijk & van Megen 2017).",
    ),
]
BodyMass = Annotated[
    float | None,
    typer.Option(
        "--body-mass",
        min=BODY_MASS_RANGE_KG[0],
        max=BODY_MASS_RANGE_KG[1],
        metavar="KG",
        help="Body mass in kg, for estimated power with --long.",
    ),
]


def _pace_or_speed(activity: Activity, pace_s_per_km: float | None, units: format.Unit) -> str:
    if activity.pool_swim is not None:
        return format.swim_pace(None if pace_s_per_km is None else pace_s_per_km / 10)
    if activity.sport.shows_speed:
        return format.speed(speed_mps(pace_s_per_km), units)
    return format.pace(pace_s_per_km, units)


@app.command(
    help="Print distance, time, pace (speed for a ride), heart rate and climb for each file, "
    "and with --long sensor and device figures, grade-adjusted pace, decoupling and, "
    "given --body-mass, "
    "estimated power."
)
def summary(
    files: Files,
    long: Long = False,
    body_mass: BodyMass = None,
    units: Units = format.Unit.KM,
) -> None:
    if body_mass is not None and not long:
        raise typer.BadParameter("needs --long", param_hint="--body-mass")
    failed = False
    for path in files:
        try:
            activity = load(path)
        except ActivityFileError as error:
            typer.echo(f"{path}: {error}", err=True)
            failed = True
            continue
        analysis = analyse(activity, body_mass_kg=body_mass)
        result = analysis.summary
        duration = (
            activity.pool_swim.active_s if activity.pool_swim is not None else result.moving_s
        )
        pace = (
            format.swim_pace(activity.pool_swim.pace_s_per_100m)
            if activity.pool_swim is not None
            else _pace_or_speed(activity, result.pace_s_per_km, units)
        )
        line = (
            f"{path.name}  {activity.start_time:%Y-%m-%d %H:%M} UTC  "
            f"{format.sport(activity.sport)}  "
            f"{format.distance(result.distance_m, units)}  {format.duration(duration)}  "
            f"{pace}  "
            f"{format.heart_rate(result.avg_heart_rate)}  {format.metres(result.elevation_gain_m)}"
        )
        if long:
            line += (
                "  grade-adjusted pace est. "
                f"{format.pace(result.grade_adjusted_pace_s_per_km, units)}"
                f"  aerobic decoupling {format.decoupling(analysis.aerobic_decoupling_percent)}"
            )
            line += _readings(activity.sport, result)
            if activity.device_figures is not None:
                line += _device(activity.device_figures)
            if body_mass is not None:
                line += f"  estimated power {_power(analysis.estimated_power_w, body_mass)}"
        typer.echo(line)
    if failed:
        raise typer.Exit(1)


def _shown(label: str, value: float | None, display: Callable[[float], str]) -> str:
    return "" if value is None else f"  {label} {display(value)}"


def _readings(sport: Sport, summary: Summary) -> str:
    line = _shown("descent", summary.elevation_loss_m, format.metres)
    if sport.cadence_unit:
        cadence = format.cycling_cadence if sport.cadence_unit == "rpm" else format.cadence
        line += _shown("cadence", summary.avg_cadence, cadence)
        line += _shown("max cadence", summary.max_cadence, cadence)
    line += _shown("power", summary.avg_power, format.power)
    line += _shown("max power", summary.max_power, format.power)
    line += _shown("ground contact", summary.avg_ground_contact_time, format.ground_contact)
    line += _shown(
        "vertical oscillation", summary.avg_vertical_oscillation, format.vertical_oscillation
    )
    line += _shown("step length", summary.avg_step_length, format.step_length)
    line += _shown("vertical ratio", summary.avg_vertical_ratio, format.vertical_ratio)
    line += _shown(
        "left contact balance", summary.avg_ground_contact_balance, format.ground_contact_balance
    )
    line += _shown("respiration", summary.avg_respiration_rate, format.respiration_rate)
    line += _shown("temperature", summary.avg_temperature, format.temperature)
    return line


def _device(device: DeviceFigures) -> str:
    readings = (
        _shown("aerobic training effect", device.aerobic_training_effect, format.training_effect)
        + _shown(
            "anaerobic training effect", device.anaerobic_training_effect, format.training_effect
        )
        + _shown("exercise load", device.exercise_load, format.exercise_load)
        + _shown("calories", device.calories_kcal, format.calories)
    )
    return f"  device {readings.lstrip()}" if readings else ""


def _lap_readings(
    sport: Sport, lap: Lap, recording: RecordedRange | None, units: format.Unit
) -> str:
    line = ""
    if lap.intensity:
        line += f"  intensity {lap.intensity}"
    if lap.trigger:
        line += f"  trigger {lap.trigger}"
    if recording:
        summary = recording.summary
        line += _shown("heart rate", summary.avg_heart_rate, format.heart_rate)
        line += _shown("climb", summary.elevation_gain_m, format.metres)
        line += _readings(sport, summary)
        if summary.grade_adjusted_pace_s_per_km is not None:
            adjusted = format.pace(summary.grade_adjusted_pace_s_per_km, units)
            line += f"  grade-adjusted pace est. {adjusted}"
    return line


def _power(watts: float | None, body_mass_kg: float) -> str:
    if watts is None:
        return format.power(None)
    return f"{format.power(watts)} {format.power_per_kg(watts / body_mass_kg)}"


@app.command(
    help="Print the fastest elapsed time and pace (speed for a ride) over standard distances."
)
def efforts(file: File, units: Units = format.Unit.KM) -> None:
    activity = _load(file)
    rows = [
        (
            format.distance_name(distance),
            format.duration(seconds),
            _pace_or_speed(activity, seconds_per_km(seconds, distance), units),
        )
        for distance, seconds in best_efforts(activity).items()
    ]
    width = max((len(time) for _, time, _ in rows), default=0)
    for name, time, pace in rows:
        typer.echo(f"{name:>14}  {time:>{width}}  {pace}")


@app.command(
    "splits",
    help="Print the moving time and pace of each kilometre or mile, "
    "or the moving speed of each 5 km or 5 miles of a ride.",
)
def splits_command(file: File, units: Units = format.Unit.KM) -> None:
    activity = _load(file)
    rows = [
        (
            format.distance(split.distance_m, units),
            format.duration(split.moving_s),
            _pace_or_speed(activity, split.pace_s_per_km, units),
        )
        for split in splits(activity, every_m=split_length_m(activity.sport, units.metres))
    ]
    width = max((len(time) for _, time, _ in rows), default=0)
    digits = max(2, len(str(len(rows))))
    for number, (distance, time, pace) in enumerate(rows, start=1):
        typer.echo(f"{number:>{digits}}  {distance}  {time:>{width}}  {pace}")


@app.command(
    help="Print the distance, elapsed time and pace (speed for a ride) "
    "of each lap, with recorded intensity, trigger and readings."
)
def laps(file: File, units: Units = format.Unit.KM) -> None:
    activity = _load(file)
    rows = [
        (
            format.distance(lap.distance_m, units),
            format.duration(lap.elapsed_s),
            _pace_or_speed(activity, lap.pace_s_per_km, units),
            _lap_readings(activity.sport, lap, recording, units),
        )
        for lap, recording in lap_ranges(activity)
    ]
    distance_width = max((len(distance) for distance, _, _, _ in rows), default=0)
    time_width = max((len(time) for _, time, _, _ in rows), default=0)
    digits = max(2, len(str(len(rows))))
    for number, (distance, time, pace, readings) in enumerate(rows, start=1):
        typer.echo(
            f"{number:>{digits}}  {distance:>{distance_width}}  {time:>{time_width}}  "
            f"{pace}{readings}"
        )


@app.command(help="Print the time spent in each heart-rate zone.")
def zones(
    file: File,
    max_hr: MaxHr,
    thresholds: Annotated[
        str,
        typer.Option(
            help="Zone thresholds as ascending percentages of max heart rate "
            "or heart-rate reserve, as --model says."
        ),
    ] = ",".join(f"{threshold:g}" for threshold in DEFAULT_ZONE_THRESHOLDS),
    model: Annotated[
        ZoneModelChoice,
        typer.Option(
            help="Thresholds as a percentage of max heart rate, "
            "or of heart-rate reserve with --resting-hr."
        ),
    ] = ZoneModelChoice.MAX,
    resting_hr: OptionalRestingHr = None,
) -> None:
    if model is ZoneModelChoice.RESERVE:
        if resting_hr is None:
            raise typer.BadParameter(
                "must be given with --model reserve", param_hint="--resting-hr"
            )
        _require_resting_below_max(resting_hr, max_hr)
    boundaries = zone_boundaries_bpm(
        _thresholds(thresholds), ZONE_MODELS[model], max_hr, resting_hr or 0
    )
    zone_times = analyse(_load(file), zone_boundaries_bpm=boundaries).zones
    if zone_times is None:
        _no_heart_rate(file)
    bounds = format.zone_bounds(boundaries)
    rows = [
        (
            f"Zone {zone.number}",
            format.zone_range(*bounds[zone.number - 1]),
            format.duration(zone.seconds),
            format.zone_share(zone.share),
        )
        for zone in zone_times
    ]
    widths = [max(len(row[column]) for row in rows) for column in range(4)]
    for name, bpm, time, share in rows:
        typer.echo(
            f"{name:<{widths[0]}}  {bpm:<{widths[1]}}  {time:>{widths[2]}}  {share:>{widths[3]}}"
        )


@app.command("trimp", help="Print the Banister TRIMP training load as a whole number.")
def trimp_command(
    file: File,
    max_hr: MaxHr,
    resting_hr: RestingHr,
    female: Annotated[bool, typer.Option(help="Use the female Banister coefficients.")] = False,
) -> None:
    _require_resting_below_max(resting_hr, max_hr)
    coefficients = BANISTER_FEMALE if female else BANISTER_MALE
    score = trimp(_load(file), resting_hr, max_hr, coefficients)
    if score is None:
        _no_heart_rate(file)
    typer.echo(format.trimp(score))


@app.command(help="Write the normalised record stream to .csv or .parquet.")
def export(file: File, output: Annotated[Path, typer.Argument(dir_okay=False)]) -> None:
    records = _load(file).records
    if output.suffix == ".parquet":
        records.write_parquet(output)
    elif output.suffix == ".csv":
        records.write_csv(output)
    else:
        raise typer.BadParameter("output must end in .csv or .parquet", param_hint="OUTPUT")


@app.command(
    "anonymize",
    help="Write a copy with every recorded position moved far away, "
    "and list what may still identify you.",
)
def anonymize_command(file: File, output: Annotated[Path, typer.Argument(dir_okay=False)]) -> None:
    try:
        result = anonymize(file.read_bytes())
    except ActivityFileError as error:
        _fail(file, error)
    try:
        with output.open("xb") as target:
            target.write(result.data)
    except FileExistsError as error:
        raise typer.BadParameter("already exists", param_hint="OUTPUT") from error
    typer.echo(f"Shifted {result.positions} positions to {output}")
    if result.identifying:
        typer.echo(
            f"Still in the file: {', '.join(result.identifying)}. Check them before attaching it."
        )


def _load(path: Path) -> Activity:
    try:
        return load(path)
    except ActivityFileError as error:
        _fail(path, error)


def _fail(path: Path, error: ActivityFileError) -> NoReturn:
    typer.echo(f"{path}: {error}", err=True)
    raise typer.Exit(1) from error


def _no_heart_rate(path: Path) -> NoReturn:
    typer.echo(f"{path}: no heart rate data", err=True)
    raise typer.Exit(1)


def _require_resting_below_max(resting_hr: int, max_hr: int) -> None:
    if resting_hr >= max_hr:
        raise typer.BadParameter("must be below --max-hr", param_hint="--resting-hr")


def _thresholds(value: str) -> list[float]:
    try:
        thresholds = [float(part) for part in value.split(",")]
    except ValueError as error:
        raise typer.BadParameter(
            "must be comma-separated numbers", param_hint="--thresholds"
        ) from error
    if not all(0 < threshold < 100 for threshold in thresholds):
        raise typer.BadParameter("each must be above 0 and below 100", param_hint="--thresholds")
    if any(low >= high for low, high in itertools.pairwise(thresholds)):
        raise typer.BadParameter("must be strictly ascending", param_hint="--thresholds")
    return thresholds
