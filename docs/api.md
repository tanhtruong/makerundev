# JSON API convention

Every route under `/api` follows these rules, so that the React app's client can be generated from the OpenAPI schema and the API reads the same everywhere. [ADR 8](adr/0008-react-front-end.md) records why. `GET /api/activities` in `apps/server/src/makerundev_server/api.py` is the reference endpoint.

## Routes

- Every route has a Pydantic response model, declared as the function's return type.
- Its operation id is the function's name in camelCase: `list_activities` becomes `listActivities`. The router's `generate_unique_id_function` does this, so name the function for what the client will call.
- It has one tag, the front-end feature it serves: `activities`, `dashboard`, `training-load`, `settings`, `strava`, `garmin`, `health` or `map`.
- It declares every error response it can return with `responses=`, with the `Problem` model for a `detail` error.
- Server-rendered pages are kept out of the schema (`include_in_schema=False`) until they are removed.

## Fields

- Names are snake_case.
- Values use the [record stream's canonical units](python.md#record-columns). Put the unit at the end of the name, as in `distance_m`, `elapsed_s`, `pace_s_per_km` and `avg_heart_rate_bpm`. A unitless value, such as `trimp`, has no suffix.
- Times are UTC in ISO 8601, `2026-03-01T07:00:00Z`; dates without a time are `2026-03-01`.
- A value that can be missing is required and nullable (`float | None` with no default), so the client always gets the key.
- The client formats pace, duration, distance and local time for display. Every other derived number, including chart series thinned to about 1,000 points, is computed in Python, where it is tested, and returned ready to draw. Activity overviews use that limit. An explicit request to `/api/activities/{id}/selection` returns every recorded sample within the inclusive elapsed-time range.

`GET /api/activities/{activity_id}/studio` returns 404 for a missing activity or a sport other than running, treadmill running or trail running. It separates picker metadata from `story`, which contains the run's distance and clocks, sampled pace and distance, complete kilometre splits, best kilometre, and equal-duration work laps when available. `fastest_split` is one-based. The story omits coordinates, heart rate, name and date. The saved Garmin listing supplies `connect_distance_m` only when it describes this run alone. Otherwise an optional query parameter of that name (greater than zero, at most 10,000,000 metres) supplies it for this response. `distance_gap_m` compares the displayed distances rounded to hundredths of a kilometre. Reading a draft neither contacts Garmin nor changes the recording.

The Studio story also returns stored running totals as `activities`, `distance_m` and `moving_s`. The athlete’s timezone, or UTC before settings are saved, determines each start date.

- `month` and `year` cover the selected run’s whole calendar month and year, including later runs. Their `series` contain daily and monthly totals respectively, earliest first, including zeros for slots without logged runs. Each recap’s `peak` gives the highest run count, distance and moving time in its series. These can come from different days or months.
- `block` covers the 28 local dates ending on the selected run’s date. `previous_block` covers the preceding 28 dates and is null when that period contains no runs. These and the calendar totals include trail and treadmill runs.
- `personal_best` contains `distance_m`, `elapsed_s` and the earlier best `previous_s` for the longest standard distance where the displayed elapsed time improved. It is null without a previous time to beat or a displayed improvement. Only runs and trail runs that count towards performance qualify, and only earlier starts provide the comparison.

`GET /api/dashboard` reads stored summaries in the athlete's timezone (UTC until saved). Pass a local date as `week` to select its Monday to Sunday week. Future dates use the current week. Repeat `sport` to restrict the activities. `totals` covers Monday through `through`, at most today. `previous` covers the same weekdays one week earlier. Climb is null for an empty period or any missing climb reading. The seven `days` distinguish future distances (null) from elapsed days without activities (zero). The eight `weeks` start on the stated Monday, oldest first, including the selected week. Each week carries the same fields as `totals` and `previous`. The time fields `moving_s` and `elapsed_s` sum the corresponding stored durations. `activities` counts matching recordings. `active_days` counts distinct local dates on which those activities started.

`GET /api/trends` returns one chart for the filtered history. As with training load, its `series` covers the chart's entire time span without paging. The selected `figure` names the field and its canonical unit for both `value` and `rolling_average`. Each point links to an activity by `activity_id`. The mean includes the current value and up to six earlier readings in time and id order. `total` includes the `missing` activities left out of the series.

`GET /api/health` pages stored readings by descending calendar date. Each day follows [ADR 14](adr/0014-garmin-daily-health.md). `POST /api/garmin/health/sync` starts a batch and `GET /api/garmin/health` returns progress. A partial outcome leaves more history to request. Starting health sync during activity sync or vice versa answers 409. Neither activity sync nor saving credentials starts health sync.

`GET /api/training-load` includes sleep, overnight HRV and resting heart rate in `load.health` when recorded. Each series aligns one-to-one with `load.days`, including nulls. The baseline uses the same prior 28 days as Health even when training started later. With readings and more than 1,000 days, keep the latest 365 dates at daily resolution. Retain every older reading and the following date to preserve gaps even if this exceeds 1,000 points. Sample remaining dates to fill the budget. Weekly totals still use every day.

`POST /api/garmin/settings` uses the saved key for a read-only preview. It requests configured zones with generated defaults off, preferring running, then default, cycling, swimming and rowing. The sport is returned with the values. The latest weight comes from the newest weigh-in in the last 31 local dates or the preceding measurement. Missing values are null. A missing or replaced key or a busy worker answers 409, Garmin throttling 429 and a failed fetch 502. No reading is applied to Settings or Health.

`PUT /api/settings` accepts two optional fields. Omit either to keep its saved value or send null to clear it. The optional `threshold_heart_rate_bpm` is a reference value above rest and at most max. Each of the five `zone_floors_bpm` entries sets a start in whole bpm or leaves it null to follow the selected percentage model. The first entry defaults to no lower bound. If set, activity detail includes time below zone 1 as a separate band. The existing `zone_starts_bpm` still gives the four effective starts of zones 2 to 5.

The `available` field on Garmin health status tells navigation whether any readings exist, without returning the readings. `GET /api/health/trends` accepts the same `days` ranges as training load. Each series has today’s reading in the athlete’s timezone, axis bounds, a value or null for each calendar date in order and a baseline over the 28 days before today, ignoring gaps.

## Errors

- A 4xx error is FastAPI's `{"detail": "activity not found"}`, lower case with no full stop.
- A validation error is FastAPI's 422 list of `loc`, `msg` and `type`. Where a form shows the message next to a field, write our own `msg` rather than Pydantic's.
- A request the resource's current state refuses, such as starting a Strava sync before Strava is connected, is a 409.
- An outside service that could not be reached, or answered with an error, while the request waited on it is a 502 with a `detail`, such as `PUT /api/garmin/key` when Garmin cannot check the key.
- A route that acts on several items in one request, such as `POST /api/activities` importing files, answers 200 whenever the request itself is well formed, even when every item failed, and reports each item's outcome in the body in the order sent. A 4xx would make the generated client treat the response as an error and drop the per-item results.

## Lists

- A list returns `{"items": [...], "total": N}`, where `total` counts every item, not the page.
- It takes `limit` (default 50, at most 200) and `offset` (default 0); a value outside those is a 422.
- Its order is stable and ends on a unique column, so paging never skips or repeats an item.
- A list that can be sorted takes `sort`: the name of a response field, ascending, or with a leading `-`, descending, such as `sort=-distance_m`. Missing values sort last either way.
- Filters are query parameters named after the field and unit they filter, such as `min_distance_m`; a repeatable one, such as `sport`, is repeated rather than comma-joined. Dates are local days in the athlete's timezone, inclusive at both ends. A filter whose bounds are reversed, such as `from` after `to`, is a 422 on the first of them, with our own `msg`.
- `total` counts every item the filters match, not every item.
- `GET /api/activities/{id}/records` is the exception to this and to the response model rule: it returns the whole record stream, one untyped object per sample, as a plain list for scripts. The client uses the series an activity's own endpoint returns instead.

## Live status

A sync's progress is polled with an ordinary `GET`. There are no server-sent events or websockets.

- A status route polled while work runs, such as `GET /api/strava`, sends `Cache-Control: no-store`, so no cache serves a stale state.
- An action that starts background work, such as `POST /api/strava/sync`, answers 202 with the same body as the status route. Starting it again while it runs is the same 202, not an error: the client keeps polling.
- How the last sync ended is a code (`up_to_date`, `paused_short`, `rejected`, ...), not text. The client writes the words; `resume_at` says when a paused sync can go on, where the service told us.

## Requests from other sites

The app has no login. Every request other than `GET`, `HEAD` and `OPTIONS` that the browser marks as coming from another site is refused with 403 ([#78](https://github.com/tanhtruong/makerundev/issues/78)). A future login uses same-origin cookies, not bearer tokens, so the same guard keeps protecting it.

## Versions

`/api` is public, but has no `/v1` prefix before 1.0. A breaking change, such as a renamed field or a new response shape, gets an entry in `CHANGELOG.md`. Versioning starts at 1.0.

## The schema

`apps/server/openapi.json` is the committed schema. After changing a route or a model, run `make openapi` and commit the file with the change; `apps/server/tests/test_api.py` fails while it is stale.
