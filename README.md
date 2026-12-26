<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/icon-dark-256.png">
  <img alt="makerundev logo: an orange runner over a track and a pace line" src="docs/images/icon-light-256.png" width="72">
</picture>

# makerundev

[![CI](https://github.com/tanhtruong/makerundev/actions/workflows/ci.yml/badge.svg)](https://github.com/tanhtruong/makerundev/actions/workflows/ci.yml)
[![PyPI](https://img.shields.io/pypi/v/makerundev)](https://pypi.org/project/makerundev/)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-blue)](pyproject.toml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**Your runs, on your own server. See how every number is calculated.**

makerundev is an open-source training log for runners. Import FIT, GPX and TCX files, or sync from Garmin Connect and Strava. Keep your recordings on your own disk and explore them in the web app, from the command line or in Python.

[**Try the read-only demo**](https://demo.makerun.dev/) to explore 200 simulated activities, from interval sessions to a half marathon.

[Explore a sample run](https://makerun.dev/#sample) · [Download the workout](https://makerun.dev/assets/intervals-6x800.tcx.gz) · [Run locally](#run-your-own-dashboard) · [Python and CLI](#using-the-library) · [Contribute](#contributing)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/activity-dark.jpg">
  <img alt="Activity log beside a generated interval run with six hard efforts on the pace chart and a breakdown of the kilometre splits" src="docs/images/activity-light.jpg">
</picture>

**How can a 4:13 split hide a 3:56 kilometre?** Switch from **Splits** to **Best efforts** in the [sample session](https://makerun.dev/#sample). Each full split starts at a kilometre marker. In the downloadable workout, the [fastest kilometre](https://makerun.dev/fastest-kilometre.html) starts 443 metres past the second marker and takes 17 seconds less than the fastest full split.

<details>
<summary>Watch an eight-second tour of the dashboard, splits, best efforts and training load</summary>

![The dashboard opens a recent interval session, switches from splits to best efforts, then shows training load over six months](https://github.com/tanhtruong/makerundev/blob/075336ea18dc47af1d03facba39253805e0a9834/docs/first-run/makerundev-tour.gif?raw=true)

</details>

## Run your own dashboard

Start the published app with [uv](https://docs.astral.sh/uv/getting-started/installation/).

```bash
uvx makerundev-server
```

Or use Docker with a persistent volume.

```bash
docker run --name makerundev -p 127.0.0.1:8000:8000 -v makerundev-data:/data ghcr.io/tanhtruong/makerundev-server
```

Open [127.0.0.1:8000](http://127.0.0.1:8000), choose **Import** and select a recording. With uv, the database and files live in `data/` under the directory you started in. The app has no login. Keep it on localhost or use a reverse proxy with authentication. [Configuration and backups](apps/server/README.md#configuration)

**Pre-alpha.** The tour and guides follow `main`. Check the [latest release](https://github.com/tanhtruong/makerundev/releases/latest) for what ships on PyPI and in Docker. Back up your data directory before upgrading.

<a name="what-it-measures"></a>

## What you can learn from a run

| Question | Where to look |
| --- | --- |
| How does this week compare with last week? | [Dashboard](docs/training-log.md#review-a-week) compares the same weekdays and tracks eight weeks of progress. |
| Did I fade during the last repeat? | [Activities](docs/training-log.md#inspect-a-run) lines up laps, splits, pace and heart rate. |
| How much did that hill slow me down? | Compare recorded pace with [estimated grade-adjusted pace](glossary/pace-speed-and-power.md). |
| How is my training adding up? | [Training load](glossary/heart-rate-and-load.md) shows fitness, fatigue and form from daily TRIMP. |
| Where did I run? | See the route by itself or choose a [map source](docs/map.md), including local tiles. |
| What can I share without posting my route? | [Studio](docs/studio.md) exports slides and video locally, with GPS and heart rate omitted by default. |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/load-dark.jpg">
  <img alt="Training load for six months of generated runs, with fitness and fatigue above the daily form chart" src="docs/images/load-light.jpg">
</picture>

## Why makerundev

- **Keep the recordings.** The app stores original activity files alongside a SQLite database on your disk. Import works offline. Sync and remote map tiles are opt-in.
- **Check the numbers.** Look up a metric in the [searchable guide](https://makerun.dev/guides.html) or read the [glossary](GLOSSARY.md) here on GitHub. The app labels estimates, and the [changelog](CHANGELOG.md) explains changes to past results.
- **Build on the same data.** The web app, [JSON API](apps/server/README.md#routes) and CLI use the same Python library. Every source becomes a Polars DataFrame with the same columns and units.

<a name="try-it-in-30-seconds"></a>

## Using the library

Run `uvx makerundev summary run.fit` to inspect a file or `uvx makerundev export run.fit run.parquet` to take the samples into a notebook. The [CLI guide](docs/cli.md) covers splits, laps, zones, miles, file sharing and CSV export.

On Python 3.12 or later, install with `pip install makerundev`. Run this in the folder containing the [sample workout](https://makerun.dev/assets/intervals-6x800.tcx.gz) to reproduce the **3:56** kilometre. You can also use your own file.

```python
from makerundev import load
from makerundev.metrics import best_efforts

run = load("intervals-6x800.tcx.gz")
seconds = best_efforts(run).get(1000)
if seconds is not None:
    minutes, remainder = divmod(round(seconds), 60)
    print(f"Fastest kilometre in {minutes}:{remainder:02d}")
else:
    print("No complete kilometre recorded.")
```

[Python examples and record columns](docs/python.md) · [Metric definitions](GLOSSARY.md) · [API conventions](docs/api.md)

## Documentation

<a name="sync-from-strava"></a>
<a name="sync-from-garmin-connect"></a>
<a name="show-the-route-on-a-map"></a>
<a name="getting-your-data-out-of-your-watch"></a>

- [Set up the training log](docs/training-log.md) and [export files from your watch](docs/training-log.md#getting-your-data-out-of-your-watch).
- [Sync from Strava](docs/training-log.md#sync-from-strava) or [Garmin Connect](docs/training-log.md#sync-from-garmin-connect).
- [Choose a map source](docs/map.md) or [create a post in Studio](docs/studio.md).
- [Run the server](apps/server/README.md), [build the web app](docs/frontend.md) or [publish the project website](deploy/landing/README.md).

## Roadmap

The [roadmap board](https://github.com/users/tanhtruong/projects/7) tracks planned releases and work in progress. See [getting started](https://github.com/tanhtruong/makerundev/milestone/13) for ways to help runners try their first import. The [v1 scope](docs/v1-spec.md) and [architecture decisions](docs/adr) explain the project's boundaries.

## Contributing

[Find a first issue](https://github.com/tanhtruong/makerundev/issues?q=is%3Aissue%20is%3Aopen%20no%3Aassignee%20label%3A%22good%20first%20issue%22) · [Ask a question](https://github.com/tanhtruong/makerundev/discussions) · [Report a problem](https://github.com/tanhtruong/makerundev/issues/new/choose) · [Contribution guide](CONTRIBUTING.md)

A watch model, firmware version and export path can help reproduce a parsing problem. You can report one without sharing your run or GPS track.

## License

[Apache-2.0](LICENSE)
