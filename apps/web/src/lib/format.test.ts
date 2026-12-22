import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import {
  hrv,
  healthScore,
  vo2Max,
  weight,
  calendarDay,
  trainingEffect,
  calories,
  exerciseLoad,
  humidity,
  legSpringStiffness,
  temperature,
  cadence,
  cyclingCadence,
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
  sport,
  stepLength,
  trainingLoad,
  trimp,
  UNITS,
  vdot,
  verticalOscillation,
  verticalRatio,
  groundContactBalance,
  respirationRate,
  withUnit,
  zoneRange,
  zoneShare,
} from "@/lib/format";

type Arg = number | string | null;
type Row = { unit: string | null; cases: { args: Arg[]; shows: string }[] };

const CASES = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../../packages/makerundev/tests/format_cases.json"), "utf8"),
) as Record<Metric, Row>;

const FIGURES = {
  distance,
  duration,
  swim_pace: duration,
  pace,
  speed,
  hrv,
  health_score: healthScore,
  vo2_max: vo2Max,
  weight,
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
  vertical_ratio: verticalRatio,
  ground_contact_balance: groundContactBalance,
  respiration_rate: respirationRate,
  humidity,
  leg_spring_stiffness: legSpringStiffness,
  temperature,
  cadence,
  cycling_cadence: cyclingCadence,
  training_effect: trainingEffect,
  exercise_load: exerciseLoad,
  calories,
  vdot,
  zone_share: zoneShare,
  distance_name: distanceName,
  zone_range: zoneRange,
  sport,
} satisfies Record<Metric, (...args: never[]) => string>;

describe("every metric shows as the glossary's precision table says, as makerundev.format does", () => {
  it.each(
    Object.entries(CASES).flatMap(([metric, row]) =>
      row.cases.map((testCase) => [metric as Metric, testCase.args, testCase.shows] as const),
    ),
  )("%s(%j) shows %s", (metric, args, shows) => {
    const figure = (FIGURES[metric] as (...values: Arg[]) => string)(...args);
    expect(withUnit(metric, figure)).toBe(shows);
  });

  it("names the header unit of every metric in the table", () => {
    expect(UNITS).toEqual(Object.fromEntries(Object.entries(CASES).map(([metric, row]) => [metric, row.unit])));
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
