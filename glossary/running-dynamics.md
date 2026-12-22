# Cadence and running dynamics

**Cadence** - Steps per minute, both feet, or pedal revolutions per minute on a ride. FIT, GPX and TCX files store running cadence per foot; the parsers double it.

**Running dynamics** - Ground contact time, vertical oscillation and step length, measured per record by a watch or heart-rate strap with an accelerometer. Read from FIT files as the device recorded them, zeros included; other sources have none.

**Ground contact time** - How long a foot stays on the ground in one step, in milliseconds. FIT calls it stance time.

**Vertical oscillation** - How far the torso moves up and down in one step, recorded in millimetres and shown in centimetres.

**Step length** - The distance from one foot strike to the next, by the other foot, in metres. Speed in m/s is cadence times step length, divided by 60. Garmin Connect labels the same value "stride length"; a stride in the strict sense is two steps.

**Average ground contact time, vertical oscillation and step length** - The running dynamics of an activity's moving intervals, each interval weighted by its duration, like average cadence. A zero is a dropout, not a measurement, so zeros are left out. An activity without running dynamics, or with only zeros, has no average rather than one of zero.

**Vertical ratio** - The device's vertical oscillation as a percentage of step length. A reading of 8% means 8 cm of vertical movement per metre covered.

**Ground contact balance** - The left foot's share of total ground contact time, in percent. At 50% the two feet spend equal time on the ground.

**Respiration rate** - Breaths per minute as reported by the recording device.

**Temperature** - Degrees Celsius at the recording sensor. A watch worn on the wrist can read warmer than the surrounding air.

**Average cadence** - Cadence averaged over moving intervals, weighted by duration. A zero counts. Runs use steps per minute for both feet and rides use revolutions per minute.

**Maximum cadence** - The highest recorded cadence in steps per minute or, on a ride, revolutions per minute. All samples count, including stops and the finish.

**Average vertical ratio** - The duration-weighted mean of the recorded vertical ratios over moving intervals. A zero or missing reading contributes no time.

**Average ground contact balance** - The left foot's average share of contact time over moving intervals, weighted by their duration. Zero and missing samples are left out.

**Average respiration rate** - Breaths per minute averaged over moving intervals, weighted by duration. Zero and missing samples are left out.

**Average temperature** - Temperature in degrees Celsius averaged over moving intervals, weighted by duration. Zero and negative temperatures count.

**Form power** - Stryd's estimate of the power spent moving up and down and side to side while running, in watts.

**Air power** - The part of running power Stryd attributes to overcoming air resistance. The FIT field is recorded in watts.

**Leg spring stiffness** - Stryd's estimate of how strongly the leg resists compression during ground contact, in kilonewtons per metre.

**Humidity** - Relative humidity measured at the Stryd foot pod, as a percentage.

See [Stryd's metric definitions](https://help.stryd.com/en/articles/6879522-stryd-metrics).
