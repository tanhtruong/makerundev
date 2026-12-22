import { expect, it } from "vitest";

import { trendBounds, trendDates } from "./trend-axis";

it("keeps a minute of pace or 5 km/h of speed visible and excludes negative duration", () => {
  expect(trendBounds(300, 301, "pace")).toEqual([270.5, 330.5]);
  const [low, high] = trendBounds(8, 8.1, "speed");
  expect((high - low) * 3.6).toBeCloseTo(5);
  expect(trendBounds(0, 0, "duration")[0]).toBe(0);
});

it("places month boundaries at local midnight on both sides of daylight saving", () => {
  const ticks = trendDates(
    Date.parse("2026-02-28T15:00:00Z"),
    Date.parse("2026-05-01T04:00:00Z"),
    1000,
    "America/Los_Angeles",
  );
  expect(ticks.map((t) => new Date(t.value).toISOString())).toEqual([
    "2026-03-01T08:00:00.000Z",
    "2026-04-01T07:00:00.000Z",
  ]);
});
