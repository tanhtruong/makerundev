# Precision

Every figure the app or the CLI shows goes through one formatter per row below, `makerundev.format` in Python and `apps/web/src/lib/format.ts` in the app, and reads the same in both. A figure rounds half to even on its decimal value: the shortest decimal that reads back as the stored number, so a 225 m lap is 0.225 km and shows as 0.22 km, and a 1015 m lap shows as 1.02 km. A missing value shows as "-", with no unit. The header unit is what a column of the figure names once in its header; the example is how the figure reads on its own, beside its unit.

Settings shows the exact input in the Garmin comparison so a runner can confirm every digit before saving. Weight in charts still uses the precision below.

Chart axis ticks are scale marks, not figures, and go through none of these formatters: they fall on round values and show only the decimals their step needs, such as 0.5 below a kilometre and 2 above it, with the unit named once in the chart's caption.

| Formatter | Shows | Header unit | Example | Precision | Sign |
| --- | --- | --- | --- | --- | --- |
| `distance` | distance, split and lap distance | km | 8.35 km | 2 decimals; mi in the CLI with `--units mi` | none |
| `duration` | moving, elapsed, best effort and zone time | none | 1:02:33 | whole seconds, m:ss under an hour, h:mm:ss from an hour | none |
| `swim_pace` | swim pace | min/100 m | 1:34 /100 m | whole seconds per 100 m, as `duration` | none |
| `hrv` | overnight HRV | ms | 68 ms | whole milliseconds | none |
| `health_score` | Body Battery, stress | none | 64 | whole points | none |
| `vo2_max` | Garmin VO2 max | mL/kg/min | 52.3 mL/kg/min | 1 decimal | none |
| `weight` | Garmin weight | kg | 68.2 kg | 1 decimal | none |
| `pace` | pace, grade-adjusted pace, critical speed, split, lap and best effort pace | min/km | 5:45 /km | whole seconds per km, as `duration`; per mile in the CLI with `--units mi` | none |
| `speed` | speed, split speed, elapsed speed | km/h | 29.5 km/h | 1 decimal of the decimal speed in m/s times 3.6 exactly, so 7.125 m/s is 25.65 km/h and shows as 25.6 km/h; mph in the CLI with `--units mi` | none |
| `heart_rate` | heart rate, zone starts | bpm | 152 bpm | whole bpm | none |
| `metres` | climb, descent, elevation, D′ | m | 151 m | whole metres | none |
| `trimp` | TRIMP of an activity, a day or a week | none | 87 | whole number | none |
| `training_load` | fitness, fatigue | TRIMP/day | 42 | whole number | none |
| `form` | form | TRIMP/day | +11 | the shown fitness minus the shown fatigue | + above zero, - below, none at zero |
| `decoupling` | aerobic decoupling | % | +4.8% | 1 decimal | + above zero, - below, none at zero ("0.0%") |
| `power` | average power, maximum power, estimated power | W | 250 W | whole watts | none |
| `power_per_kg` | power and estimated power per kilogram of body mass | W/kg | 3.57 W/kg | 2 decimals | none |
| `ground_contact` | ground contact time | ms | 245 ms | whole milliseconds | none |
| `vertical_oscillation` | vertical oscillation | cm | 8.5 cm | 1 decimal, from millimetres | none |
| `step_length` | step length | m | 1.12 m | 2 decimals | none |
| `vertical_ratio` | vertical ratio and its average | % | 8.2% | 1 decimal | none |
| `ground_contact_balance` | ground contact balance on the left and its average | % | 49.8% | 1 decimal | none |
| `respiration_rate` | respiration rate and its average | breaths/min | 27.5 breaths/min | 1 decimal | none |
| `leg_spring_stiffness` | leg spring stiffness | kN/m | 10.2 kN/m | 1 decimal | none |
| `humidity` | relative humidity | % | 72% | whole percentage points | none |
| `temperature` | temperature and average temperature | °C | 18.5 °C | 1 decimal | none |
| `cadence` | running and walking cadence, average and maximum | steps/min | 172 steps/min | whole steps per minute | none |
| `cycling_cadence` | cycling cadence, average and maximum | rpm | 84 rpm | whole revolutions per minute | none |
| `training_effect` | device aerobic and anaerobic training effects | none | 3.7 | 1 decimal | none |
| `exercise_load` | device exercise load | none | 84 | whole number | none |
| `calories` | device calories | kcal | 317 kcal | whole kilocalories | none |
| `vdot` | VDOT | none | 52.2 | 1 decimal | none |
| `zone_share` | share of time in a heart-rate zone | % | 42% | whole percent | none |
| `distance_name` | best-effort distances | none | Half marathon | its name, a whole number of miles, or up to 6 significant digits in m below 1 km and km from 1 km | none |
| `zone_range` | the heart rates a zone covers | none | 114-132 bpm | whole bpm, both ends included; "up to" the top of the lowest zone, "and up" from the start of the highest | none |
| `sport` | an activity's sport | none | Treadmill | its short name, as the activity list and the CLI show it | none |
