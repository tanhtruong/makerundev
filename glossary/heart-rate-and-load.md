# Heart rate and training load

**Heart rate** - Beats per minute at the time of a recorded sample. A zero is a dropout, not a measurement, so it counts as no reading.

**Average heart rate** - Heart rate averaged over an activity's moving intervals, each weighted by its duration, so a pause does not pull it down.

**Max heart rate** - The maximum in the athlete’s settings, used to calculate heart-rate reserve and percentage zone starts. Garmin supplies the maximum used for the selected sport.

**Resting heart rate** - The resting rate in the athlete’s settings, used for TRIMP and heart-rate reserve. A daily Garmin reading does not change it.

**Threshold heart rate** - The heart rate at lactate threshold recorded in the athlete’s profile. The app keeps this optional value for reference. It leaves the chosen zone starts and TRIMP unchanged.

**Body mass** - The weight in kilograms used for estimated power. A daily Garmin reading changes it only when the owner imports and saves it.

**Heart-rate zone** - A heart-rate band bounded by user-chosen thresholds. A heart rate equal to a threshold belongs to the higher zone. Thresholds default to 60, 70, 80 and 90 % (the starts of zones 2 to 5). They are percentages of max heart rate or of heart-rate reserve, as the zone model says. A fixed start in bpm overrides that zone’s percentage. A fixed start for zone 1 puts lower readings in a separate band below zone 1.

**Time in zone** - How long an activity's heart rate was in a heart-rate zone: the summed duration of recording intervals whose heart rate falls in it. Its share is that time over the time in all zones.

**Zone model** - How zone thresholds are expressed and turned into heart rates. The app has five zones and two models: `max_hr_percent`, where a zone starts at max × %, and `hr_reserve_percent` (Karvonen), where it starts at resting + (max − resting) × %. Changing the model keeps the thresholds as typed and moves the starts that have no fixed value. In the CLI, `makerundev zones --model max|reserve` picks it; `reserve` needs `--resting-hr`.

**Athlete settings** - The runner's max, resting and optional threshold heart rate, TRIMP coefficients, zone model and thresholds, timezone and body mass, kept by the app. The timezone decides which local day an activity counts toward in training load, and the zone times show in; before it is saved, times show in UTC and say so. Body mass, in kilograms, is optional and feeds estimated power; like heart rate it is one current value, so changing it changes estimated power for every past run.

**TRIMP** - Banister's training impulse: minutes weighted by heart-rate reserve, a single number for how hard a session was. A day's or a week's TRIMP is the sum of its activities'. An activity with no heart rate on any recording interval has none.

**Aerobic decoupling** - How much efficiency (speed per heartbeat) fell from the first half of the moving time to the second, as a percentage. Under 5 % on a long steady run is read as good aerobic endurance. Running activities only, like grade-adjusted pace.

**Training load** - Daily stress numbers (for example TRIMP per day) fed into the fitness/fatigue model.

**Fitness** - 42-day exponentially weighted average of training load, each day's TRIMP (often called CTL).

**Fatigue** - 7-day exponentially weighted average of training load, each day's TRIMP (often called ATL).

**Form** - Fitness minus fatigue at the end of the day, after that day's training (often called TSB, which other tools take before the day's training).

**Aerobic training effect** - The device's rating of how much the activity challenged aerobic fitness, from 0 to 5. makerundev reads it from the FIT session without recalculating it. Ratings can differ between watches.

**Anaerobic training effect** - The device's rating of the effect of short, intense efforts on anaerobic fitness, from 0 to 5. makerundev uses the recorded rating as supplied. A zero is a rating in its own right.

**Exercise load** - The device's own measure of the strain of this activity. It comes from the FIT session. makerundev calculates TRIMP from heart rate and duration and uses TRIMP for daily training load. The two scales can differ, and exercise load can change with the watch or its firmware.

**Calories** - The recording device's estimate of energy used during this activity in kilocalories. makerundev shows the FIT session total as supplied and uses no calorie estimate in training load.
