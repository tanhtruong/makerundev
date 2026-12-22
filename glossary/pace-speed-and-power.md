# Pace, speed and power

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

**Power** - Watts reported by the recording device or a connected power meter at the time of a sample.

**Average power** - Power from a power meter, averaged over the moving intervals like average heart rate. A run without a meter has none, and estimated power is never part of it.

**Maximum power** - The highest single recorded power reading in watts, including readings during stops and at the finish.
