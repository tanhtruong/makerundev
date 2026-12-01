import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import {
  calendarDay,
  decoupling,
  distance,
  distanceName,
  duration,
  form,
  groundContact,
  heartRate,
  type Metric,
  metres,
  pace,
  powerPerKg,
  power,
  speed,
  stepLength,
  trainingLoad,
  trimp,
  UNITS,
  vdot,
  verticalOscillation,
  withUnit,
  zoneRange,
  zoneShare,
} from "@/lib/format";

type Row = { unit: string | null; cases: { args: (number | null)[]; shows: string }[] };

const CASES = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../../packages/makerundev/tests/format_cases.json"), "utf8"),
) as Record<Metric, Row>;

const FIGURES = {
  distance,
  duration,
  pace,
  speed,
  heart_rate: heartRate,
  metres,
  trimp,
  training_load: trainingLoad,
  form,
  decoupling,
  power,
  power_per_kg: powerPerKg,
  ground_contact: groundContact,
  vertical_oscillation: verticalOscillation,
  step_length: stepLength,
  vdot,
  zone_share: zoneShare,
  distance_name: distanceName,
} satisfies Record<Metric, (...args: never[]) => string>;

describe("every metric shows as GLOSSARY.md's precision table says, as makerundev.format does", () => {
  it.each(
    Object.entries(CASES).flatMap(([metric, row]) =>
      row.cases.map((testCase) => [metric as Metric, testCase.args, testCase.shows] as const),
    ),
  )("%s(%j) shows %s", (metric, args, shows) => {
    const figure = (FIGURES[metric] as (...values: (number | null)[]) => string)(...args);
    expect(withUnit(metric, figure)).toBe(shows);
  });

  it("names the header unit of every metric in the table", () => {
    expect(UNITS).toEqual(Object.fromEntries(Object.entries(CASES).map(([metric, row]) => [metric, row.unit])));
  });
});

describe("zone ranges", () => {
  it.each([
    [null, 110, "up to 110 bpm"],
    [111, 134, "111-134 bpm"],
    [135, null, "135 bpm and up"],
  ])("zoneRange(%s, %s) is %s", (low, high, expected) => {
    expect(zoneRange(low, high)).toBe(expected);
  });
});

describe("calendar dates", () => {
  it("shows a calendar date as the date it names, also in a zone behind UTC", async () => {
    expect([calendarDay("2026-03-01"), calendarDay("2026-09-25"), calendarDay("2026-12-31")]).toEqual([
      "1 Mar 2026",
      "25 Sep 2026",
      "31 Dec 2026",
    ]);
    const zone = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      vi.resetModules();
      const behindUtc = await import("@/lib/format");
      expect(behindUtc.calendarDay("2026-03-01")).toBe("1 Mar 2026");
    } finally {
      process.env.TZ = zone;
      vi.resetModules();
    }
  });
});
