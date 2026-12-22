# Changelog

Notable changes to makerundev (pacelab up to 0.2.0), newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Before 1.0, a minor version may break the API or change a metric definition; the entry says so when it does.

A change to a metric definition is always listed, with how results shift for existing users.

## [Unreleased]

### Added

- Switch all activity charts between distance, moving time and elapsed time. The URL keeps the choice. Elapsed time shows standing rests and is the default when no distance was recorded. `GET /api/activities/{id}` accepts `axis=distance|time|elapsed` and returns `series_axis` and `moving_s` for each chart point and pause marker. The library exposes `makerundev.metrics.cumulative_moving_time` in seconds.
- The activity charts now include cadence, power, ground contact time, vertical oscillation, step length, vertical ratio, left ground contact balance, respiration rate and temperature when recorded. A dashed line marks each watch pause. `GET /api/activities/{id}` includes these series and bounds plus `pause_markers`. The library and web app show temperature in °C to one decimal.
- The activity page groups the device's aerobic and anaerobic training effects, exercise load and calories when the FIT session reports them. The same values appear in `Activity.device_figures` and `GET /api/activities/{id}`. Exercise load leaves TRIMP and daily training load unchanged. Back up the data directory before upgrading to migration `0020`.
- A structured workout in a FIT recording appears above the laps, with the steps, repeats, time or distance and target ranges the device supplied. `Activity.workout` and `GET /api/activities/{id}` carry the plan. Unsupported end conditions and targets stay blank. Back up the data directory before upgrading to migration `0019`.
- FIT imports list connected sensors once each, with their type, name and last reported battery status in `GET /api/activities/{id}`. The watch and sensors use the supplied product name when the FIT profile has no name for the model. Serial numbers and ANT identifiers stay out of the response. Back up the data directory before upgrading to migration `0018`.
- FIT imports keep timer pauses and lap triggers and intensities. TCX laps keep their trigger and intensity too. `GET /api/activities/{id}` returns these alongside the existing figures. Pauses describe what the watch recorded and leave moving time unchanged. Back up the data directory before upgrading to migration `0017`.
- FIT imports and `GET /api/activities/{id}/records` now include vertical ratio, ground contact balance (left share) and respiration rate. Older recordings gain them on the first start after upgrade if the original holds them. Other sources leave the new columns empty.
- Activities imported before an upgrade that teaches the parser something new are re-read from their original files at start-up, so they show it too: a FIT, GPX or TCX activity from its file, a Strava activity from the activity and streams stored when it was synced. The first start after upgrading to this release re-reads every activity once, before the app serves; on a recent laptop that took about 20 ms for a typical generated run and 0.2 s for a generated two-hour run recorded every second, and the server log reports progress every hundred activities. Name, file name, the exclusion from VDOT and critical speed, Strava and Garmin ids and import time stay as they were. An original that is missing or no longer reads keeps the activity as it was and is named in the log. An activity imported by an older release takes what today's parser reads from its file, so its distance, times and every figure worked out from them can shift on that first start where the parser has been corrected since it was imported. The database records each activity's parser version (migration `0016`), upgraded on startup as usual; back up the data directory first.
- An activity synced from Garmin keeps its Garmin activity id, and its page links to it on Garmin Connect with **View on Garmin Connect**, beside **View on Strava** when the same run also came from Strava. A file you uploaded by hand that Garmin also lists gains the id and the link too. Activities synced before this release get their ids on the next Garmin sync, which walks Garmin's activity list once more without downloading anything: one request per 99 activities, a second apart. Each Garmin activity's entry in that list is kept as `garmin/{id}.json.gz` in the data directory, so a backup should include that folder. Removing the key keeps the ids and the kept entries. `GET /api/activities/{id}` gives `garmin_url`, `null` for an activity Garmin has not named. The database gains the id and the pass's progress (migration `0015`), upgraded on startup as usual; back up the data directory first.

### Changed

- Two Garmin activities that start at the same time with the same distance, such as one run recorded on two watches, are now both imported instead of the second being taken for the first.

## [0.10.0] - 2026-12-07

### Added

