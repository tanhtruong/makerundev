# Best efforts and performance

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
