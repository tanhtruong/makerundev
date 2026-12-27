# Analyse a recording from the command line

With [uv](https://docs.astral.sh/uv/), point makerundev at a folder of FIT recordings. Replace the path with one on your machine.

```bash
uvx makerundev summary ~/Downloads/*.fit
```

```text
2026-10-11-long.fit  2026-10-11 05:30 UTC  Run  17.64 km  1:30:55  5:09 /km  152 bpm  151 m
2026-10-13-intervals.fit  2026-10-13 05:30 UTC  Run  13.46 km  1:00:55  4:31 /km  153 bpm  121 m
2026-10-15-tempo.fit  2026-10-15 05:30 UTC  Run  14.49 km  1:04:55  4:29 /km  157 bpm  121 m
```

Add `--long` for grade-adjusted pace and aerobic decoupling. Each line also includes the available descent, average and maximum cadence and power, running dynamics, respiration rate and temperature. Device training effects, exercise load and calories appear when recorded.

```text
2025-07-12-long-run.fit  2025-07-12 06:30 UTC  Run  17.17 km  1:37:00  5:39 /km  145 bpm  42 m  grade-adjusted pace est. 5:38 /km  aerobic decoupling +4.4%  descent 34 m
```

Include your body mass in kilograms to [estimate running power](../glossary/pace-speed-and-power.md) from speed, grade and body mass.

```bash
uvx makerundev summary --long --body-mass 70 2025-07-12-long-run.fit
```

```text
2025-07-12-long-run.fit  2025-07-12 06:30 UTC  Run  17.17 km  1:37:00  5:39 /km  145 bpm  42 m  grade-adjusted pace est. 5:38 /km  aerobic decoupling +4.4%  descent 34 m  estimated power 207 W 2.95 W/kg
```

Prefer miles? Pass `--units mi` to `summary`, `splits`, `laps` or `efforts`, or set `MAKERUNDEV_UNITS=mi` once.

```text
2026-10-11-long.fit  2026-10-11 05:30 UTC  Run  10.96 mi  1:30:55  8:18 /mi  152 bpm  151 m
```

## Best efforts, splits and laps

Find the best efforts hiding inside a run.

```bash
uvx makerundev efforts race.fit
```

```text
         400 m     1:34  3:55 /km
          1 km     3:56  3:56 /km
        1 mile     6:21  3:57 /km
          3 km    11:52  3:57 /km
          5 km    19:53  3:59 /km
         10 km    39:48  3:59 /km
 Half marathon  1:24:04  3:59 /km
```

See the moving time and pace of every kilometre with `uvx makerundev splits race.fit`, or of every mile with `uvx makerundev splits --units mi race.fit`.

Run `uvx makerundev laps race.fit` to see each recorded lap's distance, elapsed time, pace or speed, intensity and trigger. Each row includes the available heart rate, climb, descent, cadence, power, running dynamics, respiration rate, temperature and grade-adjusted pace from the lap's records.

## Heart-rate zones and training load

Calculate time in each zone from your maximum heart rate. The default zone boundaries are 60, 70, 80 and 90 % of it. Set `--thresholds` to change them or pass `--model reserve --resting-hr 50` to use your heart-rate reserve.

```bash
uvx makerundev zones race.fit --max-hr 190
```

For Banister TRIMP training load as a whole number, supply your maximum and resting heart rate. Use `--female` for the female coefficients.

```bash
uvx makerundev trimp race.fit --max-hr 190 --resting-hr 50
```

## Export the record stream

Choose a Parquet or CSV filename for the normalised record stream.

```bash
uvx makerundev export race.fit race.parquet
uvx makerundev export race.fit race.csv
```

## Sharing a file

You can report a problem without sharing the recording. If you choose to attach one, shift the recognised positions in a copy first. Distances, times and heart rate are preserved.

```bash
uvx makerundev anonymize run.fit shifted.fit
```

Read the warnings and inspect the output before sharing. Names, device serials and coordinates in unrecognised fields can still identify you. For GPX and TCX files the command flags coordinates near the recording that it left in text, comments or extra fields. For FIT files it flags unknown messages, unknown fields and developer fields.

Prefer pip? `pip install makerundev` gives you the same `makerundev` command and the library.

[Python examples](python.md) · [Back to makerundev](../README.md)
