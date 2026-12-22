# Garmin Personal API range requests

On 2026-12-22 the public [Personal API Swagger](https://developer.garmin.com/gc-developer-program/personal/swagger-docs/) embedded OpenAPI 3.0.1, API version 1.0.0, with 28 GET paths. The table follows the response references to their nested fields. This is the offline part of [#249](https://github.com/tanhtruong/makerundev/issues/249).

## Published shapes

Dates below are calendar dates in YYYY-MM-DD form. The query endpoints take `startDate` and `endDate`. Braces in the other paths mark path parameters. Limits are per request. A dash means the endpoint has no date range.

| GET | Response fields relevant to makerundev | Documented cap | Oldest date observed |
| --- | --- | --- | --- |
| `/usersummary-service/v2/dailysummaries` | `data[]` with `calendarDate`, `heartRate.restingValue`, `stress.avgLevel`, `bodyBattery.minValue`, `maxValue`, `chargedValue`, `drainedValue`, `latestValue` and `endOfDayValue` | 1 year | Unknown |
| `/sleep-service/sleep/dailySleepSummariesByDate` | Array with `calendarDate`, `sleepTimeSeconds`, `napTimeSeconds`, sleep stages and `sleepScores` | 31 days | Unknown |
| `/hrv-service/hrv/daily/{fromDate}/{toDate}` | `hrvSummaries[]` with `calendarDate`, `lastNightAvg`, `weeklyAvg`, `lastNight5MinHigh` and `baseline`. Also permits 204 | Unspecified | Unknown |
| `/wellness-service/wellness/bodyBattery/reports/daily` | Array with `date`, `charged`, `drained`, `bodyBatteryValuesArray` and descriptors | 31 days | Unknown |
| `/metrics-service/metrics/maxmet/daily/{startDate}/{endDate}` | Array with separate `generic`, `cycling` and `rowing` objects. Each has `calendarDate`, `vo2MaxPreciseValue` and `vo2MaxValue` | Unspecified | Unknown |
| `/weight-service/weight/range/{startDate}/{endDate}` | `dailyWeightSummaries[]` with `summaryDate` and `latestWeight.weight` in kg. `previousDateWeight` and `nextDateWeight` are outside the range | Unspecified. The 364-day cap belongs to the separate `/all` endpoint | Unknown |
| `/biometric-service/heartRateZones/v2` | Array keyed by `sport` with `trainingMethod`, `maxHeartRateUsed`, `restingHeartRateUsed`, `lactateThresholdHeartRateUsed`, `zone1Floor` through `zone5Floor`. Set `generateDefaults=false` to avoid generated values | - | - |

## Request budget

[Garmin's FAQ](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) says the limit varies. [ADR 7](adr/0007-garmin-personal-api-sync.md) observed about ten successive activity requests without a 429 or rate headers. The forum report in #249 cannot establish an allowance for another key.

Using inclusive 31-day windows, 365 days takes 12 ranges. The five sources in [ADR 14](adr/0014-garmin-daily-health.md) cost **60 successful GETs** for a year and **five** for a routine refresh. Querying the separate Body Battery report would add 12 and one respectively. The daily summary already carries the high and low. A Settings preview adds two calls on demand. A token exchange, retries, activity requests and any extra refreshes while filling history are separate. A 31-day query on an endpoint with an unspecified cap is an assumption to verify.

## Still unmeasured

This investigation made **zero authenticated requests**. No real response, first available date, enforced range cap, daily allowance, 429 headers or body was observed. The app's fake sends `Retry-After: 120` to exercise resumption. It cannot establish what Garmin sends.

For the live follow-up, compare populated and empty ranges against each envelope above. Record the last accepted span and the first rejected span separately from the earliest date containing data. Count all requests for that key across activity sync, health, Settings and authentication. Stop at a throttle, record its status, delay headers and redacted error shape, or record the count without throttling. Keep identifiers, key material, headers carrying credentials and personal readings out of this document.
