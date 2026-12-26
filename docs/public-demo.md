# Run the read-only demo

[Open the read-only demo](https://demo.makerun.dev/) to explore a simulated runner’s training week. Follow **6 x 800 m** from Recent runs to its full charts, choose **Create post** to try Studio, or search Activities for **Half marathon race**. Training load and Trends cover more than a year. Relative dates use 18 October 2026 in Copenhagen so the latest week and the “This month” filter stay in step.

## Start from a checkout

Install [uv](https://docs.astral.sh/uv/) and the [web dependencies](frontend.md#set-up). At the repository root, run these commands.

```sh
make sync
make sync-web
make build-web
make public-demo
```

Open [the demo](http://127.0.0.1:8010/) after Uvicorn reports that it is listening. Startup generates and imports the sample files before serving any traffic. To choose another loopback port, use `make public-demo PORT=8011`. Restart after rebuilding the React app.

The demo creates its own temporary directory each time it starts, ignores the normal app’s data directory and removes its files on clean shutdown. The sample includes a race buildup, a break in training and deliberately flawed recordings such as a heart-rate dropout. The dashboard, activity list, details, chart selections, trends, training load and Studio read those records. Visitors can change display preferences and export Studio drafts locally in their browsers.

## Host it separately

Keep [the project site](../deploy/landing/README.md) static. The [deployment guide](../deploy/demo/README.md) covers the container on `demo.makerun.dev`. To host the demo from source instead, use an unprivileged user on a separate origin. Give the service a built checkout, writable temporary space and no access to a private instance, data directory or sync credentials. Use the same entry point as the Make target from the checkout root.

```sh
.venv/bin/uvicorn public_demo:create --app-dir scripts --factory --host 127.0.0.1 --port 8010
```

Use one worker so the server generates one dataset. Terminate HTTPS at a reverse proxy on the same host and forward only this origin to the demo listener. Allow GET and HEAD and cap request size and rate at the proxy. The regular `make serve` and `makerundev-server` entry points accept writes and must stay private. The demo has no switch that turns a private instance public.

Before linking the demo from the site, check the following on its own origin.

- The header says **Read-only demo**. Opening an activity directly and reloading the page keeps the same workout.
- `GET /api/activities` lists generated runs. `GET /api/garmin` and `GET /strava/callback` return 404. Uploads and changes to athlete settings are refused by the demo listener even without the proxy.
- A user can inspect a chart, open a Studio preview and follow **Install** to the setup guide. The demo has no account connection or file import controls.

To roll back, restart the service from the previous built checkout. Stop its proxy route if taking the demo down.
