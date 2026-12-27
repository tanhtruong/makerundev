# What each test file guards

Find the file that owns the behaviour you are changing, and add your case there. A new test file adds its line here in the same pull request, in alphabetical order.

Strava and Garmin tests run against the fakes in `apps/server/tests`, never the live API.

## Library

In `packages/makerundev/tests`.

- `test_analysis.py` - the activity analysis, and when each of its numbers is absent
- `test_anonymize.py` - an anonymized FIT, GPX or TCX copy moves every position and keeps every other byte, which FIT files are refused, and what a copy is said to still hold, coordinates in text and extra fields included
- `test_cli.py` - the CLI commands
- `test_format.py` - every figure reads as the table in `glossary/precision.md` says, from the cases in `format_cases.json`, and the table and the cases name the same metrics and units
- `test_io.py` - parsing, and that a damaged FIT file is read or refused with `ActivityFileError`
- `test_metrics.py` - the metric definitions
- `test_strava.py` - the mapping of Strava streams and laps onto an activity

## Server

In `apps/server/tests`.

- `test_api.py` - the JSON API's paging, the activity list's filters, sort and refused filters, the activity detail response, that `openapi.json` is not stale and that the server's README lists every route in it
- `test_charts.py` - route sampling, the route shape's north-up projection, the pace smoothed over 30 s, and the thinned chart series and their axis bounds, including cadence, power, temperature, respiration and running dynamics
- `test_config.py` - the pacelab-era environment variables and database name are still read
- `test_connect_iq.py` - Stryd developer fields, units and precedence
- `test_cross_site.py` - unsafe requests from another site are refused, and same-origin and header-less ones go through
- `test_dashboard.py` - local calendar weeks, sport scope, partial comparisons, active days, elapsed time and missing climb
- `test_garmin_api.py` - the Garmin status, a key saved, refused or impossible to check, a sync started in the background and the key removed during one, through the JSON API
- `test_garmin_health.py` - Garmin health windows, pause and resume, revised days and disconnect, on `garmin_health_fake.py`
- `test_garmin_settings.py` - the read-only Garmin preview, zone choice, weight history and disconnects during a fetch
- `test_garmin_sync.py` - Garmin sync, cursors and skips, the outcome a sync turned away or unreachable stops with, the Garmin id and listing entry kept for every activity a sync recognises, and the one listing pass that names activities synced before ids were kept, on `garmin_fake.py`
- `test_health_trends.py` - daily baselines, gaps and availability
- `test_load.py` - zones, TRIMP, `/api/training-load` with its current VDOT and critical speed, and excluding an activity from them
- `test_map_source.py` - saving, reading and removing the map tile source through `/api/map-source` with presets resolved by the server, each refused address or attribution answering 422 on its field while private `http://` forms pass, and the `.pmtiles` files in the data directory listed, saved by name and served with range requests from `/tiles/{name}`, any name outside that listing refused, and a saved file that left the directory reported missing (`pmtiles_file.py` builds the tiny file)
- `test_migrations.py` - migrations match the models, a 0.1.0 database still upgrades, and a 0.10.0 data directory gains newly parsed columns at start-up
- `test_parser_version.py` - `PARSER_VERSION` is pinned to the stream's columns and the model's fields
- `test_recording.py` - timer pauses, lap kinds, external sensors and device figures after import
- `test_selection.py` - the full-resolution series and summary of a selected range, and the matching figures on laps and splits
- `test_settings.py` - fixed zone starts, threshold heart rate, athlete settings, their validation and TRIMP recompute through `/api/settings`
- `test_strava_api.py` - the Strava status and actions as JSON
- `test_strava_connection.py` - Strava OAuth and disconnect
- `test_strava_match.py` - matching Strava activities against files
- `test_strava_sync.py` - Strava sync and rate limits, the same facts as a file of the same run, and resuming after a stop between import and progress, on `strava_fake.py`
- `test_studio.py` - a Studio post's recorded and listed distances kept apart, work laps compared only when equal, calendar recaps, two consecutive blocks, and personal bests against earlier eligible runs
- `test_swim.py` - pool lengths, gaps in distance, open water and start-up recovery of older swims
- `test_trends.py` - activity trends from stored figures with local date filters, missing readings and the rolling average
- `test_upload.py` - the import-to-detail path (laps, route, grade-adjusted pace, power and running dynamics through `/api/activities/{id}`, and a ride's speed and 5 km splits), the JSON import's per-file results with a damaged file failing alone, and stored facts: sensor summaries served as stored, caught up at start-up on old data, never written by a read, a row behind the parser version re-read from its original with the owner's fields kept, and an original that no longer parses keeping its stream
- `test_web.py` - the built web app answers every path the server does not own, redirects a trailing slash, and says how to build it when missing. The API docs paths return 404 and `/openapi.json` serves the schema

## Web app, unit and component

In `apps/web/src`, next to the code they test.

- `app/routes/activities.$activityId.test.tsx` - an activity's title from its name or its sport and start in the athlete's timezone, which sensors and summary figures a ride and a run show, a ride's speed in place of pace and in which group, the headings and figures of splits, laps and best efforts, a group with no figures left out, grade-adjusted pace marked as an estimate, the pool length table and swim pace
- `app/routes/activity-charts.test.tsx` - the pace chart's caption names the paces beyond its axis, the keys step the charts' crosshair and readouts, and the route shape marks its start at the first point and its finish at the last
- `app/routes/index.test.tsx` - the activity list, the unit each row's pace or speed names on a page of runs and rides, its times in the athlete's timezone (UTC before Settings are saved), focus when paging or moving to Search while a page loads, and the filters, sort and page it reads from the URL
- `app/routes/page-titles.test.tsx` - every route names itself in the browser title, and the page for an unknown address links to the activity list without calling it the current page
- `features/activities/utils/plot.test.ts` - a chart's value axis keeps a minimum span around a steady reading and stops at zero
- `features/activities/utils/trend-axis.test.ts` - the trend chart's value range, and month boundaries at local midnight on both sides of daylight saving
- `features/garmin/utils/sync-outcome.test.ts` - how long a paused Garmin sync says to wait
- `features/map/utils/map-style.test.ts` - the map marks the route's start and finish at its first and last points
- `features/settings/utils/settings-form.test.ts` - the settings form sends each number as typed and names a field holding no number
- `features/training-load/utils/form.test.ts` - form shows as the shown fitness minus the shown fatigue
- `lib/format.test.ts` - every figure from the same `format_cases.json` as `makerundev.format`, with the header unit the table names
- `lib/glossary.test.ts` - a glossary entry's definition is its first paragraph, read past an alias and stopped by a blank line or a code block, with its links, emphasis and code kept apart
- `lib/ticks.test.ts` - the charts' axis ticks: round values inside the range, pace and long activities on the clock, months stepping to quarters, half years and years

## Web app, end to end

In `apps/web/e2e`, each page's path against a real server ([how the harness works](frontend.md#tests)).

- `activity-detail.spec.ts` - an activity's route, charts on a shared cursor, keyboard focus when changing axes at full range and when zoomed in, the cursor reset when a selection loads, the chosen axis and a zoomed range kept across a reload, and excluding the run from VDOT
- `activity-list.spec.ts` - importing files with a result for each, the list and its preview, one pane or two, long names kept inside the list, the preview's metric kept when its axis changes, the selected activity and display preferences restored on reload, and that the preview loads neither the map nor the chart library
- `activity-search.spec.ts` - a search, sort and page kept together in the URL, a new page of the list opening at its top, and keyboard focus on the page number or the first activity when a paging control becomes disabled
- `dashboard.spec.ts` - the week, day and activity return path, and saved widgets, metrics, widths and order by drag and keyboard
- `garmin-settings.spec.ts` - only the chosen Garmin readings reach the settings that are saved
- `garmin.spec.ts` - a saved key, a sync followed in the athlete's timezone, the synced activity's pause marks, sparse temperature, shared chart cursor and workout plan, removing the key, and Studio after a sync, on `garmin_e2e_server.py`
- `health.spec.ts` - the optional health import, and a date shared across the health and training load charts with missing days left blank
- `landing.spec.ts` - the project website's sample run and metric search
- `map.spec.ts` - a custom raster source drawing the route from that host, a local tile file drawing it with the bundled style and font and every request on the instance's own origin (`pmtiles_e2e_server.py`), and no request to another origin with no source saved
- `public-demo.spec.ts` - the read-only demo's sample workout, and its blocked uploads and connections
- `settings.spec.ts` - field errors from the API with focus on the first refused field, the result shown beside Save, and saved values recomputing TRIMP
- `strava.spec.ts` - connecting, syncing and disconnecting Strava, on `strava_e2e_server.py`
- `training-load.spec.ts` - current performance, the range in the URL and the weeks
- `trends.spec.ts` - the figure and filters kept on the way to a run and back, and stepping through readings on a phone

## Scripts

In `scripts/tests`.

- `test_demo.py` - the public download reproduces the running guides' figures, and a demo run shows through `/api/activities/{id}` the figures it was built with
- `test_deploy_landing.py` - only a complete landing page on `main` replaces the live site
- `test_release.py` - the changelog rolling, release notes and the server's pin on the library version