- `makerundev.format` has a formatter for every figure the app shows, worded as the app words it: `heart_rate`, `metres`, `trimp`, `training_load`, `form`, `power_per_kg`, `ground_contact`, `vertical_oscillation`, `step_length`, `vdot`, `zone_share` and `sport`, the short sport name the activity list shows (`Treadmill`). `zone_bounds(boundaries_bpm)` gives each heart-rate zone's lowest and highest bpm, as the app and `makerundev zones` show them. `distance` and `duration` also take `None` and return `-`. GLOSSARY.md's new Precision section gives the unit, decimals, sign and missing value of each.
- Rides show speed in km/h where runs show pace: the activity list, the activity page's summary, splits, laps and chart, and `makerundev summary`, `splits` and `laps` (mph with `--units mi`). A ride's splits are 5 km long (5 mi with `--units mi`), so a 44 km ride shows 9 splits instead of 45. In the activity list a page holding both runs and rides heads the column "Pace / speed" and names the unit in each cell; a page of rides alone heads it "Speed (km/h)". GLOSSARY.md gains speed, elapsed speed and the speed chart, and its Precision section a `speed` row.
- The JSON API gives `speed_mps` beside every `pace_s_per_km`: on each activity in `GET /api/activities`, and in `GET /api/activities/{id}` on the activity, each split and lap, `series` and `series_bounds`, the bounds fenced on speed itself. Each activity also says `shows_speed`, true for a ride.
- `makerundev.format.speed` shows a speed in km/h or mph, `makerundev.metrics.split_length_m` gives the split length for a sport, `Sport.shows_speed` says whether a sport shows speed, `makerundev.model.speed_mps` turns a pace into a speed, and `Summary`, `Split` and `Lap` gain `speed_mps`.
- Every metric label on the activity page, the activity list and the training load page opens its definition, worded as in GLOSSARY.md: click or tap the label, or focus it and press Enter. In the activity list, whose headers sort, the small i beside a header opens it. Grade-adjusted pace, VDOT, critical speed and D′ are marked `est.` as estimates, and the definition of each, and of estimated power, names the model it comes from. GLOSSARY.md gains entries for distance, average heart rate, average power and time in zone.
- The activity page's best efforts show each effort's pace beside its time, or a ride's speed, under "Elapsed pace (min/km)" or "Elapsed speed (km/h)", and the time column reads "Elapsed time", since a best effort counts any pause inside it. `makerundev efforts` prints the same pace or speed after the time, per mile or in mph with the new `--units mi`. `GET /api/activities/{id}` gives each best effort `pace_s_per_km` and `speed_mps`, and `makerundev.model.seconds_per_km` turns a time over a distance into a pace.
- Charts on the activity and training load pages take keyboard focus: Tab to a chart, then the arrow keys step the crosshair a point at a time, Page Up and Page Down a tenth of the chart, and Home and End to either end, with the same readout or tooltip as hover, and a screen reader reads that point's figures. The training load tooltip now sits beside the crosshair at the top of the chart.
- A treadmill run's page says, where a run's page has the button to exclude it from VDOT and critical speed, that treadmill runs don't count toward them because a treadmill's distance comes from belt or footpod calibration. The definition of critical speed says that only running and trail running count and an excluded activity does not.
- The activity page marks where a run finished: the route shape and the map draw the finish as a ring and the start as a dot, with a Start and Finish legend under Route, so a loop shows the dot inside the ring. Both marks follow light and dark mode.

### Changed

