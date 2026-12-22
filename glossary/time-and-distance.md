# Time and distance

**Interval** - The span between two consecutive records. Metrics are computed over intervals, not samples: an interval's duration and distance are the differences between its two records, and its heart rate, cadence and power are those of its first record.

**Recording interval** - An interval no longer than 30 s. A longer gap means the watch was paused or lost signal; it counts toward elapsed time and distance, and nothing else.

**Moving interval** - A recording interval covered at 0.5 m/s or faster.

**Moving time** - The summed duration of moving intervals: stretches between records of up to 30 s, covered at 0.5 m/s or faster.

**Elapsed time** - Last record's time minus first record's time.

**Distance** - How far an activity went: the summed distance of its intervals, from the first record to the last, pauses and gaps included.

**Lap** - A segment the device recorded, by auto-lap or the lap button: its start time, duration (pauses included) and distance, taken as the device reported them and not checked against the record stream. Read from FIT and TCX, and from the laps of a Strava activity; a lap without a start time is dropped. A FIT or TCX lap can also report why it ended (trigger) and whether it was work, recovery or another intensity.

**Timer pause** - The time from a timer stop to the next start in a FIT recording. A final stop ends at the last record. Moving time still comes from the record stream.

**Split** - A fixed length of an activity's distance, 1 km, or 5 km for a ride, counted from the start (1 mi or 5 mi in the CLI with `--units mi`); the last split is whatever distance remains, unless that is under 10 m, which joins the split before it. The time each boundary is crossed is interpolated between records. A split's pace is its moving time per kilometre, so unlike a lap's elapsed pace it leaves pauses out; a ride's split shows moving speed instead.

**Elevation** - Height above sea level in metres as recorded by the device.

**Climb** (elevation gain) - Ascent with altitude noise filtered out: a rise or fall counts only once it reaches 3 m from the last turning point.

**Descent** - Total metres lost in elevation. Like climb, a fall counts once it reaches 3 m from the last turning point.

**Pool length** - One crossing of the pool. The watch records the pool size in metres and the stroke used on each crossing. A rest between lengths adds no distance.

**Swim time** - Time on the timer during active pool lengths. When a length has no timer reading, its elapsed time counts instead. A rest shows its own elapsed time and adds nothing to swim time.

**Swim pace** - Time to swim 100 m at the speed of a length or the whole swim. Divide swim time by the distance of the active lengths in metres and multiply by 100. Without a known pool size there is no pace.

**Stroke count** - The watch's count of strokes during a pool length. The swim total includes every active length and is absent if any count is missing.
