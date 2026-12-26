# Analyse a run in Python

Install the library with `pip install makerundev` on Python 3.12 or later. Each example below builds on the previous one. Replace `long-run.fit` with your recording. FIT, GPX and TCX all work, including a gzipped file or a ZIP with one activity.

## Read the recording

```python
from makerundev import load
from makerundev.metrics import best_efforts, grade_adjusted_pace, splits, summarize

activity = load("long-run.fit")
print(activity.records.select("timestamp", "distance", "heart_rate").head())
print(summarize(activity))
print(grade_adjusted_pace(activity))
print(best_efforts(activity))
print(splits(activity)[:3])
```

`activity.records` is a [Polars](https://pola.rs/) DataFrame with one row per sample. Best efforts map distance in metres to elapsed seconds. Grade-adjusted pace is in seconds per kilometre and returns `None` if the data needed to estimate it is missing.

## Supply athlete settings

```python
from makerundev.analysis import analyse

analysis = analyse(
    activity,
    body_mass_kg=68,
    max_hr=188,
    resting_hr=48,
    zone_boundaries_bpm=[113, 132, 150, 169],
)
print(analysis.aerobic_decoupling_percent, analysis.estimated_power_w, analysis.trimp)
print(analysis.zones)
```

These are example inputs. Omit settings you don't know. A missing input can make a result unavailable.

## Calculate training load

Pass the sum of each day's TRIMP as a mapping from date to load. The output has one row per day with load, fitness, fatigue and form.

```python
from datetime import date
from makerundev.metrics import training_load

daily_trimp = {date(2026, 3, 1): 80, date(2026, 3, 3): 115}
print(training_load(daily_trimp))
```

## Record columns

The record stream has the same columns and units whatever the source file.

| Column | Unit |
| --- | --- |
| `timestamp` | UTC |
| `latitude`, `longitude` | degrees |
| `distance`, `altitude` | metres |
| `speed` | m/s |
| `heart_rate` | bpm |
| `cadence` | steps/min, both feet |
| `power` | watts |
| `temperature` | °C |
| `ground_contact_time` | ms |
| `vertical_oscillation` | mm |
| `step_length` | metres |
| `vertical_ratio` | percent |
| `ground_contact_balance` | percent on the left foot |
| `respiration_rate` | breaths/min |
| `stryd_power`, `stryd_form_power`, `stryd_air_power` | watts |
| `stryd_leg_spring_stiffness` | kN/m |
| `stryd_cadence` | steps/min for runs, walks and hikes |
| `stryd_ground_contact_time` | ms |
| `stryd_vertical_oscillation` | mm |
| `stryd_temperature` | °C |
| `stryd_humidity` | percent |

Stryd Connect IQ recordings keep the foot pod's readings in their own columns. When the FIT record lacks power, cadence, ground contact time, vertical oscillation or temperature, the corresponding Stryd reading fills the gap.

[CLI guide](cli.md) · [Metric definitions](../GLOSSARY.md) · [Back to makerundev](../README.md)