- Charts carry a scale to read values from. The activity page's pace, heart rate and elevation charts and the training load charts show a few round values up the side, each with a faint grid line; distances tick on whole or round kilometres (`2`, not `2.50 km`) and no tick crowds the run's end; the training load charts label each month (quarters, half years or years over a long range) instead of only the first and last day; and the pace chart says that up is faster. Units moved from the tick labels to the chart captions.
- The activity page's pace chart scales to the run's own range and only leaves out outliers, such as a GPS jump or a walk break in a steady run, instead of always cutting the fastest and slowest 2%. A value beyond the scale runs along the chart's edge under a small triangle, and the caption names the extremes, such as "0:21 /km off scale". In `GET /api/activities/{id}`, `series_bounds.pace_s_per_km` spans every pace within three interquartile ranges of the middle half.
- The activity page's pace chart draws speed averaged over the 30 s around each record, so a long run's pace reads as a line instead of a band of second-to-second noise, and a GPX file's pace, worked out from its positions, no longer jitters. A stop still leaves a gap, a change of pace stays where it happened, and the pace scale and its caption read the smoothed pace. The caption says "30 s average"; click it for the definition. A pace range narrower than 60 s/km, such as a steady run from a GPX file, is drawn on a 60 s/km scale, so it shows as a flat line rather than its rounding. `GET /api/activities/{id}` returns the smoothed `pace_s_per_km` in `series` and `series_bounds`, and the window as `pace_window_s`.
- Figures round half to even on the decimal value they read as, the same in the app, the CLI and `makerundev.format`, so the last digit of a tie can shift: a 225 m lap shows 0.22 km in `makerundev laps` too (it showed 0.23), a 1015 m lap shows 1.02 km in the app too (it showed 1.01). Only figures exactly halfway between two shown values move, by one in the last digit.
- `makerundev summary` and `makerundev zones` word figures as the app does: the sport by its short name (`Run`, `Treadmill`, not `running`, `treadmill_running`), `--long` as `grade-adjusted pace est.`, `aerobic decoupling` and `estimated power` (they read `GAP`, `decoupling` and `est. power`), estimated power with its W/kg (`231 W 3.30 W/kg`), and the lowest zone as `up to 113 bpm` (it read `under 114 bpm`). The `--long` help names the model behind each estimate.
- **Breaking:** `makerundev.format.zone_range(low_bpm, high_bpm)` takes a zone's lowest and highest bpm, `None` for the open end, and words the lowest zone `up to 113 bpm`. For `zone_range(zone, boundaries_bpm)`, call `zone_range(*zone_bounds(boundaries_bpm)[zone])`.
- `makerundev summary` shows climb without a sign (`151 m`, not `+151 m`), as the app does, and an aerobic decoupling that rounds to zero reads `0.0%` in the app and the CLI instead of `+0.0%` or `-0.0%`.
- On the activity page, splits head their columns Moving time and Moving pace and laps Elapsed time and Elapsed pace, so it shows that a split leaves pauses out and a lap counts them; laps now list distance before time, as splits do. The summary says Elapsed time instead of Elapsed, and `makerundev laps --help` says it prints elapsed time.
- Tables name each unit once, in the column header, and their cells hold bare figures: the activity list's "Distance (km)", "Pace (min/km)", "Avg HR (bpm)" and "Climb (m)", the splits' and laps' distance and pace, the zones' "Share (%)", and "(TRIMP/day)" over fitness, fatigue and form in the weekly load table. Summary tiles and chart readouts keep the unit beside the figure.
- The activity page groups its summary figures under Time and distance, Heart rate, Power and Running dynamics, so moving and elapsed time sit together and aerobic decoupling sits with heart rate. A group with nothing to show is left out, except Heart rate: an activity recorded without heart rate keeps the group and says "No heart rate was recorded." where it showed a lone `-` for average heart rate. The note to set max and resting heart rate in Settings now sits where Time in zones would be, instead of below the tables.
- The activity list's Sort select reads "Fastest first" and "Slowest first" for the pace column, since it orders rides by speed too.
- Below 768 px the activity list keeps every figure the desktop list shows: the sport leads the date under the name, moving time and climb sit under the distance, and heart rate and TRIMP under the pace, each named by its own line in the column header. A missing heart rate or TRIMP shows `-` instead of leaving its line out, and between 640 and 767 px the list no longer scrolls sideways.
- The Timezone setting's help text says it also sets the times shown across the app, not only which day an activity counts toward in daily training load.
- Until a timezone is saved in Settings, clock times in the activity list, on the activity page and in the Strava and Garmin pages' last sync end in `UTC`, such as `23:30 UTC`, so they no longer pass for local time; the marker goes once a timezone is saved. `makerundev summary` marks its start times the same way: `2026-03-01 07:00 UTC`.
- The activity page names the device a FIT file was recorded on in its usual case, such as `Garmin FR965`, `Garmin Fenix 7S Pro Solar` or `COROS PACE 3`, instead of `garmin fr965`. A Garmin model sold in a regional variant shows without the region (`Garmin FR245`, not `garmin fr245_asia`). `Activity.device` from `makerundev.load`, and `device` in `GET /api/activities` and `GET /api/activities/{id}`, return the same name. A maker or model that fitdecode's FIT profile does not know still shows as the file says. Activities already imported change at start-up.
- **Breaking:** a ride's splits are 5 km long in `makerundev.metrics.splits()` and in `splits` of `GET /api/activities/{id}`; other sports keep 1 km. Pass `every_m=1000` to `splits()` for a ride's kilometres.
- **Breaking:** form now counts the day's training, as fitness and fatigue already did, so on the training load page the tiles, the weekly table and the chart's day readout subtract: form is the fitness shown minus the fatigue shown. Each day's form is what the day after used to show, so it reads lower on a day you train hard. The `form` of `makerundev.metrics.training_load()` and of each day, `today` and week in `GET /api/training-load` changes the same way; for the old value, take the previous day's form (0 on the first day).
- **Breaking:** `metrics.elevation_change` returns `None` instead of `(0.0, 0.0)` when fewer than two altitudes were recorded, and `Summary.elevation_gain_m` and `elevation_loss_m` are then `None` together. In `GET /api/activities` and `GET /api/activities/{id}`, `elevation_gain_m` is `null` for such an activity. Check for `None` or `null` before using the climb.
- The activity page lists a single lap or split, as `makerundev laps` and `makerundev splits` already did, where it left the section out: a file or Strava activity with one lap shows that lap with its elapsed pace, and a run of 1.01 km or less (a ride of 5 km or less) its one split. `laps` and `splits` in `GET /api/activities/{id}` hold that one item where they were empty.
- The activity page is titled by the activity's name when it has one, such as a GPX track name or a Strava or Garmin title, with its sport, date and start time first in the grey line beneath (Running on 14 Nov 2026 at 07:30 · canal.gpx). An unnamed activity keeps its sport and date title, and its browser tab now reads the same instead of the file name. A long name wraps instead of running off a phone screen.

### Fixed

- On phones at least 360 px wide, the top bar's links fit on one row, with Training load shortened to Load, so the bar takes about 93 px above every page instead of 129 px. Each link in the bar answers a tap across a 40 px height.
- September reads `Sep`, like every other month in three letters, in dates across the app and on the training load charts' month labels, where it read `Sept`.
- Below 768 px the activity list shows each activity's name in full, where a long name was cut off after two lines.
- Chart axis labels are readable in dark mode: they were a fixed grey at 3.2:1 against the dark page and now take the secondary text colour in both modes. The fatigue line on the training load page is a darker aqua in light mode, so it stands out from the page at 3.4:1 instead of 2.7:1.
- A run recorded without altitude, such as on a treadmill, shows no climb (`-`) in the activity list, on the activity page and in `makerundev summary`, instead of `0 m`; sorted by climb, it comes last either way. A run whose altitude stays flat still shows `0 m`. Activities already imported change at start-up after migration `0014`; back up the data directory first.
- A run's last split no longer shows a sliver under 10 m, such as the `0.00 km` row a GPX file's few extra millimetres made: a remainder under 10 m now joins the split before it, which keeps its true distance and takes in the remainder's time, in the app, `makerundev splits` and `makerundev.metrics.splits()`. Runs that ended that way show one split fewer; the remainder still counts in the activity's distance and times.
- Climb and descent count a rise or fall of exactly 3 m, as their definition says. Some heights from FIT, GPX and TCX files were read a hair short of each other, so such a rise or fall was dropped. Existing activities are recomputed at start-up, and a few gain some climb and descent.

