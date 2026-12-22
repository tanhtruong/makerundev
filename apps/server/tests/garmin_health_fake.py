import datetime as dt

import httpx2


class FakeHealth:
    def __init__(self):
        self.zones = []
        self.previous_weight = None
        self.days: dict[str, dict] = {}
        self.calls: list[tuple[str, str, str]] = []
        self.empty_hrv = False
        self.after_read = None

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        url = request.url
        path = url.path
        if path == "/biometric-service/heartRateZones/v2":
            assert url.params["generateDefaults"] == "false"
            return httpx2.Response(200, json=self.zones)
        sources = {
            "/usersummary-service/v2/dailysummaries": "summary",
            "/sleep-service/sleep/dailySleepSummariesByDate": "sleep",
            "/hrv-service/hrv/daily": "hrv",
            "/metrics-service/metrics/maxmet/daily": "vo2",
            "/weight-service/weight/range": "weight",
        }
        if path in sources:
            start, end = url.params["startDate"], url.params["endDate"]
        else:
            path, start, end = path.rsplit("/", 2)
        source = sources[path]
        assert 0 <= (dt.date.fromisoformat(end) - dt.date.fromisoformat(start)).days < 31
        self.calls.append((source, start, end))
        if self.after_read:
            self.after_read()
        if self.empty_hrv and source == "hrv":
            return httpx2.Response(204)
        rows = [
            fields[source]
            for day, fields in self.days.items()
            if start <= day <= end and source in fields
        ]
        if source == "weight" and self.previous_weight:
            return httpx2.Response(
                200, json={"dailyWeightSummaries": rows, "previousDateWeight": self.previous_weight}
            )
        envelope = {"summary": "data", "hrv": "hrvSummaries", "weight": "dailyWeightSummaries"}.get(
            source
        )
        return httpx2.Response(200, json={envelope: rows} if envelope else rows)

    def report(self, day: str):
        self.days[day] = {
            "summary": {
                "calendarDate": day,
                "heartRate": {"restingValue": 49},
                "stress": {"avgLevel": 0},
                "bodyBattery": {"maxValue": 86, "minValue": 24},
            },
            "hrv": {"calendarDate": day, "lastNightAvg": 68, "weeklyAvg": 61},
            "sleep": {"calendarDate": day, "sleepTimeSeconds": 27600, "napTimeSeconds": 1200},
            "vo2": {
                "generic": {"calendarDate": day, "vo2MaxPreciseValue": 52.3, "vo2MaxValue": 52}
            },
            "weight": {"summaryDate": day, "latestWeight": {"calendarDate": day, "weight": 68.25}},
        }
