# Glossary

**Activity** - One recorded workout: its sport, start time, source device, name and record stream. Built by `makerundev.load` from a file, or by `Activity.from_rows`.

**Activity name** - The title a runner knows an activity by, such as "Morning Run". Read from a GPX file's first track, or its metadata when the track has none; FIT and TCX files carry none. The app also takes it from Strava and from the Garmin Connect listing. Strava's name wins over any other; a Garmin name wins over the one in the file it downloads; otherwise an activity keeps the first name it was given. Its page and browser tab are titled by it. An activity without a name is listed by its file name, and its page is titled by its sport and start, such as Running on 14 Nov 2026 at 07:30.

**Record stream** - The per-sample telemetry of an activity, a polars DataFrame with the canonical columns and units listed in the README. Every source format is normalised into it; nothing downstream knows which format a file came from.

**Source format** - Where an activity's record stream came from: a file read as `fit`, `gpx` or `tcx`; `strava` for an activity synced from Strava; or `rows` for one built in code with `Activity.from_rows`. A `strava` activity is built from the streams the Strava API returns, so it has no original file and only the channels Strava keeps. Garmin sync imports the original FIT file, so those activities are `fit`.

**Anonymized copy** - A FIT, GPX or TCX file with every position moved by one random rotation of the globe, at least 1000 km from the original, and nothing else changed, so distances and times are the same and a parser bug still reproduces. In a FIT file, positions in messages and fields the FIT profile does not know, and in developer fields, cannot be found and stay where they are. Made by `makerundev anonymize` for bug reports.

**Interval** - The span between two consecutive records. Metrics are computed over intervals, not samples: an interval's duration and distance are the differences between its two records, and its heart rate, cadence and power are those of its first record.

**Recording interval** - An interval no longer than 30 s. A longer gap means the watch was paused or lost signal; it counts toward elapsed time and distance, and nothing else.

**Moving interval** - A recording interval covered at 0.5 m/s or faster.

**Moving time** - The summed duration of moving intervals: stretches between records of up to 30 s, covered at 0.5 m/s or faster.

**Elapsed time** - Last record's time minus first record's time.

**Distance** - How far an activity went: the summed distance of its intervals, from the first record to the last, pauses and gaps included.

**Lap** - A segment the device recorded, by auto-lap or the lap button: its start time, duration (pauses included) and distance, taken as the device reported them and not checked against the record stream. Read from FIT and TCX, and from the laps of a Strava activity; a lap without a start time is dropped.

**Elapsed pace** (lap pace) - A lap's or a best effort's duration per kilometre. Unlike pace, it includes pauses: a lap carries only the duration the device reported, and a best effort is timed by the clock.

**Pace** (moving pace) - Moving time per kilometre.

**Speed** (moving speed) - Distance over moving time, shown in km/h: pace the other way up. A ride shows speed wherever a run shows pace, since cyclists read speed; every other sport shows pace.

**Elapsed speed** (lap speed) - A lap's or a best effort's distance over its duration, pauses included, like elapsed pace. A ride's laps and best efforts show it in place of elapsed pace.

**Pace chart** - The pace line on the activity page: each record's speed averaged over the 30 s centred on it, then shown as pace, so second-to-second GPS noise reads as the pace held. Records under 0.5 m/s have no pace, leave a gap and are left out of their neighbours' averages, so a stop does not slow the pace beside it. A surge shorter than 30 s shows below its peak.

**Speed chart** - A ride's line in place of the pace chart: the same 30 s average, shown as speed in km/h, so faster reads higher. Records under 0.5 m/s have no speed and leave a gap, as on the pace chart.

**Grade-adjusted pace** (GAP) - The flat-ground pace with the same energy cost as a run's moving pace, by the running cost model of Minetti et al. (2002).