## [0.9.0] - 2026-11-26

### Added

- The activity page can draw the route over an interactive map you can pan and zoom. It is off until you pick a tile source in the new Map section of Settings: OpenStreetMap, OpenFreeMap (with a dark style in dark mode), your own raster tiles or a MapLibre style, with the attribution your provider asks for, or a local tile file: a Protomaps basemap `.pmtiles` extract you put in the data directory, which this instance serves itself, drawn with a bundled style, icons and font so that no request leaves it ([docs/map.md](docs/map.md) shows how to make one). Under the choice, the page says what the provider learns before you save, and a custom source or tile file is tried in your browser first, with **Save anyway** when that fails. Your browser loads tiles straight from the provider, and the app proxies nothing. With no source, without WebGL2, when a style cannot be loaded, or when the chosen tile file has left the data directory, the route shape shows as before. `GET`, `PUT` and `DELETE /api/map-source` read, pick and remove the source, `GET` lists the `.pmtiles` files in the data directory, and `PUT` takes the chosen one as `file`; `GET /tiles/{name}` serves it; [docs/map.md](docs/map.md) lists the addresses the server accepts. The source is stored in a new table (migration `0013`), added on startup as usual; back up the data directory first.
- `makerundev anonymize FILE OUTPUT` and `makerundev.io.anonymize(data)` now take FIT files, plain, gzipped or zipped, and write a plain FIT copy of the same length. Every position the FIT profile knows moves by the same random rotation of the globe as in a GPX or TCX copy: in records, laps, sessions, splits, course and segment points, weather, GPS metadata, jumps and climbs. A bounding box becomes the box around its four moved corners, which only approximates the moved track: it can be wider, and on a box about 100 km across a point on its edge can land some 250 m outside. Every other byte stays as it was; the file checksum is recomputed when it was right and left alone when it was already wrong, so a broken file stays broken in the same way. A FIT file is refused, and nothing is written, when it is cut short or cannot be read to its end, has bytes after its end, or holds a position with only one coordinate, a bounding box with only one corner or a position field that is not 4 bytes. Positions inside messages or fields the profile does not know, and inside developer fields, cannot be found and are not moved: the command names `unknown messages and fields` and `developer fields` when the file has them, next to device serial, time zone, the new `athlete profile` and `names and notes`, which for FIT means any text field. Look at those before attaching the file.

## [0.8.0] - 2026-11-25

### Added

- The activity list is the first page of the new web app. Each run is a lane: a bar from a common start line shows its distance to scale against the longest run on the page, beside its date, name, sport, moving time, pace, average heart rate and climb. The list pages 50 activities at a time. Light and dark follow your system setting, it fits a phone screen, and every font and script is served by your own instance.
- Search, filter and sort the activity list: by name or file name, a date range in your timezone, sport and distance range, with sortable columns and a TRIMP column. The whole view stays in the address, so it can be bookmarked. `GET /api/activities` takes the matching `q`, `from`, `to`, `sport` (repeatable), `min_distance_m`, `max_distance_m` and `sort` (a field name, with `-` for descending; newest first by default).
- `makerundev-server` from PyPI and the Docker image ship with the web app built in, so running it still needs no Node.
- `GET /api/activities/{id}` returns everything the activity page shows as typed JSON: the summary, power, decoupling, running dynamics, splits, laps, best efforts, time in zones, chart series thinned to about 1,000 points that keep short spikes with their axis ranges, and the route as up to 600 latitude and longitude points, with `route_shape`, the same route projected for drawing. `PUT /api/activities/{id}/exclusion` excludes an activity from VDOT and critical speed or includes it again.
- `POST /api/activities` imports one or more FIT, GPX or TCX files, gzipped or zipped, and returns a result for each file in the order sent: `imported` or `already_imported` with the activity's id, or `failed` with the reason. It answers 200 even when every file failed, so the reasons always come back.
- `GET /api/settings` returns the athlete settings, or `null` before the first save together with the defaults the form starts from, plus where each zone starts in bpm, the highest heart rate recorded and the timezone names the server accepts. `PUT /api/settings` saves them, recomputes TRIMP when heart rate or coefficients change and says for how many activities; an invalid value is refused with 422 and the same message the settings page shows, next to the field it belongs to.
- `GET /api/training-load` returns everything the training load page shows as typed JSON. It has fitness, fatigue, form and TRIMP per local day over `days` of `90`, `180` (the default), `365` or `all`, thinned evenly to 1,000 days for a longer history, and today's row. It also has the weekly table, newest first, the chart's axis ranges, and how many activities fall in the range and how many had no heart rate. Alongside these come VDOT and the effort it comes from, each effort with its local date, and critical speed with D′, its pace and the efforts it was fitted on, or `too_few_efforts` or `no_fit` as the reason it could not be fitted. Before settings are saved, `load` is `null` and performance is still worked out, in UTC. With no activities, both are `null`.
- `makerundev zones --model reserve --resting-hr N` sets zones as a percentage of heart-rate reserve (Karvonen), as the app's zone model can; `--model max` stays the default.
- `makerundev.analysis.analyse` gives an activity's summary, aerobic decoupling, estimated power, time in zones and TRIMP in one call from the runner's inputs, each `None` when unavailable. `metrics.zone_boundaries_bpm` and `metrics.ZoneModel` turn zone thresholds into heart rates for either zone model.
- `GET /api/strava` and `GET /api/garmin` return each connection's status as JSON: whether it is set up, and the last sync's figures, outcome and skipped activities.

