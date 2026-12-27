# makerundev

Parse sports-watch activity files (FIT, GPX, TCX) into one normalised record stream and compute running metrics.

```bash
pip install makerundev
```

```python
from makerundev import load
from makerundev.analysis import analyse
from makerundev.metrics import best_efforts, splits

activity = load("morning.fit")
print(analyse(activity, body_mass_kg=68, max_hr=188, resting_hr=48))
print(best_efforts(activity))
print(splits(activity))
```

```bash
makerundev summary morning.fit
makerundev summary --long morning.fit
makerundev efforts morning.fit
makerundev splits morning.fit
makerundev laps morning.fit
makerundev export morning.fit records.parquet
makerundev anonymize morning.fit shifted.fit
```

`summary --long` includes recorded cadence, power, running dynamics, breathing, temperature, descent and device figures. `laps` shows available readings for each lap alongside its trigger and intensity.

`anonymize` moves every recorded position in a FIT, GPX or TCX file far away and keeps the rest byte for byte. It lists what may still identify you: names, a device serial, coordinates left in the text or extra fields of a GPX or TCX file, and unknown messages and developer fields in a FIT file. Inspect the copy before you share it.

[Python examples and record columns](https://github.com/tanhtruong/makerundev/blob/main/docs/python.md) · [CLI guide](https://github.com/tanhtruong/makerundev/blob/main/docs/cli.md) · [Explore a sample run](https://makerun.dev/#sample)
