import { describe, expect, it } from "vitest";

import { clockTicks, monthTicks, valueTicks } from "@/lib/ticks";

describe("valueTicks", () => {
  it("places at most the asked number of ticks on round values inside the range", () => {
    expect(valueTicks(12.4, 48.9, 4)).toEqual([
      { value: 20, label: "20" },
      { value: 30, label: "30" },
      { value: 40, label: "40" },
    ]);
    expect(valueTicks(0, 8.99, 5).map((tick) => tick.label)).toEqual(["0", "2", "4", "6", "8"]);
    expect(valueTicks(-23.6, 14.2, 4).map((tick) => tick.label)).toEqual(["-20", "-10", "0", "10"]);
  });

  it("shows only the decimals a step below one needs, on exact values", () => {
    expect(valueTicks(0.31, 0.93, 4)).toEqual([
      { value: 0.4, label: "0.4" },
      { value: 0.6, label: "0.6" },
      { value: 0.8, label: "0.8" },
    ]);
    expect(valueTicks(0, 1.23, 4).map((tick) => tick.label)).toEqual(["0.0", "0.5", "1.0"]);
  });
});

describe("clockTicks", () => {
  it("marks the hours of an all-day activity without crowding the axis", () => {
    expect(clockTicks(0, 9 * 3600, 5).map((tick) => tick.label)).toEqual([
      "0:00",
      "2:00:00",
      "4:00:00",
      "6:00:00",
      "8:00:00",
    ]);
  });
  it("steps pace on the clock and reads it as minutes and seconds", () => {
    expect(clockTicks(268.3, 334.9, 4)).toEqual([
      { value: 270, label: "4:30" },
      { value: 300, label: "5:00" },
      { value: 330, label: "5:30" },
    ]);
    expect(clockTicks(299, 301, 4).map((tick) => tick.label)).toEqual(["4:59", "5:00", "5:01"]);
  });
});

describe("monthTicks", () => {
  it("marks the first of each month, with the year on the first tick and on January", () => {
    expect(monthTicks("2026-06-04", "2026-11-30", 8)).toEqual([
      { value: Date.UTC(2026, 6, 1), label: "Jul 2026" },
      { value: Date.UTC(2026, 7, 1), label: "Aug" },
      { value: Date.UTC(2026, 8, 1), label: "Sep" },
      { value: Date.UTC(2026, 9, 1), label: "Oct" },
      { value: Date.UTC(2026, 10, 1), label: "Nov" },
    ]);
    expect(monthTicks("2025-11-15", "2026-03-10", 8).map((tick) => tick.label)).toEqual([
      "Dec 2025",
      "Jan 2026",
      "Feb",
      "Mar",
    ]);
  });

  it("steps to quarters, half years and then years when months would crowd", () => {
    expect(monthTicks("2025-01-10", "2026-11-30", 8).map((tick) => tick.label)).toEqual([
      "Apr 2025",
      "Jul",
      "Oct",
      "Jan 2026",
      "Apr",
      "Jul",
      "Oct",
    ]);
    expect(monthTicks("2025-09-28", "2026-11-30", 3).map((tick) => tick.label)).toEqual(["Jan 2026", "Jul"]);
    expect(monthTicks("2020-01-01", "2026-11-30", 8)).toEqual(
      [2020, 2021, 2022, 2023, 2024, 2025, 2026].map((year) => ({ value: Date.UTC(year, 0, 1), label: String(year) })),
    );
  });

  it("names the first day when no month starts inside the range", () => {
    expect(monthTicks("2026-11-14", "2026-11-30", 8)).toEqual([
      { value: Date.UTC(2026, 10, 14), label: "14 Nov 2026" },
    ]);
  });
});