### Changed

- **Breaking:** `metrics.trimp` and `metrics.time_in_zones` return `None` for an activity with no heart rate on any recording interval, instead of `0.0` and a row of zeros. Check for `None` before using the result.
- `makerundev-server`: the database stores each sync's outcome as a code instead of its message (migration `0011`) and a facts version for each activity (migration `0012`). It is upgraded on startup as usual; back up the data directory first.
- The activity page moved to the new web app, at the same address. Pace, heart rate and elevation share one crosshair across their charts, the route is drawn as a shape, and splits, laps, time in zones and best efforts follow. The exclusion button saves without a reload.
- **Breaking:** the form route `POST /activities/{id}/exclusion` is gone. Send `{"excluded": true}` or `false` to `PUT /api/activities/{id}/exclusion` instead.
- The first start after upgrading reads every activity's stream and original file once, before the app serves, to bring older activities' laps, best efforts and running dynamics up to date; later starts read nothing. Opening an activity or the training load page no longer writes anything, and an activity whose file cannot be read is logged and left with those figures empty rather than tried again.
- The Garmin page moved to the new web app. It has the same key form, Sync now, sync figures, skipped activities and Remove key. While a sync runs it updates in place every 2 seconds instead of reloading every 5. When Garmin refuses a key, the reason shows next to the field. The form endpoints `POST /garmin/key`, `POST /garmin/sync` and `POST /garmin/remove` are gone; scripts use `PUT /api/garmin/key`, `POST /api/garmin/sync` and `DELETE /api/garmin/key`. The last sync and skipped dates show in the timezone from Settings.
- The training load page moves to the new web app. Fitness and fatigue share one chart, with a crosshair that shows every value of the day under the pointer, and form has its own chart with zero marked. The weekly table is always shown rather than behind "Show as a table", and the chosen range stays in the address.
- Settings moved to the new web app, at the same address, `/settings`. The form is unchanged: max and resting heart rate, TRIMP coefficients, the zone model and where each zone starts, body mass and the timezone. A value that needs fixing is named next to its field, and after a save the page says for how many activities TRIMP was recomputed.
- The import form sits at the top of the activity list again, now in the new app. Choose several files at once; after the import it lists each file as imported, already imported or the reason it failed, with a link to each imported activity, and the list below shows the new runs without a reload.
- **Breaking:** the `/import` page and the form route `POST /activities` are gone. A script that posted files to `POST /activities` now posts the same multipart field `files` to `POST /api/activities`, which answers with JSON: a result per file instead of an HTML page, and 200 even when every file failed.
- **Breaking:** `GET /api/activities` returns one page, `{"items": [...], "total": N}`, instead of a bare list of every activity. It takes `limit` (default 50, at most 200) and `offset` (default 0), and refuses other values with 422; `total` counts every matching activity. Items are newest first, as before, with ties on start time in a stable order. In each item, `avg_heart_rate` and `max_heart_rate` are now `avg_heart_rate_bpm` and `max_heart_rate_bpm`, and `start_time` ends in `Z` instead of `+00:00`. A script that read the whole list now pages through it until it has `total` items. The JSON API follows the convention in `docs/api.md`, and stays unversioned until 1.0.
- The OpenAPI schema at `GET /openapi.json` describes only the JSON API, without the server-rendered pages, and is committed as `apps/server/openapi.json`.
- The Strava page moved to the new web app. It follows a running sync on its own, without reloading, and shows the last sync and skipped activities in the timezone from Settings. Connect, the Strava authorisation and its return to the page work as before.
- **Breaking:** the Strava page's form actions `POST /strava/sync` and `POST /strava/disconnect` are gone and answer 405. Use `POST /api/strava/sync` and `DELETE /api/strava` instead.

## [0.7.0] - 2026-11-23

### Added

