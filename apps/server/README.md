# makerundev-server

A self-hosted web app for your running data, built on the [`makerundev`](https://pypi.org/project/makerundev/) library. Import FIT, GPX and TCX files, browse your activities and see pace, heart-rate and elevation charts, time in heart-rate zones and training load. Everything stays on your machine: there are no accounts, no external services and no CDN assets.

## Run it

With [uv](https://docs.astral.sh/uv/), straight from PyPI:

```bash
uvx makerundev-server
```

Then open http://127.0.0.1:8000. The database and your files are kept in `data/` under the folder you start it from, so start it from the same folder next time or set `MAKERUNDEV_DATA_DIR`. `pip install makerundev-server` installs the same `makerundev-server` command.

With Docker, from the image published with each release:

```bash
docker run --name makerundev -p 127.0.0.1:8000:8000 -v makerundev-data:/data ghcr.io/tanhtruong/makerundev-server
```

From a clone of the repository, to work on it:

```bash
uv sync
uv run makerundev-server
```

The React pages, the activity list for now, need the web app built once with `make sync-web` and `make build-web`, which need Node and pnpm; until then they say so, and the other pages work. `docker compose up` in the clone builds the image, web app included, from the checkout instead.

## Configuration

| Variable | Default | What it does |
| --- | --- | --- |
| `MAKERUNDEV_DATA_DIR` | `./data` (`/data` in the image) | Where the database and imported files are kept |
| `MAKERUNDEV_HOST` | `127.0.0.1` (`0.0.0.0` in the image) | Address to listen on |
| `MAKERUNDEV_PORT` | `8000` | Port to listen on |
| `MAKERUNDEV_STRAVA_CLIENT_ID` | unset | Client id of your own Strava API application; enables [Strava sync](#strava-sync) |
| `MAKERUNDEV_STRAVA_CLIENT_SECRET` | unset | Its client secret |

The project was called pacelab up to 0.2.0. `PACELAB_DATA_DIR`, `PACELAB_HOST` and `PACELAB_PORT` are still read when the `MAKERUNDEV_` variable is not set. The image sets all three `MAKERUNDEV_` variables, so override those there.

There is no login. Keep the app on `127.0.0.1` or behind a reverse proxy that adds authentication; the bundled `compose.yml` only publishes the port on localhost.

So that another website cannot make your browser change anything here, every request other than `GET`, `HEAD` and `OPTIONS` is refused with 403 when the browser marks it as coming from another site (`Sec-Fetch-Site` other than `same-origin` or `none`), or, from a browser that does not send that header, when its `Origin` names a different host and port than the request's `Host`. A request with neither header, such as one from curl or a script, goes through. Behind a reverse proxy, make sure it passes the original `Host` header.

## Data

The data directory holds:

- `makerundev.db` - a SQLite database with one row per activity and its summary, your athlete settings and map tile source, and your Strava tokens, Garmin key and sync progress once connected. A data directory created under the old name keeps its `pacelab.db`, which is used as it is. The app upgrades it to the latest schema on startup, so a newer version can open an older data directory, but not the other way round. After an upgrade that changes how a stored fact is worked out, the first start reads every activity's stream once before it serves.
- `originals/` - each imported file as uploaded (for a ZIP, the file inside), named by its SHA-256, and each synced Strava activity's summary, laps and streams as gzipped JSON, named `strava-<id>`
- `streams/` - the normalised record stream of each activity as Parquet
- any `.pmtiles` map tile file you put there yourself, which **Settings → Map** offers as a local tile file ([docs/map.md](https://github.com/tanhtruong/makerundev/blob/main/docs/map.md))

Importing the same file twice is detected by its hash and skipped. Uploads are capped at 64 MB per file. To back up, copy the whole directory; with Docker, `docker cp makerundev:/data ./makerundev-backup` (`docker compose cp` from a clone).

## Strava sync

Create a Strava API application under [Settings → My API Application](https://www.strava.com/settings/api), set its **Authorization Callback Domain** to the host you open the app on (`127.0.0.1` and `localhost` are always allowed by Strava), and start the app with `MAKERUNDEV_STRAVA_CLIENT_ID` and `MAKERUNDEV_STRAVA_CLIENT_SECRET`. The **Strava** page then offers **Connect with Strava** and **Sync now**. Behind a reverse proxy, make sure it passes the original host and scheme, because the OAuth redirect address is built from the request.

- **What a sync does.** It fetches activities newer than the newest one synced, then continues back through your history, newest first, with one request per activity for its streams. It runs in the background; the page refreshes while it does.
- **Rate limits.** Strava allows a new application 100 read requests per 15 minutes and 1,000 per day. Each activity takes two, its streams and its details with the laps. A sync stops before either limit runs out and the next one continues where it stopped.
- **Laps.** Each activity comes with the laps your watch recorded. Activities synced before laps were get theirs over the next syncs, after what is new and the backfill.
- **Files win.** A Strava activity is matched to one you imported from a file by the Strava id in a bulk-export filename, or by starting within 60 s and covering the same distance within 5% or 200 m, whichever is larger. The file's data is kept and gains a "View on Strava" link. Importing the file after a sync replaces the synced stream.
- **What is not synced.** Activities without streams, such as manual entries, are listed on the page and not tried again. The device name is not read. Edits and deletions made on Strava after an activity was synced are not picked up.
- **Disconnect.** Revokes the app's access and deletes the tokens and every activity that came only from Strava. Activities matched to a file stay.
- **Tokens.** They are stored unencrypted in the database in your data directory, and nowhere else.

## Garmin sync

Create a Personal API key in Garmin Connect on the web under **Settings → Personal API Key**, open the **Garmin** page and paste it. Saving exchanges the key for a 24-hour token at once, so a mistyped or expired key is turned away before it is stored. The page then offers **Sync now**.

- **What a sync does.** It fetches activities newer than the newest one synced, then continues back through your history, newest first. It walks Garmin's list by date window, not by position, so activities added or deleted on Garmin during a sync do not make it skip others. Each activity's original file is downloaded and imported exactly like an upload: each activity file in a ZIP is stored under its own name and deduplicated by its SHA-256. A file whose name would be all digits is stored as `garmin-<id>.<ext>`, so it is never mistaken for a Strava id. It runs in the background; the page refreshes while it does.
- **Multi-sport sessions.** A download with several files adds one activity per distinct leg. New legs link to the same Garmin entry. A leg previously synced on its own keeps its original link. Progress counts the session once. A broken leg prevents the import of the whole download. The next sync retries multi-file downloads still in the skipped list from older versions.
- **Daily health.** Choose **Sync health** separately to import a year of daily readings, newest first. Each run requests up to ten ranges. Choose **Continue health sync** to finish the year. A normal refresh covers the last week and any gap since the last sync so late sleep data can arrive. A 429 pauses at the unfinished request. The app uses the athlete’s local calendar, or UTC before Settings are saved. Activity sync and health sync run one at a time.
- **Health data on disk.** The daily readings are available from `GET /api/health`. Full original responses in `garmin/health/` may include private details beyond the displayed readings. Protect the whole data directory, including backups. Removing the key leaves these files and the daily readings intact.
- **Pacing.** Garmin publishes no rate limits, so a sync waits a second between requests and stops when Garmin answers 429, saying when to try again if Garmin does. The next sync continues where it stopped.
- **Already here.** An activity that starts within 60 s of one you already have from a file, and covers the same distance within 5% or 200 m, is not downloaded. One that came only from Strava is replaced by the Garmin file, which keeps the Strava link.
- **What is not synced.** Manual entries have no file, and a download that cannot be read, such as a file not sent as a ZIP, is skipped. Both are listed on the page and not tried again. Edits and deletions made on Garmin Connect after a sync are not picked up.
- **An expired key.** Keys last 30 to 365 days. When Garmin stops accepting yours, the sync stops and the page explains how to create a new one; paste it in and sync again.
- **Remove key.** Deletes the key, the token and the sync progress. Activities imported from Garmin stay, because they are ordinary files.
- **The key.** It is stored unencrypted in the database in your data directory, and nowhere else. It is never shown on a page.

## Routes

| Method and path | What it returns |
| --- | --- |
| `GET /` | Training dashboard. The React app handles every path the server does not own. |
| `GET /activities` | Activity log with preview, filters and import form |
| `GET /trends` | Activity trends and rolling averages |
| `GET /load?days=90\|180\|365\|all` | Fitness, fatigue and form from daily TRIMP (default 180 days), in the React app |
| `GET /activities/{id}` | Activity page with charts, best efforts, time in zones and TRIMP (the React app) |
| `GET /settings` | Athlete settings form (the React app) |
| `GET /strava` | Strava connection, sync status and skipped activities (the React app) |
| `POST /strava/connect` | Start connecting: redirects to Strava's authorisation page |
| `GET /strava/callback` | Where Strava sends you back after authorising; redirects to the Strava page |
| `GET /garmin` | Garmin key form, sync status and skipped activities (the React app) |
| `GET /api/dashboard` | Weekly totals, seven days of distance and eight weeks of totals, filtered by optional `week` and repeated `sport` |
| `GET /api/activities?limit=50&offset=0` | Activities newest first with their summaries and TRIMP, as `{items, total}` JSON (`limit` up to 200) |
| `POST /api/activities` | Import one or more files (multipart field `files`) and report each as `imported`, `already_imported` or `failed`, with the activity id or the reason |
| `GET /api/activities/{id}/records` | The activity's record stream, as JSON |
| `GET /api/settings` | The saved athlete settings (or `null`), the defaults a first save starts from, zone starts in bpm, the highest recorded heart rate and the accepted timezone names |
| `PUT /api/settings` | Save the athlete settings and report how many activities had TRIMP recomputed; an invalid value is refused with 422 naming the field |
| `GET /api/training-load` | Fitness, fatigue and form per day over `days` (`90`, `180`, `365` or `all`), the weekly table, and current VDOT and critical speed with their efforts |
| `GET /api/strava` | Whether Strava is configured and connected, the sync's progress, how the last sync ended and the skipped activities |
| `POST /api/strava/sync` | Start a sync in the background (202 with the same body as `GET /api/strava`; 409 before Strava is connected) |
| `DELETE /api/strava` | Revoke access, delete Strava-only activities and report how many were removed |
| `GET /api/garmin` | Whether a Garmin key is saved, and the sync's progress, outcome and skipped activities; never the key |
| `PUT /api/garmin/key` | Check a Personal API key with Garmin and save it; a key Garmin refuses is a 422, and Garmin out of reach a 502 |
| `POST /api/garmin/sync` | Start a sync in the background (202), or keep the one running |
| `DELETE /api/garmin/key` | Delete the key and sync progress; imported activities stay |
| `GET /api/map-source` | The map tile source the owner picked (or `null`) with its address, attribution and provider, the presets the settings page offers, and the `.pmtiles` files in the data directory |
| `PUT /api/map-source` | Pick OpenStreetMap, OpenFreeMap, a custom raster template or style address with its attribution, or a local tile file by name; an address, attribution or file the server refuses is a 422 naming the field ([docs/map.md](https://github.com/tanhtruong/makerundev/blob/main/docs/map.md)) |
| `DELETE /api/map-source` | Turn the map off |
| `GET /openapi.json` | The JSON API's OpenAPI schema |

The JSON API follows [docs/api.md](https://github.com/tanhtruong/makerundev/blob/main/docs/api.md). It is public but unversioned before 1.0, so a breaking change is listed in the changelog.

## Development

The app is a FastAPI JSON API with the React app in `apps/web` on top ([ADR 8](https://github.com/tanhtruong/makerundev/blob/main/docs/adr/0008-react-front-end.md)). `make check` at the repository root runs the server's tests along with the library's and needs no Node. From a clone, run `make build-web` once to serve the React pages; without it they show how to build them. See [docs/frontend.md](https://github.com/tanhtruong/makerundev/blob/main/docs/frontend.md) and [CONTRIBUTING.md](https://github.com/tanhtruong/makerundev/blob/main/CONTRIBUTING.md).

After changing a JSON route or its models, run `make openapi` at the repository root and commit `apps/server/openapi.json`; a test fails while it is stale.

### Changing the database schema

The schema is managed by Alembic migrations in `src/makerundev_server/migrations/versions/`, numbered `0001`, `0002`, and so on. After changing the models in `db.py`, from `apps/server`:

```bash
MAKERUNDEV_DATA_DIR=/tmp/makerundev-dev uv run alembic upgrade head
```

```bash
MAKERUNDEV_DATA_DIR=/tmp/makerundev-dev uv run alembic revision --autogenerate --rev-id NNNN -m "describe the change"
```

`NNNN` is the next number after the newest file in `versions/`. Read the generated file before committing: autogenerate misses some changes, such as renames, and SQLite changes run in batch mode, which copies the table. `tests/test_migrations.py` fails while the models and the migrations disagree, and checks that a 0.1.0 database still upgrades.
