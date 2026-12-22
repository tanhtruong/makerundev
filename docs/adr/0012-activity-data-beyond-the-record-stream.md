# 12. What an activity holds beyond its record stream

Date: 2026-12-07

## Status

Accepted

## Context

An activity is a record stream ([ADR 3](0003-polars-record-stream.md)) with a sport, a start time, a device name and laps of three fields. Metrics read the stream and never branch on the source format.

A FIT file says more than its records, and the parser skips it:

- `event` messages say when the timer was stopped and started again.
- A `lap` says why it ended (`lap_trigger`) and what it was for (`intensity`).
- `device_info` names each connected sensor and its battery.
- `workout` and `workout_step` hold the structured workout that was followed.
- The `session` holds figures the device worked out itself: training effect, a load figure, calories.
- `hrv` holds beat-to-beat intervals.

None of it is a value per record, so none of it fits a stream column, and 0.11.0 wants most of it on the activity page.

Checked on 2026-12-07, against the FIT profile that `fitdecode` bundles unless said otherwise:

- `lap_trigger` is one of manual, time, distance, four position kinds, session end and fitness equipment. `intensity` is one of active, rest, warmup, cooldown, recovery, interval and other.
- The session defines `total_training_effect`, `total_anaerobic_training_effect`, `training_load_peak` and `total_calories`. It defines no recovery time, and no stamina anywhere. Performance condition exists only as an event type.
- A workout step's duration is a time, a distance, open, or one of the repeat kinds; its target is speed, heart rate, cadence, power or open, among others.
- TCX is the one other format with any of this. Its [schema](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd), read the same day, requires on every lap an `Intensity` (`Active` or `Resting`) and a `TriggerMethod` (`Manual`, `Distance`, `Location`, `Time` or `HeartRate`). The TCX parser reads neither today.

No real watch file was at hand. Which of these fields a current watch fills is unverified.

Three shapes were weighed:

- **A bag of named values on the activity.** Anything the file holds goes in without a model change. Nothing downstream can rely on a key, a unit or a type, and FIT's names become the app's.
- **A second table beside the stream**, one row per event of any kind. It fits pauses, and bends sensors, workout steps and session figures into rows they are not.
- **Typed fields on the activity.** Each kind of data gets the shape it has. A new kind is a model change, a parser bump and a migration.

And three places to keep them in the server: parsed from the original when the activity is opened, which costs a full FIT parse per page view and makes a read depend on the parser; a JSON file beside the stream, which is a second thing to keep in step with the row; or on the row, where laps already are.

## Decision

- **The data beyond the stream is typed fields on `Activity`**, in `makerundev.model`, named for what they are and not for FIT's messages. A parser fills what its format carries and leaves the rest empty. Canonical units apply: seconds, metres, m/s, bpm, steps/min, watts, and kilocalories for energy.
- **Pauses.** `Activity.pauses` is a tuple of `Pause(start_time, end_time)`, from each timer stop and the start that follows it. A stop with no later start ends at the last record. Pauses are what the device says happened; they are shown, and no metric reads them.
- **Moving time keeps its definition**: stretches between records of up to 30 s covered at 0.5 m/s or faster, the same for every format. It is not replaced by elapsed time less pauses.
- **A lap gains `trigger` and `intensity`**, as two enums of the model's own:
  - `LapTrigger`: `manual`, `distance`, `time`, `position`, `heart_rate`, `end` (the activity ended) and `other`.
  - `LapIntensity`: `active`, `rest`, `warmup`, `cooldown`, `recovery` and `other`.

  FIT's and TCX's values map onto these; a value with no counterpart is `other`, and a lap whose file says nothing has none. FIT's `interval` is `active`.