- The training load page opens with "Performance, last 6 weeks": current VDOT, from the best qualifying effort, and current critical speed with D′, fitted on the fastest time at each best-effort distance, both from running and trail running activities of the last 42 local days. VDOT names the effort it came from and critical speed lists the efforts it used, each linking to its activity. The section shows before heart-rate settings are saved (in UTC until a timezone is), and a value that cannot be worked out says why. Each run's activity page has an "Exclude from VDOT and critical speed" button for a run whose distance is wrong, such as a GPS spike; it changes nothing else. The app now stores each activity's best efforts, and activities imported before this release get theirs the first time the training load page needs them.
- Body mass in Settings, optional, from 30 to 200 kg. Once it is set, the activity page of a run shows estimated power in W and W/kg, with `-` when the run has no altitude. The activity page also shows average power when the file recorded power, with its W/kg once body mass is set. Estimated power is worked out when the page opens, so changing body mass changes it for every past run without a recompute, and runs imported before this release show it too.
- `makerundev summary --long --body-mass KG` ends each line with estimated power in whole watts, `est. power 234 W`, or `est. power -` when the activity is not a run or has no altitude. Body mass must be from 30 to 200 kg, and `--body-mass` without `--long` is a usage error. Without `--body-mass`, the `--long` line is unchanged. The range is `makerundev.metrics.BODY_MASS_RANGE_KG`, shared with the app's setting, and `makerundev.format.power(watts)` prints watts as both show them.
- `makerundev.metrics.estimated_power(activity, body_mass_kg)`, the running power a power meter would report, in watts, estimated from speed, grade and body mass with van Dijk and van Megen's model: about 234 W for a 70 kg runner at 5:00/km on the flat. It is `None` wherever grade-adjusted pace is, and measured power and `Summary.avg_power` are unchanged.
- Heart-rate zones can be a percentage of heart-rate reserve (Karvonen): pick the zone model in Settings, and each zone starts at resting + (max − resting) × the threshold. Settings also show the heart rate each zone starts at. Existing settings stay on % of max heart rate, so time in zones does not change until the model is switched.
- Activities synced from Strava have laps. Each activity now takes two Strava requests, its streams and its details, so a first sync of a long history takes about twice as many syncs. Activities synced before this release get their laps over the next syncs, after anything new and the backfill.
- `makerundev.io.strava.strava_laps(activity)` maps the laps of a Strava detailed activity onto `Lap`, and `read_strava` reads them when the activity it is given has them.
- `makerundev.format.zone_starts(boundaries_bpm)`, the whole-bpm heart rate each zone from zone 2 starts at, rounded up as `zone_range` labels them.
- Activities keep their name. The app shows the Strava name, the Garmin Connect name or a GPX file's track name in the activity list and on the activity page, and `GET /api/activities` returns it as `name` (`null` when there is none) next to `filename`. A Strava name is no longer lost when a Garmin file replaces the synced activity, and is now kept when Strava matches a file uploaded first. Names that were overwritten before this release cannot be recovered, and a GPX file imported before it keeps showing its file name.
- `makerundev.Activity.name`, the activity's name: a GPX file's first track name or, without one, its metadata name; the Strava activity's name for `read_strava`; `None` for FIT and TCX.
- `makerundev.metrics.critical_speed(efforts)` fits critical speed (m/s) and D′ (m) to a `{distance_m: time_s}` mapping such as `best_efforts` returns, using efforts of 2 to 20 minutes, and returns `makerundev.metrics.CriticalSpeed` or `None`.
- `makerundev.metrics.vdot(distance_m, time_s)`, Jack Daniels' VDOT from one maximal effort, by the Daniels & Gilbert formula. Efforts outside 3 minutes to 5 hours (`makerundev.metrics.VDOT_WINDOW_S`, both ends included), a distance that is not positive or not finite, a NaN time and an effort too slow to give a positive VDOT give `None`. VDOT is the VO2max at average running economy, not the VO2max a watch estimates.
- The activity page shows grade-adjusted pace after Pace and aerobic decoupling after Avg heart rate, for running activities, with `-` when the run has no altitude or no heart rate. Both are worked out from the stored stream when the page opens, so activities imported before this release show them too.
- `makerundev.format.decoupling(percent)`, aerobic decoupling as the CLI and the app print it: `+4.8%`, or `-` for `None`.

### Changed

- Best efforts include 3 km: `makerundev.metrics.best_efforts` returns a `3000.0` key, and `makerundev efforts` and the activity page list it, for any run at least 3 km long. It gives critical speed a third effort inside its 2 to 20 minutes for most runners, who otherwise have only the 1 km and the mile there. The other distances and their times are unchanged.
- `makerundev.metrics.aerobic_decoupling` returns `None` for sports other than running, like grade-adjusted pace, and `makerundev summary --long` prints `decoupling -` for them as 0.6.0 described. Rides, swims and walks that gave a percentage before now give none; runs are unchanged.

## [0.6.0] - 2026-11-22

### Added

