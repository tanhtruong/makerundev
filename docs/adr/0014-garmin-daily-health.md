# 14. Daily health data from Garmin

Date: 2026-12-22

## Status

Accepted for offline implementation. Live range and allowance measurements remain open in [#249](https://github.com/tanhtruong/makerundev/issues/249).

## Context

A rest day can have a weight and a night of sleep. Garmin can also revise last night's results. An activity row has neither the right date nor the right lifetime for these readings. The [range investigation](../garmin-health-findings.md) gives the published shapes, the evidence for pacing and the cost of a year.

## Decision

The server owns Garmin HTTP, response parsing, storage and sync. The activity library remains independent. Use one row keyed by `day` (an ISO calendar date), on the day the API supplies. Never shift the date through UTC. The athlete's timezone determines today, with UTC as the fallback. All readings are nullable. Keep zero when valid. Never interpolate a missing day.

| Garmin figure | Stored field | Unit | Source within its daily response |
| --- | --- | --- | --- |
| Sleep | `sleep_s` | seconds | Sleep summaries, `sleepTimeSeconds` |
| Overnight HRV | `hrv_ms` | ms | HRV, `hrvSummaries[].lastNightAvg` |
| Resting heart rate | `resting_heart_rate_bpm` | bpm | Daily summaries, `data[].heartRate.restingValue` |
| Body Battery high and low | `body_battery_high`, `body_battery_low` | points | Daily summaries, `data[].bodyBattery.maxValue` and `minValue` |
| Average stress | `average_stress` | points | Daily summaries, `data[].stress.avgLevel` |
| VO2 max | `vo2_max_ml_per_kg_min` | mL/kg/min | MaxMet, `generic.vo2MaxPreciseValue` with `generic.vo2MaxValue` as fallback |
| Weight | `weight_kg` | kg | Weight range, `dailyWeightSummaries[].latestWeight.weight` |

Keep successful range bodies compressed in the data directory under `garmin/health/`, separate from activity originals. Store no request headers. These files can contain private fields beyond the readings shown. Only daily figures are served to the browser. Deleting the connection stops imports and retains the owner's readings and originals.

### Sync

The owner starts health sync separately on the Garmin page. Saving a key or syncing activities alone does not download health records. Use the same key, token exchange, one-second pacing, single active Garmin worker and 429 handling as activity sync. Keep independent progress so a pause in one cannot move the other's cursor.

Fetch the latest 365 dates newest first, five endpoints per window of at most 31 dates, including both ends. The first year takes 60 GETs. Bound each run to ten health GETs, the size of the short unthrottled observation in ADR 7. This is an application limit, with no promise about a daily allowance. Continue unfinished work on request. Record completed sources atomically with the readings for that range. On a 429 stop immediately, show any retry time and resume at the outstanding source. Check the connection again before saving a response.

On a fresh run, refresh from the earlier of six days ago and the last fully synced date through today, inclusive. For a long absence, split the gap into the same bounded windows. Resume a paused window before scheduling any refresh. Five GETs suffice on an ordinary day. A returned date replaces the figures owned by that endpoint only. An omitted day or an HRV 204 leaves existing readings untouched and advances progress. Repeated syncs update revised sleep without duplicating a day. Missing values are gaps in the charts. Compare today to the mean of available readings in the previous 28 calendar days.

### Scope

Link Health in navigation only once readings exist. Show the same calendar days under training load. Importing zone settings and weight into the athlete profile requires a separate preview and explicit selection before the usual save. Daily sync never changes Settings or TRIMP.

The preview shows one sport with running preferred, then default, cycling, swimming or rowing. It requests no generated defaults. Copy each selected zone start in whole bpm as an override of the percentage model in [ADR 5](0005-athlete-settings.md). Clearing an override restores its percentage. This preserves exact boundaries without converting from bpm to a rounded percentage. A zone 1 floor adds a band below zone 1 so recorded time still adds up. Lactate threshold heart rate is optional and kept for reference. The existing settings save remains responsible for recomputing TRIMP.

Leave nutrition, menstrual cycle, hydration, SpO2 and fitness age out of the model. Omit intraday Body Battery reports because the daily summary carries both extremes. Keep Garmin VO2 max separate from makerundev's VDOT.

## Consequences

The owner can read previously synced days offline. A first year takes several runs. Request sizes and pacing may need adjustment once the live measurements are available. Backups must protect the originals as well as the database.
