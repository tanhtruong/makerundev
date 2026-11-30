import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { AppProvider } from "@/app/provider";
import { createAppRouter } from "@/app/router";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { SettingsView } from "@/lib/api/model/settings-view.gen";
import { server } from "@/testing/server";

function detail(overrides: Partial<ActivityDetail>): ActivityDetail {
  return {
    id: 7,
    name: null,
    filename: "ride.fit",
    sport: "cycling",
    device: null,
    source_format: "fit",
    start_time: "2026-03-01T07:00:00Z",
    distance_m: 20000,
    elapsed_s: 3600,
    moving_s: 3600,
    pace_s_per_km: 180,
    avg_heart_rate_bpm: 140,
    max_heart_rate_bpm: 160,
    elevation_gain_m: 100,
    trimp: 50,
    external_source: null,
    external_id: null,
    strava_url: null,
    is_running: false,
    settings_set: true,
    body_mass_kg: 70,
    counts_for_performance: false,
    excluded_from_performance: false,
    grade_adjusted_pace_s_per_km: 175,
    aerobic_decoupling_percent: 3.2,
    avg_power_w: 210,
    avg_power_w_per_kg: 3,
    estimated_power_w: 190,
    estimated_power_w_per_kg: 2.71,
    running_dynamics: { ground_contact_time_ms: null, vertical_oscillation_mm: null, step_length_m: null },
    splits: [],
    laps: [],
    best_efforts: [],
    zones: [],
    series: [],
    series_bounds: { pace_s_per_km: null, heart_rate_bpm: null, altitude_m: null },
    pace_window_s: 30,
    route: null,
    route_shape: null,
    ...overrides,
  };
}

function settingsIn(timezone: string | null) {
  const view: SettingsView = {
    settings:
      timezone === null
        ? null
        : {
            max_heart_rate_bpm: 190,
            resting_heart_rate_bpm: 50,
            trimp_coefficients: "male",
            zone_model: "max_hr_percent",
            zone_thresholds_percent: [60, 70, 80, 90],
            body_mass_kg: 70,
            timezone,
          },
    defaults: {
      trimp_coefficients: "male",
      zone_model: "max_hr_percent",
      zone_thresholds_percent: [60, 70, 80, 90],
      timezone: "Europe/Copenhagen",
    },
    zone_starts_bpm: null,
    highest_heart_rate_bpm: null,
    timezones: [],
  };
  return http.get("/api/settings", () => HttpResponse.json(view));
}

function renderActivity(activity: ActivityDetail, timezone: string | null) {
  server.use(
    http.get("/api/activities/7", () => HttpResponse.json(activity)),
    settingsIn(timezone),
  );
  const router = createAppRouter(createMemoryHistory({ initialEntries: ["/activities/7"] }));
  render(
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>,
  );
}

describe("the activity page", () => {
  it.each([
    ["America/New_York", "Cycling on 1 Mar 2026 at 02:00"],
    [null, "Cycling on 1 Mar 2026 at 07:00"],
  ])("shows the start in the athlete's timezone (%s), not the browser's", async (timezone, heading) => {
    renderActivity(detail({}), timezone);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(heading);
  });

  it.each([
    [
      "a ride leaves out the running-only figures",
      detail({}),
      ["Distance", "Moving time", "Pace", "Avg power", "Avg heart rate", "Climb", "Elapsed time", "TRIMP"],
    ],
    [
      "a run shows grade-adjusted pace, estimated power and decoupling",
      detail({ sport: "running", is_running: true }),
      [
        "Distance",
        "Moving time",
        "Pace",
        "Grade-adjusted pace est.",
        "Avg power",
        "Estimated power",
        "Avg heart rate",
        "Aerobic decoupling",
        "Climb",
        "Elapsed time",
        "TRIMP",
      ],
    ],
  ])("%s", async (_, activity, terms) => {
    renderActivity(activity, "Europe/Copenhagen");

    const summary = await screen.findByLabelText("Summary");

    expect(
      within(summary)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(terms);
  });

  it("puts a split's moving time and a lap's elapsed time under headings that name them", async () => {
    renderActivity(
      detail({
        splits: [{ distance_m: 1000, moving_s: 325, elapsed_s: 420, pace_s_per_km: 325 }],
        laps: [{ number: 1, distance_m: 1600, elapsed_s: 600, pace_s_per_km: 375 }],
      }),
      "Europe/Copenhagen",
    );

    const grid = (name: string) =>
      within(screen.getByRole("region", { name }))
        .getAllByRole("row")
        .map((row) => Array.from(row.querySelectorAll("th, td"), (cell) => cell.textContent));

    expect(await screen.findByRole("region", { name: "Splits" })).toBeInTheDocument();
    expect(grid("Splits")).toEqual([
      ["Split", "Distance (km)", "Moving time", "Moving pace (min/km)"],
      ["1", "1.00", "5:25", "5:25"],
    ]);
    expect(grid("Laps")).toEqual([
      ["Lap", "Distance (km)", "Elapsed time", "Elapsed pace (min/km)"],
      ["1", "1.60", "10:00", "6:15"],
    ]);
  });

  it.each([
    [
      "names the paces beyond the axis",
      [21, 250, 260, 300, 1667],
      "4:10 /km - 5:00 /km · 0:21 /km and 27:47 /km off scale",
    ],
    ["names no pace when every one fits the axis", [250, 260, 300], "4:10 /km - 5:00 /km"],
  ])("the pace chart's caption %s", async (_, paces, caption) => {
    renderActivity(
      detail({
        sport: "running",
        is_running: true,
        series: paces.map((pace, index) => ({
          distance_m: index * 100,
          elapsed_s: index * 30,
          pace_s_per_km: pace,
          heart_rate_bpm: null,
          altitude_m: null,
        })),
        series_bounds: { pace_s_per_km: { low: 250, high: 300 }, heart_rate_bpm: null, altitude_m: null },
      }),
      "Europe/Copenhagen",
    );

    expect((await screen.findByTestId("pace_s_per_km-readout")).textContent).toBe(caption);
  });
});