- `makerundev summary --long` (`-l`) adds grade-adjusted pace and aerobic decoupling to the end of each line, as `GAP 5:03 /km  decoupling +3.1%`, with `-` for a value the file cannot give (a sport other than running, no altitude or no heart rate).
- `makerundev zones FILE --max-hr N` prints the time in each heart-rate zone with its bpm range and share of the time that has heart rate. `--thresholds` takes ascending percentages of max heart rate (`62.5,75,87.5`, any count), by default 60, 70, 80 and 90 %.
- `makerundev trimp FILE --max-hr N --resting-hr N` prints the Banister TRIMP as a whole number; `--female` uses the female coefficients.
- Both commands exit with status 1 and say so when the file has no heart rate.
- `makerundev.metrics.DEFAULT_ZONE_THRESHOLDS`, the default zone thresholds the app and the CLI share, and `makerundev.format.zone_range(zone, boundaries_bpm)`, the bpm range label of a zone (`under 114 bpm`, `114-132 bpm`, `171 bpm and up`).
- `makerundev laps FILE` prints each lap the watch recorded with its distance, elapsed time and pace. A file with no laps, such as any GPX, prints nothing.
- `makerundev.Lap.pace_s_per_km`, a lap's duration per kilometre with pauses included, which the app and the CLI share.
- `makerundev summary`, `splits` and `laps` take `--units km|mi`, or read it from `MAKERUNDEV_UNITS`. With `mi` they print distance in miles and pace per mile, `splits` splits every mile and `summary --long` prints grade-adjusted pace per mile. Climb stays in metres.
- `makerundev.format.Unit` (`km`, `mi`), which `format.distance` and `format.pace` take, kilometres by default; `Unit.metres` is its length in metres. `makerundev.format.METRES_PER_MILE` is 1609.344.
- `makerundev anonymize FILE OUTPUT` writes a copy of a GPX or TCX file that is safe to attach to a bug report. Every position, and the GPX bounds, moves by one random rotation of the globe of at least 1000 km, written with as many decimals as the most precise coordinate in the file; distances, times, heart rate, comments and every other byte stay as they were, so a parser bug still reproduces. It reads the same plain, gzip and ZIP input as `load()`, writes plain XML, refuses an OUTPUT that exists, and lists what else could identify you (names and notes, author and links, device serial, time zone). FIT files are refused for now. `makerundev.io.anonymize(data)` does the same in code and returns the new bytes, the number of positions and that list.
- `makerundev-server` is published to PyPI with each release, so `uvx makerundev-server` runs the app without a clone. It requires the `makerundev` release of the same version.

### Changed

- `makerundev.format.kilometres` is now `makerundev.format.distance(meters, unit)`; there is no alias.
- `makerundev.format.distance_name` names any whole number of miles (`2 miles`), not only `1 mile`.

### Security

- `makerundev-server` refuses, with 403, any request other than `GET`, `HEAD` and `OPTIONS` that another website makes your browser send, so a page elsewhere can no longer import files, change settings, start a sync, or disconnect Strava or remove the Garmin key behind your back. It trusts the browser's `Sec-Fetch-Site` header, or, from older browsers, compares `Origin` with `Host`. Requests with neither header, from curl or scripts, are unaffected. Behind a reverse proxy, pass the original `Host` header.

## [0.5.0] - 2026-11-21

### Added

- `load()` reads a ZIP holding one FIT, GPX or TCX file, as Garmin Connect's *Export Original* gives it. The file is recognised by its content, not its name. A ZIP with more than one activity file (a bulk export), more than 16 files, a central directory over 64 KB, ZIP64, an entry compressed other than stored or deflated, an encrypted entry or more than 256 MB decompressed is refused with `ActivityFileError`, as is any damaged ZIP. `makerundev.io.unzip(data)` returns the file's name and bytes, or `None` when the data is not a ZIP. The CLI reads ZIPs too.
- `makerundev-server`: upload a single-activity ZIP. It is stored and deduplicated as the file inside, under that file's name, so uploading the ZIP and then the extracted file imports the run once.
- `makerundev-server`: sync from Garmin Connect with your own Garmin Personal API key. The new Garmin page saves the key (checked with Garmin first, never shown again), syncs by hand in the background about one activity a second, lists activities that were skipped, and removes the key. Each activity is downloaded as the original file and imported like an upload, so it has laps, the device and running dynamics. Activities you already have from a file are not downloaded again, and one that came only from Strava is replaced by the Garmin file. Removing the key keeps the imported activities.

### Changed

- `makerundev-server`: the database holds the Garmin key and sync progress (migration `0006`). It is upgraded on startup as usual; back up the data directory first.

## [0.4.0] - 2026-11-21

### Added

- `Activity.laps` holds the laps the watch recorded (auto-lap or the lap button) as `makerundev.Lap`s, with start time, elapsed time and distance as the device reported them. Read from FIT and TCX files; GPX has no laps and Strava laps are not synced yet, so those give none. `Activity.from_rows` takes `laps`.
- `makerundev.metrics.splits(activity, every_m=1000.0)` splits an activity's distance into 1 km splits counted from the start, plus whatever distance remains, with each split's distance, elapsed time, moving time and pace. Works for every sport. The time each boundary is crossed is interpolated between records, and pace is moving time per kilometre, so pauses are left out.
- The record stream has three running dynamics columns, read from FIT files that carry them: `ground_contact_time` (ms), `vertical_oscillation` (mm) and `step_length` (m). They are null for GPX, TCX and Strava.
- `Summary` has `avg_ground_contact_time` (ms), `avg_vertical_oscillation` (mm) and `avg_step_length` (m), weighted over moving intervals like `avg_cadence`, with zeros left out as dropouts. They are `None` when an activity has no running dynamics. Metrics treat a missing stream column as all null, so streams without the running dynamics columns still summarize.
- `makerundev splits FILE` prints each kilometre's distance, moving time and pace.
- `makerundev-server`: the activity page lists the laps of a file with two or more, with each lap's time, distance and pace. Activities imported earlier get their laps from the kept original the first time their page opens.
- `makerundev-server`: the activity page shows average ground contact time, vertical oscillation and step length when the activity has running dynamics. Streams of FIT files imported earlier gain the columns from the kept original the first time they are read, by the activity page or `/api/activities/{id}/records`; GPX, TCX and Strava activities keep streams without them.
- `makerundev-server`: the activity page shows a Splits table, with each kilometre's distance, moving time and pace, above the laps. It is computed when the page opens, so activities imported earlier get it too. Activities of 1 km or less have none.
- `makerundev-server`: the activity page draws the route shape from the GPS track, north up, as an inline SVG with no map tiles. Activities without positions, such as treadmill runs, show none.

