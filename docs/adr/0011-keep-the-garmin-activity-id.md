# 11. An activity from Garmin keeps its Garmin id

Date: 2026-12-07

## Status

Accepted. Supersedes three clauses of [ADR 7](0007-garmin-personal-api-sync.md): that Garmin ids are not stored, that removing the key cannot tell Garmin's activities apart, and that they cannot be removed in bulk by source.

## Context

ADR 7 made a synced Garmin activity an ordinary file row and stored nothing that ties it to Garmin. That kept the sync small, and it was enough while the file was all the app wanted from Garmin.

0.11.0 and 0.12.0 want more. The activity page should open the same activity on Garmin Connect, as it does for Strava. Garmin's Personal API says things about an activity that its file does not, and every one of those calls is keyed by the activity id: the detail (`/activity-service/activity/{activityId}`) and the workout performed (`/activity-service/activity/{activityId}/workouts`). The listing entry the sync already receives carries Garmin's VO2 max, training load, training effect and time in zone for the activity (`vO2MaxValue`, `activityTrainingLoad`, `aerobicTrainingEffect`, `hrTimeInZone_1` to `_5`), and today it is thrown away once the file is imported. Paths and fields are from the OpenAPI spec behind Garmin's [Swagger page](https://developer.garmin.com/gc-developer-program/personal/swagger-docs/), read on 2026-12-07; none of the calls beyond ADR 7's three was made.

How ids are kept today:

- `activities.external_source` and `external_id` hold Strava's id, under one unique constraint. They are served by the JSON API as `externalSource` and `externalId`.
- A Strava sync stamps that pair onto a **file row** it matches (`strava_sync.py`), so a run recorded on a Garmin watch and uploaded to both services is one row: the Garmin file, with Strava's id.
- The file matcher reads `external_id IS NULL` as "this file is not tied to a Strava activity yet" (`matching.py`).
- A Garmin sync lists only activities newer than `newest_synced` and older than `backfill_before`. Once the backfill is done, an old activity is never listed again.

Three places to keep the Garmin id were weighed:

- **In the shared pair, as Strava's is.** A row holds one pair, so a Garmin file that also matches a Strava activity could keep only one of the two ids. A Garmin id in `external_id` would also make the file matcher treat every Garmin file as already tied to Strava, and Strava sync would import each of those runs a second time.
- **In a table of sources**, one row per activity and provider. It holds any number of ids per activity, but it moves Strava's id out of the columns the matcher, the disconnect and the JSON API read, and changes two public API fields, to serve a second provider whose id never stands in for a file.
- **In its own column.** Strava's id can be all a row has, when no file exists; a Garmin id always comes with the file. The two are not the same kind of thing, and one more nullable column says so.

## Decision

- **The Garmin activity id is stored in its own column**, `activities.garmin_id`, an indexed string, null for a row Garmin has not named. Multiple files from one download can share it (ADR 7). `external_source` and `external_id` stay Strava's, and the JSON API's `externalSource` and `externalId` keep their meaning.
- **Every way a sync recognises an activity sets the id.** A newly imported file, a download whose bytes are already stored (the same `sha256`), and a listing entry matched to an existing file row by start time and distance all leave the row with its Garmin id. A file uploaded by hand that matches a listed activity therefore gains the id too: it is that activity.
- **A row that already has a Garmin id is recognised by it.** The sync checks the id first and falls back to the start-and-distance match only for rows without one. A row never changes its Garmin id; an entry whose only match already carries a different id is treated as unmatched and imported.
- **When several rows match one entry**, the one closest in start time takes the id. The others stay as they are.
- **Rows imported before this decision get their id from one listing-only pass.** Cursors never revisit old activities, so the first sync run after the upgrade walks the whole listing once, newest first, downloads nothing and sets the id on each file row that matches and has none. The pass has its own marker on `garmin_connection`, moves a cursor of its own as it goes, stops on a 429 like any run and resumes from that cursor. For the account of ADR 7's spike it is six listing requests.
- **The listing entry is kept**, as Garmin sent it, gzipped, at `garmin/{garmin_id}.json.gz` in the data directory, written when the id is set. It is kept for what the file lacks; nothing reads it yet. It is not an original: the file stays the original, and the entry is never parsed to build the record stream.
- **The activity page links to Garmin Connect** for a row with a Garmin id, through a `garminUrl` field beside `stravaUrl`. The app makes no request to Garmin when the page is opened; the link is followed only when clicked.
- **Removing the key still keeps the activities, and now keeps their ids and listing entries.** They are the owner's files, and a key pasted later picks up without matching everything again. Removing the key resets the id pass's marker with the other cursors, so a new key runs it once more for rows still without an id.
- **Garmin activities are still read once.** An edit or deletion on Garmin Connect after the sync does not reach the row or its kept entry. A row whose activity was deleted on Garmin keeps an id that leads nowhere.
- **Unchanged from ADR 7:** the file is the original and is hashed after unwrapping, the filename rule, the skip rules, the pacing, and that the library has no Garmin module.

## Consequences

- An activity can hold a Garmin id and a Strava id at once, and the page can link to both.
- A Garmin-specific column is on the activity row. A third provider that hands back ids would add another column, and that is the moment to weigh the sources table again.
- Activities from Garmin can now be told apart, so they could be listed, filtered or removed by source. None of that is decided here.
- The Garmin id is a stable identifier of the owner's activity on Garmin's side. It is in the database, in a filename under the data directory and in the JSON API, and it leaves the instance only when the owner follows the link. An anonymized copy of a file never held it and still does not.
- Per-activity calls to the Personal API become possible. Whether any is made is for a later decision, since Garmin publishes no rate limit and each call costs one request per activity.
- The first sync after the upgrade is longer by the listing pass: one request per 99 activities, a second apart.
- Listing entries add a file per Garmin activity to the data directory, a few kilobytes each, that a backup must include.
