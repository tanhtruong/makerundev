# 13. A row behind the parser version is re-read from its original at start-up

Date: 2026-12-07

## Status

Accepted. Extends [ADR 10](0010-stored-facts-catch-up-at-start-up.md).

## Context

ADR 10 gave each activity row a facts version. At start-up a row behind it has its stored facts worked out again, and the source for that is the **stored stream**: the Parquet file the parser wrote when the activity was imported. From the original, catch-up takes only the device and the laps.

That is right for a change in how a fact is computed, and wrong for a change in what the parser reads. A stored stream holds what the parser of its day knew. When running dynamics arrived, `facts.py` gained a special case: a FIT row whose stream lacks the three columns has them copied in from a fresh parse, if the fresh parse still has the same timestamps, and left empty if not. 0.11.0 teaches the parser three more stream columns, and pauses, lap triggers, sensors, workout steps and the device's own figures (ADR 12). Each would need its own special case, and each would run on every facts bump for ever.

The original is kept byte for byte for exactly this: a file row's original is the uploaded file, and a Strava row's is the gzipped JSON of the activity and its streams, which `read_strava` maps onto an activity.

Re-reading every original on every facts bump would be the simplest rule, with one version and one path. Measured on 205 generated demo activities (`make demo`, about 900 records and 31 KB each, on an Apple M5 Pro): parsing all the originals took 4.8 s, reading all the stored streams took 0.20 s, a factor of 24. Real watch files are larger, record every second and hold many more message types; they have not been measured. A facts bump that only changes arithmetic should not pay that on every activity of a large library on a small server.

Three ways to know when to re-read were weighed:

- **One version; every catch-up re-reads the original.** Simplest, and 24 times the work for a change that never needed the file.
- **Re-read when the stored stream's columns differ from the schema.** No version to remember, but it sees only new stream columns. A new lap field, a corrected unit or a changed sport mapping leaves the columns as they were.
- **A parser version beside the facts version.** One more number, bumped by the change that needs it.

## Decision

- **Each activity row records the parser version its stream was written under**, in `activities.parser_version`. The current version is `PARSER_VERSION`, an integer next to `FACTS_VERSION` in `makerundev_server/facts.py`. The migration that adds the column starts existing rows at 0, so the first start after the upgrade re-reads every activity once.
- **A row behind the parser version is re-read from its original**, at start-up, in the same pass as ADR 10's catch-up and before the app serves. The original is parsed as an import would parse it, the stored stream is replaced with the fresh one, everything the parser yields is set on the row, and the stored facts are then worked out from the fresh stream. The row is stamped with both current versions.
- **A row behind only the facts version is worked out from its stored stream**, as before. Its original is not opened.
- **`facts.py` still owns all of it.** The re-read goes through the same writer as an import, so an imported row and a re-read row cannot differ. The running-dynamics special case and its timestamp comparison are removed: a stream is replaced whole, never patched column by column.
- **A re-read sets what the parser yields and nothing else.** Sport, start time, device, laps, and the data ADR 12 adds are replaced. The name, the filename, the exclusion from performance, the Strava and Garmin ids, `imported_at`, `sha256` and the storage key are the owner's or the import's, and stay.
- **A Strava row is re-read the same way**, from its stored JSON through `read_strava`. Laps that were never fetched from Strava stay unset, not empty, so the sync's lap phase still finds the row.
- **A row whose original cannot be re-read keeps its stream and facts and is stamped current**, as ADR 10 rules for a row that cannot catch up. The original is missing, is no longer accepted by the parser, or parses to no records. Columns of `STREAM_SCHEMA` its stream lacks are added to it empty. It is logged with its id and not tried again until the next parser bump. Start-up never fails for one bad file.
- **The stream is replaced before the row is committed**, through a temporary file and a rename. A start-up stopped between the two finds the row still behind and re-reads it again; the result is the same.
- **A change to what a parser reads bumps `PARSER_VERSION`** in the same pull request: a new stream column, a new field of the model, a corrected unit, a changed mapping. A change to how a fact is computed from the stream bumps `FACTS_VERSION` only. A test pins `PARSER_VERSION` to the names of the stream's columns and the model's fields, so adding either without the bump fails; a changed value under an unchanged name is left to review.
- **Start-up logs its progress** while it re-reads: how many rows are behind, then a line every hundred. The app does not serve until it is done, so no read ever sees a mix of old and new streams, and every stored stream holds every column of `STREAM_SCHEMA`.

## Consequences

- A parser improvement reaches activities imported years ago with no code beyond the version bump.
- The first start after an upgrade that bumps the parser version is slower once, by a full parse of every original. On the demo data that is about 23 ms an activity; the figure for real watch files is pending and belongs in the pull request that builds this. The container has no health check that would stop it mid-way; an orchestrator with a short start-up timeout needs it raised for that one start.
- A stream can change under a row when the parser is corrected: distance, moving time and every fact derived from them follow. A parser bump that shifts figures for existing data says so in the changelog, as a changed metric definition does.
- A row whose original is gone keeps the values of an older parser, with the newer columns empty and the data beyond the stream unset. Nothing on the page says so; the log does.
- An original that was accepted once and is refused by a stricter parser stays imported, with its old stream. Tightening the parser never removes an activity.
- Two versions have to be bumped with care. Bumping the wrong one costs either a needless re-read or a stale stream; the test catches the commonest case.
- Whether to re-read in the background while serving was left out: reads would see rows of two parser versions, and the writer lock would be held for the whole pass. It is the thing to revisit if measured start-up times on real libraries turn out to be long.