### Changed

- `makerundev-server`: the database keeps each activity's laps (migration `0005`). It is upgraded on startup as usual; back up the data directory first.

## [0.3.0] - 2026-11-21

### Added

- `makerundev-server`: sync from Strava with your own Strava API application (`MAKERUNDEV_STRAVA_CLIENT_ID`, `MAKERUNDEV_STRAVA_CLIENT_SECRET`). The new Strava page connects, syncs by hand in the background, lists activities that were skipped, and disconnects. A sync stops short of Strava's rate limits and the next one continues. Activities already imported from files are matched, not duplicated, and synced activities link to "View on Strava".
- `makerundev-server`: `external_source` and `external_id` in `GET /api/activities`.
- `makerundev.io.strava.read_strava(activity, streams)` maps a Strava activity and its streams (as returned by the Strava API) onto the record stream, with no network access of its own. Run cadence is doubled to steps per minute for both feet, as for files. `Activity.source_format` can now be `"strava"`.
- `makerundev-server`: an app icon, as the favicon (light and dark) and the home-screen icon.

### Changed

- `makerundev-server`: the database gains an identity for activities that do not come from a file (migration `0003`). It is upgraded on startup as usual, and no file on disk is renamed; back up the data directory first.
- **Breaking:** the project is renamed from pacelab to makerundev. The PyPI package, the import and the CLI are now `makerundev` (`pip install makerundev`, `from makerundev import load`, `makerundev summary`); the app is `makerundev-server` and its image `ghcr.io/tanhtruong/makerundev-server`. The `pacelab` package and `pacelab-server` image stop at 0.2.0. No metric definition changes.
- `makerundev-server` reads `MAKERUNDEV_DATA_DIR`, `MAKERUNDEV_HOST` and `MAKERUNDEV_PORT`, and names a new database `makerundev.db`. Existing installs keep working: the `PACELAB_` variables are still read when the new one is not set, an existing `pacelab.db` is used where it is, and `compose.yml` keeps the `pacelab-data` volume. With the image, which sets the `MAKERUNDEV_` variables itself, rename any `PACELAB_` variable you override. The Compose service is now `makerundev`; run `docker compose up -d --remove-orphans` once to replace the old container. Compose prefixes the volume with the checkout's folder name, so keep that folder's name, or pass `-p pacelab`, to stay on the same volume.

## [0.2.0] - 2026-11-20

### Added

- `pacelab-server`: a Settings page for max and resting heart rate, TRIMP coefficients, heart-rate zones (as % of max heart rate) and timezone. TRIMP is stored for each activity once heart rate is set, and recomputed when max heart rate, resting heart rate or the coefficients change.
- `pacelab-server`: time in heart-rate zones and TRIMP on the activity page, and a Training load page (`/load`) charting fitness, fatigue and form from daily TRIMP, by local day in the settings' timezone, over 90, 180 or 365 days or all history.
- `pacelab-server`: `trimp` in `GET /api/activities`.

### Changed

- `pacelab-server` shows activity start times in the athlete settings' timezone, and in UTC until settings are saved.
- `pacelab-server` manages its database schema with Alembic migrations and upgrades the database on startup. A data directory from 0.1.0 is upgraded in place with its activities kept; back it up before upgrading, as usual.

## [0.1.0] - 2026-11-19

### Added

- Parse FIT, GPX and TCX files, plain or gzipped, into one per-second record stream in canonical units (UTC, metres, m/s, bpm, steps/min, watts, °C).
- Metrics: summary (distance, elapsed and moving time, pace, heart rate), elevation gain and loss, best efforts from 400 m to the marathon, time in heart-rate zones, TRIMP, aerobic decoupling, and fitness/fatigue/form.
- Metric: grade-adjusted pace for running (Minetti et al. 2002 cost model, grade over a 60 m window), from `grade_adjusted_pace(activity)` and as `Summary.grade_adjusted_pace_s_per_km`. New: no existing values change, but code that builds a `Summary` itself must now pass the new field.
- CLI: `pacelab summary`, `pacelab efforts` and `pacelab export` (CSV or Parquet).
- `pacelab-server`: a self-hosted web app to import files, list activities and see pace, heart-rate and elevation charts, with a read-only JSON API.
- Docker image `ghcr.io/tanhtruong/pacelab-server`, keeping its data in a volume.

[Unreleased]: https://github.com/tanhtruong/makerundev/compare/v0.10.0...HEAD
[0.10.0]: https://github.com/tanhtruong/makerundev/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/tanhtruong/makerundev/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/tanhtruong/makerundev/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/tanhtruong/makerundev/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/tanhtruong/makerundev/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/tanhtruong/makerundev/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/tanhtruong/makerundev/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/tanhtruong/makerundev/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/tanhtruong/makerundev/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/tanhtruong/makerundev/releases/tag/v0.1.0