Their paper, [Energy cost of walking and running at extreme uphill and downhill slopes](https://doi.org/10.1152/japplphysiol.01177.2001), gives the cost of running per metre at grade `g`:

```text
C(g) = 155.4 g^5 - 30.4 g^4 - 43.3 g^3 + 46.3 g^2 + 19.5 g + 3.6   (J/kg/m)
grade-adjusted pace = moving time / (sum of interval distance * C(g) / C(0)), per kilometre
```

`g` is a moving interval's grade as a ratio, uphill positive: the altitude change across a 60 m window of distance centred on the interval, divided by the window's length, with altitude interpolated between records. Near either end of a stretch of consecutive moving intervals the window shifts to stay inside the stretch, and a stretch shorter than 60 m uses its overall slope, so a window never spans a pause or a recording gap. Grades are clamped to the -45% to +45% range Minetti measured. The window trades noise against detail: a wider one damps GPS altitude noise more but flattens short steep hills.

Defined for running sports only. Unavailable when an activity has no moving intervals or any moving interval lacks altitude at either end.

**Estimated power** - The running power a power meter would report, estimated from speed, grade and body mass, in watts: the average over a run's moving intervals, each weighted by its duration, like average power. It uses the running power model of van Dijk & van Megen, *The Secret of Running* (2017).

The authors describe the model on [TrainingPeaks](https://trainingpeaks.com/blog/running-with-power-what-it-can-tell-us-about-our-human-limits) and [Stryd's blog](https://blog.stryd.com/2019/12/17/the-cost-of-running-up-and-down-hills/):

```text
P       = ECOR(i) · m · v + ½ · ρ · cdA · v³
ECOR(i) = 0.98 + (i / 100) · 9.81 · (45.6 + 1.16 i) / 100   (J/kg/m)
ρ = 1.205 kg/m³, cdA = 0.24 m²
```

`v` is a moving interval's speed in m/s, `m` the runner's body mass in kg and `i` the interval's grade in percent, taken as for grade-adjusted pace. The air term assumes still air and a fixed frontal area, so no height is needed; a treadmill run has no air term, since the runner does not move through the air. Defined for running sports only, and unavailable whenever grade-adjusted pace is. It is a model estimate: never stored as power and never part of average power. Stryd and Garmin each define running power their own way, so a meter's number differs from this one, and from the other meter's.

**Cadence** - Steps per minute, both feet. FIT, GPX and TCX files store running cadence per foot; the parsers double it.

**Running dynamics** - Ground contact time, vertical oscillation and step length, measured per record by a watch or heart-rate strap with an accelerometer. Read from FIT files as the device recorded them, zeros included; other sources have none.

**Ground contact time** - How long a foot stays on the ground in one step, in milliseconds. FIT calls it stance time.

**Vertical oscillation** - How far the torso moves up and down in one step, recorded in millimetres and shown in centimetres.

**Step length** - The distance from one foot strike to the next, by the other foot, in metres. Speed in m/s is cadence times step length, divided by 60. Garmin Connect labels the same value "stride length"; a stride in the strict sense is two steps.

**Average ground contact time, vertical oscillation and step length** - The running dynamics of an activity's moving intervals, each interval weighted by its duration, like average cadence. A zero is a dropout, not a measurement, so zeros are left out. An activity without running dynamics, or with only zeros, has no average rather than one of zero.

**Average heart rate** - Heart rate averaged over an activity's moving intervals, each weighted by its duration, so a pause does not pull it down.

**Average power** - Power from a power meter, averaged over the moving intervals like average heart rate. A run without a meter has none, and estimated power is never part of it.

**Climb** (elevation gain) - Ascent with altitude noise filtered out: a rise or fall counts only once it reaches 3 m from the last turning point.

**Split** - A fixed length of an activity's distance, 1 km, or 5 km for a ride, counted from the start (1 mi or 5 mi in the CLI with `--units mi`); the last split is whatever distance remains, unless that is under 10 m, which joins the split before it. The time each boundary is crossed is interpolated between records. A split's pace is its moving time per kilometre, so unlike a lap's elapsed pace it leaves pauses out; a ride's split shows moving speed instead.

**Best effort** - The fastest elapsed time over a fixed distance anywhere within an activity, interpolated between samples, so a pause inside it counts. Its elapsed pace is that time per kilometre; a ride shows elapsed speed.

**Critical speed** - The speed a runner can hold for a long time without fatigue building rapidly, by the linear distance-time model: the slope of the straight line through the distance and time of maximal efforts lasting 2 to 20 minutes, both ends included, fitted by least squares. Only running and trail running count, as for current VDOT, and an activity the athlete excluded does not count.

Computed in m/s and shown as a pace. Unavailable with fewer than two such efforts of different durations, or when the line gives a speed or D′ that is not positive.

**D′** (D prime) - The distance a runner can cover faster than critical speed before exhaustion, in metres: where the distance-time line of critical speed crosses zero time.

**VDOT** - Jack Daniels' running performance index, from one maximal effort lasting 3 minutes to 5 hours, both ends included, by the oxygen cost model of Daniels & Gilbert (*Oxygen Power*, 1979).

With `v` the effort's speed in m/min and `t` its duration in minutes, the model gives its oxygen cost and the fraction of VO2max a runner can sustain for `t` minutes:

```text
VO2  = -4.60 + 0.182258 v + 0.000104 v²
F    = 0.8 + 0.1894393 e^(-0.012778 t) + 0.2989558 e^(-0.1932605 t)
VDOT = VO2 / F
```

VDOT is the VO2max that would produce the effort at average running economy. A runner with better or worse economy has a different VO2max for the same VDOT, and it is not the VO2max Garmin or other vendors show. `F` exceeds 1 below about 11 minutes, as Daniels' model expects. Unavailable outside the 3-minute to 5-hour window, about the span of Daniels' tables (shorter efforts lean on anaerobic capacity), for an effort too slow to give a positive VDOT, and for a distance that is not positive or not finite or a time that is not a number.

**Current VDOT** - The highest VDOT among the best efforts of the last 6 weeks, shown on the training load page with the effort it came from. The 6 weeks are the 42 local days ending today, in the athlete's timezone or UTC before settings are saved. Only running and trail running count: a treadmill's distance comes from belt or footpod calibration and can inflate an effort. An activity the athlete excluded does not count. Efforts outside VDOT's 3-minute to 5-hour window never count, and on a tie the more recent effort wins.

**Current critical speed** - Critical speed and D′ fitted on the fastest time at each best-effort distance over the same 6 weeks, activities and exclusions as current VDOT, so the 1 km can come from one run and the 3 km from another. Efforts all run at about the same pace, such as those inside one easy run, give no positive D′ and so no current critical speed.

**Stored facts** - What the app keeps on each activity's row so that lists and the training load page need not read every stream: the summary figures, TRIMP, laps, best efforts at the default distances, and running dynamics in the stored stream. One server module writes them, for uploads, Garmin files and Strava activities alike, and recomputes TRIMP when max or resting heart rate changes. Reading an activity never writes. Each row records the parser version its stream was read under and the facts version its facts were worked out under. At start-up, before serving, a row behind the parser version is re-read from its original, replacing its stream, sport, start, device and laps but not its name, file name, exclusion or ids, and its facts are worked out again; a row behind only the facts version is worked out from its stored stream. A change to what a parser reads bumps the parser version; a change to how a fact is computed, the facts version. A row whose original cannot be re-read keeps its stream, any newer column added empty, until the next parser version. Splits, time in zones, aerobic decoupling and estimated power are not stored facts: they are computed from the stream when the activity is opened.

**Sync run** - One pass of a Strava or Garmin sync: activities newer than the newest one synced, then the backfill walking back from where it stopped. Each listed activity is claimed (already here, or matched to a file), imported, or skipped with a reason, and the cursor moves past it. The run ends with one outcome: `up_to_date`, paused by a rate limit (`paused_short` and `paused_daily` for Strava, `paused` with a resume time for Garmin), `rejected` when the provider turns the connection away or it is removed mid-run, `unreachable`, or `failed`.

**Heart-rate zone** - A heart-rate band bounded by user-chosen thresholds. A heart rate equal to a threshold belongs to the higher zone. Thresholds default to 60, 70, 80 and 90 % (the starts of zones 2 to 5). They are percentages of max heart rate or of heart-rate reserve, as the zone model says.

**Time in zone** - How long an activity's heart rate was in a heart-rate zone: the summed duration of recording intervals whose heart rate falls in it. Its share is that time over the time in all zones.

**Zone model** - How zone thresholds are expressed and turned into heart rates. The app has five zones and two models: `max_hr_percent`, where a zone starts at max × %, and `hr_reserve_percent` (Karvonen), where it starts at resting + (max − resting) × %. Changing the model keeps the thresholds as typed and moves their heart rates. In the CLI, `makerundev zones --model max|reserve` picks it; `reserve` needs `--resting-hr`.

**Athlete settings** - The runner's max and resting heart rate, TRIMP coefficients, zone model and thresholds, timezone and body mass, kept by the app. The timezone decides which local day an activity counts toward in training load, and the zone times show in; before it is saved, times show in UTC and say so. Body mass, in kilograms, is optional and feeds estimated power; like heart rate it is one current value, so changing it changes estimated power for every past run.

**TRIMP** - Banister's training impulse: minutes weighted by heart-rate reserve, a single number for how hard a session was. A day's or a week's TRIMP is the sum of its activities'. An activity with no heart rate on any recording interval has none.

**Activity analysis** - The numbers for one activity that depend on the runner: its summary, aerobic decoupling, estimated power, time in each heart-rate zone and TRIMP, from `makerundev.analysis.analyse`. It takes the runner's body mass, max and resting heart rate, zone boundaries in bpm and TRIMP coefficients, each optional. A number is absent when its input is missing (no body mass, no heart rate, no zone boundaries), when the stream has no heart rate on any recording interval, or when it is not defined for the sport. Zones come as numbers only: zone number, seconds and share of the total. Splits, best efforts and laps need no runner input and stay separate calls.

**Aerobic decoupling** - How much efficiency (speed per heartbeat) fell from the first half of the moving time to the second, as a percentage. Under 5 % on a long steady run is read as good aerobic endurance. Running activities only, like grade-adjusted pace.

**Training load** - Daily stress numbers (for example TRIMP per day) fed into the fitness/fatigue model.

**Fitness** - 42-day exponentially weighted average of training load, each day's TRIMP (often called CTL).

**Fatigue** - 7-day exponentially weighted average of training load, each day's TRIMP (often called ATL).

**Form** - Fitness minus fatigue at the end of the day, after that day's training (often called TSB, which other tools take before the day's training).

## Precision

Every figure the app or the CLI shows goes through one formatter per row below, `makerundev.format` in Python and `apps/web/src/lib/format.ts` in the app, and reads the same in both. A figure rounds half to even on its decimal value: the shortest decimal that reads back as the stored number, so a 225 m lap is 0.225 km and shows as 0.22 km, and a 1015 m lap shows as 1.02 km. A missing value shows as "-", with no unit. The header unit is what a column of the figure names once in its header; the example is how the figure reads on its own, beside its unit.

Chart axis ticks are scale marks, not figures, and go through none of these formatters: they fall on round values and show only the decimals their step needs, such as 0.5 below a kilometre and 2 above it, with the unit named once in the chart's caption.

| Formatter | Shows | Header unit | Example | Precision | Sign |
| --- | --- | --- | --- | --- | --- |
| `distance` | distance, split and lap distance | km | 8.35 km | 2 decimals; mi in the CLI with `--units mi` | none |
| `duration` | moving, elapsed, best effort and zone time | none | 1:02:33 | whole seconds, m:ss under an hour, h:mm:ss from an hour | none |
| `pace` | pace, grade-adjusted pace, critical speed, split, lap and best effort pace | min/km | 5:45 /km | whole seconds per km, as `duration`; per mile in the CLI with `--units mi` | none |
| `speed` | speed, split speed, elapsed speed | km/h | 29.5 km/h | 1 decimal of the decimal speed in m/s times 3.6 exactly, so 7.125 m/s is 25.65 km/h and shows as 25.6 km/h; mph in the CLI with `--units mi` | none |
| `heart_rate` | heart rate, zone starts | bpm | 152 bpm | whole bpm | none |
| `metres` | climb, elevation, D′ | m | 151 m | whole metres | none |
| `trimp` | TRIMP of an activity, a day or a week | none | 87 | whole number | none |
| `training_load` | fitness, fatigue | TRIMP/day | 42 | whole number | none |
| `form` | form | TRIMP/day | +11 | the shown fitness minus the shown fatigue | + above zero, - below, none at zero |
| `decoupling` | aerobic decoupling | % | +4.8% | 1 decimal | + above zero, - below, none at zero ("0.0%") |
| `power` | power, estimated power | W | 250 W | whole watts | none |
| `power_per_kg` | power and estimated power per kilogram of body mass | W/kg | 3.57 W/kg | 2 decimals | none |
| `ground_contact` | ground contact time | ms | 245 ms | whole milliseconds | none |
| `vertical_oscillation` | vertical oscillation | cm | 8.5 cm | 1 decimal, from millimetres | none |
| `step_length` | step length | m | 1.12 m | 2 decimals | none |
| `vdot` | VDOT | none | 52.2 | 1 decimal | none |
| `zone_share` | share of time in a heart-rate zone | % | 42% | whole percent | none |
| `distance_name` | best-effort distances | none | Half marathon | its name, a whole number of miles, or up to 6 significant digits in m below 1 km and km from 1 km | none |
| `zone_range` | the heart rates a zone covers | none | 114-132 bpm | whole bpm, both ends included; "up to" the top of the lowest zone, "and up" from the start of the highest | none |
| `sport` | an activity's sport | none | Treadmill | its short name, as the activity list and the CLI show it | none |
