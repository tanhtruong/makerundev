# Set up your training log

[Start the web app](../README.md#run-your-own-dashboard) with uv or Docker. The [server guide](../apps/server/README.md) explains how to change the data directory, back it up and upgrade.

## Import your first recording

Open [127.0.0.1:8000](http://127.0.0.1:8000).

1. Choose **Import** to add files, including gzipped files from a Strava export. Split large archives into batches of up to 1,000 files. The app skips files already imported. You can also sync from [Strava](#sync-from-strava) or [Garmin Connect](#sync-from-garmin-connect) under **Connections**. On a phone, open **More** for connections and Settings.
2. In **Settings**, enter your maximum and resting heart rate, TRIMP coefficients, zones and timezone. makerundev calculates TRIMP for activities with usable heart-rate readings and updates past scores when you change the inputs. Add your body mass to see estimated power on runs with movement and altitude data. The app shows it alongside any power your watch recorded.
3. **Open Training load** to see fitness, fatigue and form built from your daily TRIMP.

## Review a week

**Dashboard** opens first. Compare Monday through today with the same weekdays last week, using your timezone or UTC until you save Settings. **Runs** includes trail and treadmill running. Choose **All sports** to include every activity. Select a day to see its activities, an earlier week to review it, or a recent run to open its preview.

Open **Customize** on Dashboard and choose **Add widget**. Keep the weekly overview and recent activities, or build a layout from individual totals and eight-week progress charts. For example, add **Moving time** under **Progress** and set both charts to **Half** to compare moving time and distance side by side. Each weekly metric can appear once as a total and once as a chart.

- Drag a widget by its grip or use the up and down buttons. Drag its right edge or choose a third, half, two thirds or full width. Widgets wrap in order and stack on smaller screens.
- Use the sliders on a widget to change its metrics. **Active days** counts each local date with a matching activity once, even if you trained twice.
- Remove a widget with the × button. **Undo** reverses layout changes while editing. **Restore defaults** brings back the original three widgets. **Appearance** controls the theme, accent and spacing.

Changes are saved in this browser independently of the Activities preview. Choose **Done** to close the editor.

## Inspect a run

In **Activities**, search by name or open **Filters** to sort and filter by date, sport and distance. Select a run to see its chart, splits, laps and best efforts. The address keeps your selection and filters. Choose **Full activity** for maps, sensors and chart zoom.

Open [**Studio**](studio.md) to search your runs, or choose **Create post** on a run's full activity page. Preview and export a carousel, an animated reel or both. You can use an imported file or a synced run.

In Activities, open **Customize** to move the log to either side, use **Focus** for one pane at a time or choose **Table** for sortable columns. On a phone the log and preview always open separately. Choose the preview metrics, theme, accent and spacing here too. This browser remembers your choices.

In **Settings → Transition speed**, choose **Slow**, **Normal** or **Fast** for page changes, activity previews, charts and dashboard moves. Two sample widgets swap places at the selected speed. Use **Replay** to see the move again. This browser saves your choice immediately. With **Off** or device reduced motion, the widgets swap instantly and animations stay off throughout the app.

On **Trends**, tap the chart to inspect the nearest reading. Use the arrows to step through activities, including points that overlap. Tap the name to open the full activity. **Back to trends** restores your figure and filters.

## Connections

### Sync from Strava

Sync uses a Strava API application that you create yourself, so your activities move only between Strava and your machine.

1. On Strava, open [Settings → My API Application](https://www.strava.com/settings/api) and create an application. Set its **Authorization Callback Domain** to the host you open makerundev on, such as `127.0.0.1`.
2. Start the app with the application's client id and secret.

   ```bash
   MAKERUNDEV_STRAVA_CLIENT_ID=12345 MAKERUNDEV_STRAVA_CLIENT_SECRET=... uvx makerundev-server
   ```

3. Open **Connections → Strava** in the app, choose **Connect with Strava**, then **Sync now**.

Each sync imports recent activities first, then works back through your history. If Strava's limits interrupt an import, the app says when to come back. See [Strava sync](../apps/server/README.md#strava-sync) for how the app matches existing files and handles disconnects.

### Sync from Garmin Connect

Garmin sync uses a Personal API key that you create for your own account, so your activities move only between Garmin and your machine.

1. In Garmin Connect on the web, open **Settings → Personal API Key** and create a key. Garmin shows it once.
2. Open **Connections → Garmin** in the app, paste the key, then choose **Sync now**.

Each activity comes in as the original file your watch recorded, as if you had uploaded it, with laps and running dynamics. A sync takes about a second per activity, so a long history takes a few minutes, and the next sync picks up where the last one stopped. Activities you already have, from a file or a Garmin export, are not downloaded again. When the key expires, create a new one and paste it in. The [server README](../apps/server/README.md#garmin-sync) has the details.

### Show the route on a map

The activity page draws the route as a shape and asks no other host for anything. To draw it over a map, pick a tile source under **Settings → Map**. Options include OpenStreetMap, OpenFreeMap, your own raster tiles or MapLibre style, or a local `.pmtiles` file in the data directory. With a hosted source your browser loads tiles straight from that provider, which sees your IP address and roughly where you ran. The settings page says so before you save. A local tile file keeps everything on your server. [docs/map.md](map.md) has the details.

## Getting your data out of your watch

- **Garmin** users can open an activity in Garmin Connect and choose *Export Original* from the gear menu. Import the ZIP containing the FIT file directly. For everything at once, request a data export from your Garmin account's data management page.
- In **Strava**, choose Settings → My Account → *Download or Delete Your Account* → *Request your archive*. The `activities/` folder holds `.fit.gz`, `.gpx.gz` and `.tcx.gz` files, which makerundev imports as they are.
- **COROS, Suunto, Polar and Wahoo** apps can export single activities as FIT.

## What it measures

| Metric | What it tells you |
| --- | --- |
| Distance, elapsed and moving time, pace | The basics, with pauses and GPS dropouts kept out of moving time |
| Grade-adjusted pace | Your pace as if the route were flat, from the Minetti energy-cost model |
| Estimated power | An estimate in watts from speed, gradient and body mass |
| Climb and descent | Elevation gain and loss, with altimeter noise filtered out |
| Best efforts | Your fastest 400 m, 1 km, mile, 3 km, 5 km, 10 km, half and marathon within any run |
| Splits | Moving time and pace for every kilometre or mile, and for the distance left over at the end |
| Laps | The laps your watch recorded, with each lap's time, distance and pace |
| Time in heart-rate zones | How long you spent in each zone, from thresholds you choose |
| TRIMP | Banister's training impulse summarises how hard a session was |
| Aerobic decoupling | How much your speed per heartbeat dropped from the first half of a run to the second |
| Fitness, fatigue and form | 42- and 7-day weighted averages of daily load, and the gap between them |

The exact definitions, thresholds and formulas are in the [glossary](../GLOSSARY.md).

[Back to makerundev](../README.md)