- **A lap's figures are computed from the stream**, over the records between its start and its end. The averages the device wrote on the lap are not read, so a lap means the same for every format and can be checked against the stream.
- **Sensors.** `Activity.sensors` is a tuple of `Sensor(kind, name, battery)`: what it measures (`heart_rate`, `footpod`, `power`, `speed_cadence` and so on), a display name built as the device name is, and the last battery status the file gives. One sensor appears once however often the file repeats it. The recording device itself stays `Activity.device` and is not a sensor. Serial numbers and ANT ids are not read into the model.
- **The workout.** `Activity.workout` is a `Workout(name, steps)` or nothing. A step has an intensity (the lap's enum), an end condition (a time, a distance, or open until the lap button) and an optional target range in one canonical unit. A repeat is a step that holds its steps and a count. A step whose end condition or target the model has no shape for keeps its place with that part empty, never dropped, so the step count matches the watch.
- **Device figures.** `Activity.device_figures` holds what the recording device computed for the whole activity, each absent when the file lacks it:
  - `aerobic_training_effect` and `anaerobic_training_effect`, 0 to 5, no unit.
  - `exercise_load`, the device's own load figure for the activity.
  - `calories_kcal`.

  They are named as the device's, in the model, the API, the glossary and on the page, where they sit in a group of their own. The load figure is called exercise load and never training load, which is makerundev's term for daily TRIMP. No makerundev metric reads a device figure, and none is replaced by one.
- **The server stores all of it on the activity row**, as stored facts under [ADR 10](0010-stored-facts-catch-up-at-start-up.md): pauses, sensors and the workout as JSON columns beside laps, lap trigger and intensity inside the laps column, and each device figure in a numeric column of its own, so a list can sort by it and a chart across activities can read it without opening a stream. `facts.py` is the only writer. Opening an activity never parses its original.
- **Rows already stored get the data through the parser version of ADR 13**, which re-reads each original once.
- **Left out, each for its reason:**
  - **Beat-to-beat intervals.** No figure is planned from them. The originals are kept, so they can be read the day one is.
  - **Recovery time, stamina, performance condition.** The profile gives the parser no field to read; guessing at undocumented ones is not parsing.
  - **Garmin's VO2 max.** It is not reliably in the file; it belongs with the daily figures of the Personal API.
  - **Multiple sessions within a FIT file.** Multi-file downloads use one row per leg (ADR 7). A single stream containing multiple sports is still outside this decision.

### Connect IQ developer fields

Use named numeric columns for verified vendor fields. The [FR955 recording with Stryd](https://github.com/GoldenCheetah/GoldenCheetah/blob/master/test/roundtrip/Fr955v19.28andStryd.fit) has nine record fields. The application id identifies Stryd. The developer index is local to the file. Field number, name, unit and base type must match the sample. The test builds these definitions at a different index.

The foot pod and watch can disagree. Keep the Stryd columns alongside the native readings, convert centimetres to millimetres and double the foot pod’s cadence to count both feet on runs, walks and hikes. Its cadence never stands in for pedal revolutions. Only a missing native reading takes its value from Stryd. A generic dictionary would leave every consumer to resolve units and colliding field names. Other apps' fields remain in the original file until a sample establishes their meaning.

### Pool swimming

Keep a pool swim's lengths in order alongside the stream, including rests. The [Garmin pool sample](https://github.com/GoldenCheetah/GoldenCheetah/blob/master/test/swims/GarminSwimExample.fit) has 95 active lengths and eight rests. The first record is already 25 m into the swim. Include the start at zero metres and fill missing distance at each wall from the pool size. Interpolate missing distances between crossings and hold distance steady during rests. Keep any sensor readings at those times.

Use the active lengths for swim time, stroke count and pace per 100 m. Intervals between records can exceed the 30 s limit for moving time even during a continuous length. Keep pool-specific figures off [open water](https://github.com/GoldenCheetah/GoldenCheetah/blob/master/test/swims/Garmin920openwater.fit) activities. Swimming adds no running performance estimates.

## Consequences

- An interval session reads as one: laps say which were work and which recovery, the planned workout sits beside what was run, and the page can say whether heart rate came from a strap.
- GPX and Strava activities have none of this. TCX can have lap trigger and intensity once its parser reads them. Every page and command has to show an activity with all of it absent.
- Pauses and moving time come from different evidence and will disagree: elapsed time less the pauses is not moving time, on any activity with a slow stretch or a pause the watch took on its own. The page shows pauses as events on the charts, not as a total beside moving time.
- The device's figures appear next to makerundev's own for the same thing: training effect and exercise load beside TRIMP, calories beside nothing. They will not agree, and the glossary entry of each says whose it is and that it is taken as given, unchecked.
- A device figure is whatever that device's firmware meant by it. Two watches, or one watch across updates, may not be comparable, and a trend of one says so.
- A new kind of data costs a model field, a parser bump and a migration. That is the price of every reader knowing its type.
- The activity row grows by four JSON columns and four numeric ones.
- Which FIT field each device figure is read from, and whether current watches fill it, is checked against a real file before the parser reads it. One that cannot be confirmed is left out by the rule above.
- The anonymizer is not changed by this decision: what an anonymized copy still holds is what it holds today.
