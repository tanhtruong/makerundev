# The web app

Every page of the web app is a React single-page app in `apps/web` ([ADR 8](adr/0008-react-front-end.md)), which replaced the server's Jinja pages in 0.8.0. Users never need Node: the built app ships inside the `makerundev-server` wheel and the Docker image.

## Public project page

The [makerun.dev landing page](../apps/landing/index.html) is a static site. Preview it from the repository root with `python3 -m http.server 8315 --bind 127.0.0.1 --directory apps/landing` and open [the local preview](http://127.0.0.1:8315/). No build or API is required.

For public hosting, serve only the contents of `apps/landing/` over HTTPS. Keep FastAPI and its data directory private. The public page never connects to a runner's instance, collects credentials or requests activity data.

The sample uses the demo generator's `intervals-6x800` workout. [sample.js](../apps/landing/sample.js) stores a snapshot of the activity detail response with every third chart point in metres, seconds, seconds per kilometre and bpm, plus the splits, laps and best efforts. The [landing page tests](../apps/web/e2e/landing.spec.ts) open the static files directly as part of `make check-web`.

The [running guides](../apps/landing/guides.html) share the web app’s glossary parser. After editing a definition under `glossary/`, run `node scripts/guide-terms.mjs` from the repository root and include any change to `apps/landing/terms.js`. The script reads metric entries, including the workout definition from Activities. `make check-web` checks the snapshot before building the web app. Visitors search it locally, with no build step on the public server.

The downloadable TCX is the same planned workout sampled every three seconds, with GPS omitted. To reproduce it from the repository root after `make sync`, run the following. The exact gzip bytes may vary with the Python version. `make check` checks the guide’s figures from the file itself.

```bash
PYTHONPATH=scripts uv run python - <<'PY'
import gzip
from dataclasses import replace
from datetime import date
from pathlib import Path
from random import Random

from demo_files import speeds, tcx
from demo_plan import showcase
from demo_runs import samples

runs = showcase(date(2026, 12, 26), Random(2026))
session = next(r for r in runs if r.slug == "intervals-6x800")
run = replace(session, step_s=3, route=None)
rng = Random(2026)
rows = samples(run, rng)
data = tcx(run, rows, [None] * len(rows), speeds(rows, rng))
target = Path("apps/landing/assets/intervals-6x800.tcx.gz")
target.write_bytes(gzip.compress(data, mtime=0))
PY
```

## Set up

You need Node (the version in `apps/web/.nvmrc`) and pnpm. Corepack installs the pnpm version pinned in `apps/web/package.json`:

```bash
corepack enable
```

```bash
make sync-web
```

Python-only work needs none of this. `make sync` and `make check` never touch Node. Without a build, the server answers the React routes with a "UI not built: run `make build-web`" page, and the JSON API works as before.

## Commands

| Command | What it does |
| --- | --- |
| `make sync-web` | Install the locked dependencies |
| `make dev-web` | Vite on http://localhost:5173, with `/api`, `/static`, `/tiles` and the Strava OAuth routes proxied to `make serve` on port 8000 |
| `make build-web` | Typecheck and build into `apps/server/src/makerundev_server/web/`, which the server serves; the build fails when a JS chunk passes its size budget, 500 kB, or 1,100 kB for MapLibre's own chunk, set in `vite.config.ts` |
| `make check-web` | ESLint, Prettier, `tsc`, Vitest, a check that the generated files are fresh, a build, and Playwright |
| `make public-demo` | [Read-only browser demo](public-demo.md) with its own generated training log at http://127.0.0.1:8010 after `make build-web`. Set `PORT` to change the loopback port. |
| `make demo DATA_DIR=<empty dir>` | Generated runs to look at and screenshot: a year of training plus the awkward recordings (a GPS jump, a heart-rate dropout, pauses, a treadmill run, a ride), with `demo/manifest.json` holding the figures each should show. Serve them with `MAKERUNDEV_DATA_DIR=<dir> make serve` |

Inside `apps/web`, `pnpm generate` regenerates the API client and `pnpm format` applies Prettier and ESLint fixes.

## How the server serves it

`/api` routes and the server's own routes win. Every other `GET` path returns `index.html`, so the router handles deep links, and `/assets/*` serves the hashed build files. A path ending in `/` redirects to the same path without it. Links between pages are router links. `src/lib/server-pages.ts` lists the paths the server answers itself, for `make dev-web`'s proxy: `/api`, `/static` (the favicons), `/tiles` (a local map tile file) and the server routes a React page reaches by a full page load, such as `/strava/connect`, which the Connect form posts to, and `/strava/callback`, which lands back on the React page.

## Structure

The layout follows Bulletproof React, and ESLint enforces it:

- `src/app` holds the providers, the router and the routes (TanStack Router, file-based, in `src/app/routes`).
- `src/features/<feature>` holds one feature's components and helpers. The features are `activities`, `dashboard`, `training-load`, `settings`, `strava`, `garmin` and `map`, matching the API tags.
- `src/components`, `src/lib` and `src/testing` are shared code, and so are `src/hooks`, `src/types` and `src/utils` once something needs them. `src/components/layouts/page.tsx` sets the usual width, padding and headings. The split activity log uses its own width and independently scrolling list.

Imports flow from shared code to features to the app. A feature never imports another feature, and shared code never imports a feature or the app. Where a page joins two features, its route file composes them: the settings route puts `map`'s section under the settings form, and the activity route passes `map`'s `RouteMap` to `ActivityDetail` through its `route` prop. File and folder names are kebab-case, imports use `@/` rather than `../`, and there are no `index.ts` barrel files.

## The API client

orval generates the types and TanStack Query hooks from `apps/server/openapi.json` into `src/lib/api/**/*.gen.ts`. After `make openapi` changes the schema, run `pnpm generate` in `apps/web` and commit both. `make check-web` fails while they differ. Requests go through `src/lib/api-client.ts`, which throws on any non-2xx answer, so a query's error state is the request's failure.

The client only draws. Every derived number comes from the API. The client formats every figure and local time in `src/lib/format.ts`, which matches `makerundev.format` digit for digit, ties included, as the table in `glossary/precision.md` says. A formatter returns the figure alone; `withUnit` adds the unit beside it, and `UNITS` names the unit a column header carries. Times show in the athlete's timezone from Settings, or UTC before Settings are saved, as the server counts days: a page reads it with `useTimeZone()` from `src/hooks/use-time-zone.ts` and passes it to `localDay` and `localTime`, never the browser's zone.

Every metric label opens its definition in a popover: `MetricTerm` from `src/components/metric-term.tsx` makes the label the trigger, and a sortable header, whose label is already a link, takes `MetricInfo` beside it. The text is the first paragraph of the term's entry in the glossary, the only place it is written. The `glossary` plugin in `vite.config.ts` reads every file in `glossary/` and serves the entries that `TERMS` in `src/lib/glossary.ts` lists as the module `virtual:glossary`, and stops the build, the dev server and the tests when a term has no entry. `ESTIMATES` names the terms marked `est.`. The Docker image copies `glossary/` into its web stage for the plugin.

## Components and theme

shadcn components live in `src/components/ui` as our own code. Add one only when a page uses it, and strip its comments. The theme's tokens are in `src/styles/globals.css`, and `DESIGN.md` at the repository root describes the visual system. Relay uses system fonts and tabular figures. Light and dark follow the system unless the owner chooses a theme in **Customize**. `src/hooks/use-preferences.ts` validates the layout, theme, accent, spacing, transition speed, dashboard choices and preview metrics stored in this browser under `makerundev.display.v1`. `AppProvider` applies the resolved scheme, accent and spacing to the document. Settings for the athlete stay on the server.

**Settings → Transition speed** saves immediately in this browser. `AppProvider` resolves the saved speed and the device’s reduced motion preference into one duration multiplier for CSS and `useMotion()`. Off or reduced motion sets it to zero while keeping the saved choice intact.

`src/lib/dashboard-preferences.ts` validates the dashboard widgets, widths and metrics saved in this browser. It converts earlier visibility, order and metric choices, skips unknown and duplicate widgets and preserves an intentionally empty layout. The six-column grid supports widths of two, three, four or six columns from 1024 px. Smaller screens stack the widgets in the same reading and keyboard order. The editor saves on drop or selection. Undo history lasts only in the current editor session.

Dashboard at `/` stores the selected week and sport scope in the URL. It uses `GET /api/dashboard` for daily distances, weekly totals and `GET /api/activities` for the latest five matching activities through that week. The activity log lives at `/activities`. Old root links with list parameters redirect there. Full activity links carry the list filters or the trend figure and filters for the return trip.

The activity log keeps its filters, sort, page and selected activity in the URL. Its SVG preview and the full charts share the same series, bounds, ticks and off-scale markers. Only the full activity loads the map and its interactive charts.

The map's glyphs and icons for a local tile file are committed under `public/assets/map`, pinned to commit `028c18f713baecad011301ff7a69acc39bcc2ae7` of [`protomaps/basemaps-assets`](https://github.com/protomaps/basemaps-assets), and Vite copies them into the build as they are. The app makes no request to any other host, except for map tiles from the source the owner picks in Settings ([docs/map.md](map.md)).

## Studio exports

The lazy-loaded Studio page uses the activity list, Garmin status and sync, and the per-run Studio endpoint. Only the story data goes into the post renderer. Preview and export share the same canvas drawing functions. The browser builds a ZIP with fflate and encodes video locally using Mediabunny and WebCodecs on localhost or HTTPS. Studio tries H.264 in MP4, then VP9 in WebM, and offers the carousel alone if neither is supported. The server needs no video encoder or export directory.

## Tests

- **Component tests:** Vitest, Testing Library and MSW, next to the code they test (`*.test.ts(x)`). They run in `Europe/Copenhagen`, so time-zone bugs show.
- **End-to-end:** Playwright in `e2e/` runs each page's one path against a real server. Run `make build-web` first, since the server serves the build. Specs import `test` and `expect` from `e2e/server.ts`, which gives every test its own server on a fresh data directory and a free port, so tests run alone, in parallel, and beside other checkouts' servers. Fixtures are generated in the test, such as `gpx()` in `e2e/gpx.ts`.
  - By default the server is the app itself (`makerundev_server.app:create_app`).
  - A page that talks to an outside service runs against a launcher in `apps/server/tests` instead, never the live service. A launcher is a module with a factory that builds the app with that service's fake as its transport, such as `garmin_e2e_server.py` with `def create() -> FastAPI`. The spec picks it with `test.use({ app: "garmin_e2e_server:create" })`, and `serverEnv` adds environment variables such as client credentials.
  - The launcher reads the data directory through `create_app`'s default, and the fixture sets the host and port. To time a transient state, the launcher holds the fake's response on a `threading.Event` and adds a test-only `POST` route that sets it, such as `POST /e2e/garmin/release` (a `GET` route added after `create_app` loses to the web app's catch-all), which the spec calls with `request.post` once it has asserted the state.
