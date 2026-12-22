import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { AppProvider } from "@/app/provider";
import { createAppRouter } from "@/app/router";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { SettingsView } from "@/lib/api/model/settings-view.gen";
import { server } from "@/testing/server";

const noSensors = {
  cadence_spm: null,
  cadence_rpm: null,
  power_w: null,
  ground_contact_time_ms: null,
  vertical_oscillation_mm: null,
  step_length_m: null,
  vertical_ratio_percent: null,
  ground_contact_balance_percent: null,
  respiration_rate_breaths_per_min: null,
  temperature_c: null,
};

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
    speed_mps: 1000 / 180,
    shows_speed: true,
    avg_heart_rate_bpm: 140,
    max_heart_rate_bpm: 160,
    elevation_gain_m: 100,
    trimp: 50,
    external_source: null,
    external_id: null,
    strava_url: null,
    garmin_url: null,
    is_running: false,
    settings_set: true,
    body_mass_kg: 70,
    counts_for_performance: false,
    excluded_from_performance: false,
    grade_adjusted_pace_s_per_km: 175,
    aerobic_decoupling_percent: 3.2,
    elevation_loss_m: null,
    avg_cadence_spm: null,
    max_cadence_spm: null,
    avg_cadence_rpm: null,
    max_cadence_rpm: null,
    max_power_w: null,
    avg_temperature_c: null,
    avg_respiration_rate_breaths_per_min: null,
    avg_power_w: 210,
    avg_power_w_per_kg: 3,
    estimated_power_w: 190,
    estimated_power_w_per_kg: 2.71,
    running_dynamics: {
      vertical_ratio_percent: null,
      ground_contact_balance_percent: null,
      ground_contact_time_ms: null,
      vertical_oscillation_mm: null,
      step_length_m: null,
    },
    splits: [],
    laps: [],
    workout: null,
    device_figures: null,
    sensors: [],
    pauses: [],
    pause_markers: [],
    best_efforts: [],
    zones: [],
    series_axis: "distance",
    series: [],
    series_bounds: { ...noSensors, pace_s_per_km: null, speed_mps: null, heart_rate_bpm: null, altitude_m: null },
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

function renderActivity(activity: ActivityDetail, timezone: string | null, url = "/activities/7") {
  server.use(
    http.get("/api/activities/7", () => HttpResponse.json(activity)),
    settingsIn(timezone),
  );
  const router = createAppRouter(createMemoryHistory({ initialEntries: [url] }));
  render(
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>,
  );
}

describe("the activity page", () => {
  it.each([
    ["America/New_York", "Cycling on 1 Mar 2026 at 02:00"],
    [null, "Cycling on 1 Mar 2026 at 07:00 UTC"],
  ])("titles an unnamed activity by its sport and start in the athlete's timezone (%s)", async (timezone, heading) => {
    renderActivity(detail({}), timezone);

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(heading);
    expect(document.title).toBe(`${heading} - makerundev`);
    expect(screen.getByText("ride.fit")).toBeInTheDocument();
  });

  it("titles a named activity by its name, with its sport and start in the athlete's timezone beneath", async () => {
    renderActivity(detail({ name: "Canal tempo" }), "America/New_York");

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("Canal tempo");
    expect(screen.getByText("Cycling on 1 Mar 2026 at 02:00 · ride.fit")).toBeInTheDocument();
    expect(document.title).toBe("Canal tempo - makerundev");
  });

  it("links an activity to Garmin Connect and Strava only when it holds their ids", async () => {
    renderActivity(
      detail({
        sensors: [
          { kind: "heart_rate", name: "Garmin", battery: "good" },
          { kind: "footpod", name: "Garmin", battery: null },
          { kind: "footpod", name: null, battery: null },
        ],
        garmin_url: "https://connect.garmin.com/modern/activity/21",
        strava_url: "https://www.strava.com/activities/8",
      }),
      null,
    );

    expect((await screen.findByRole("link", { name: "View on Garmin Connect" })).getAttribute("href")).toBe(
      "https://connect.garmin.com/modern/activity/21",
    );
    expect(screen.getByText(/Garmin \(heart rate\) · Garmin \(footpod\) · footpod/)).toBeVisible();
    expect(screen.getByRole("link", { name: "View on Strava" }).getAttribute("href")).toBe(
      "https://www.strava.com/activities/8",
    );
  });

  it("offers no outside link for a file uploaded by hand", async () => {
    renderActivity(detail({}), null);

    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText(/View on/)).toBeNull();
  });

  it("leaves out a file name that repeats the activity's name", async () => {
    renderActivity(detail({ name: "Lunch Ride", filename: "Lunch Ride" }), "America/New_York");

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("Lunch Ride");
    expect(screen.getByText("Cycling on 1 Mar 2026 at 02:00")).toBeInTheDocument();
  });

  it.each([
    [
      "a ride groups its figures and leaves out the running-only ones",
      detail({}),
      [
        ["Time and distance", ["Distance", "Moving time", "Elapsed time", "Speed", "Climb"]],
        ["Heart rate", ["Avg heart rate", "TRIMP"]],
        ["Power", ["Avg power"]],
      ],
    ],
    [
      "a run groups grade-adjusted pace, decoupling, estimated power and running dynamics",
      detail({
        sport: "running",
        is_running: true,
        shows_speed: false,
        avg_cadence_spm: 170,
        max_cadence_spm: 182,
        max_power_w: 345,
        elevation_loss_m: 0,
        avg_temperature_c: 0,
        avg_respiration_rate_breaths_per_min: 21.5,
        running_dynamics: {
          vertical_ratio_percent: 8.2,
          ground_contact_balance_percent: 49.9,
          ground_contact_time_ms: 245,
          vertical_oscillation_mm: 82,
          step_length_m: 1.12,
        },
        device_figures: {
          aerobic_training_effect: 3.5,
          anaerobic_training_effect: 0,
          exercise_load: 84.25,
          calories_kcal: null,
        },
      }),
      [
        [
          "Time and distance",
          ["Distance", "Moving time", "Elapsed time", "Pace", "Grade-adjusted pace est.", "Climb", "Descent"],
        ],
        ["Heart rate", ["Avg heart rate", "Aerobic decoupling", "TRIMP"]],
        ["Device figures", ["Aerobic training effect", "Anaerobic training effect", "Exercise load"]],
        ["Breathing", ["Avg respiration rate"]],
        ["Cadence", ["Avg cadence", "Max cadence"]],
        ["Power", ["Avg power", "Max power", "Estimated power"]],
        [
          "Running dynamics",
          ["Ground contact", "Vertical oscillation", "Step length", "Vertical ratio", "Ground contact balance, left"],
        ],
        ["Conditions", ["Avg temperature"]],
      ],
    ],
    [
      "a run recorded without heart rate says so in the heart rate group",
      detail({
        sport: "running",
        is_running: true,
        shows_speed: false,
        avg_heart_rate_bpm: null,
        max_heart_rate_bpm: null,
        aerobic_decoupling_percent: null,
        trimp: null,
        avg_power_w: null,
        avg_power_w_per_kg: null,
      }),
      [
        ["Time and distance", ["Distance", "Moving time", "Elapsed time", "Pace", "Grade-adjusted pace est.", "Climb"]],
        ["Heart rate", "No heart rate was recorded."],
        ["Power", ["Estimated power"]],
      ],
    ],
  ])("%s", async (_, activity, groups) => {
    renderActivity(activity, "Europe/Copenhagen");

    const summary = await screen.findByRole("region", { name: "Summary" });

    expect(
      within(summary)
        .getAllByRole("region")
        .map((group) => {
          const terms = within(group)
            .queryAllByRole("term")
            .map((term) => term.textContent);
          return [
            within(group).getByRole("heading").textContent,
            terms.length > 0 ? terms : within(group).getByRole("paragraph").textContent,
          ];
        }),
    ).toEqual(groups);
    if (activity.avg_cadence_spm !== null) {
      expect(screen.getByText("170 steps/min")).toBeVisible();
      expect(screen.getByText("182 steps/min")).toBeVisible();
    }
  });

  it.each([
    [
      "a run's pace",
      detail({
        sport: "running",
        is_running: true,
        shows_speed: false,
        splits: [
          { range: null, distance_m: 1000, moving_s: 325, elapsed_s: 420, pace_s_per_km: 325, speed_mps: 1000 / 325 },
        ],
        laps: [
          {
            range: null,
            trigger: null,
            intensity: null,
            number: 1,
            distance_m: 1600,
            elapsed_s: 600,
            pace_s_per_km: 375,
            speed_mps: 1600 / 600,
          },
        ],
        best_efforts: [
          { distance_m: 1000, elapsed_s: 250, pace_s_per_km: 250, speed_mps: 4 },
          { distance_m: 21097.5, elapsed_s: 5400, pace_s_per_km: 5400 / 21.0975, speed_mps: 21097.5 / 5400 },
        ],
      }),
      [
        ["Split", "Distance (km)", "Moving time", "Moving pace (min/km)"],
        ["1", "1.00", "5:25", "5:25"],
      ],
      [
        ["Lap", "Distance (km)", "Elapsed time", "Elapsed pace (min/km)"],
        ["1", "1.60", "10:00", "6:15"],
      ],
      [
        ["Distance", "Elapsed time", "Elapsed pace (min/km)"],
        ["1 km", "4:10", "4:10"],
        ["Half marathon", "1:30:00", "4:16"],
      ],
    ],
    [
      "a ride's speed",
      detail({
        splits: [{ range: null, distance_m: 5000, moving_s: 625, elapsed_s: 700, pace_s_per_km: 125, speed_mps: 8 }],
        laps: [
          {
            range: null,
            trigger: null,
            intensity: null,
            number: 1,
            distance_m: 5400,
            elapsed_s: 700,
            pace_s_per_km: 700 / 5.4,
            speed_mps: 5400 / 700,
          },
        ],
        best_efforts: [{ distance_m: 10000, elapsed_s: 1250, pace_s_per_km: 125, speed_mps: 8 }],
      }),
      [
        ["Split", "Distance (km)", "Moving time", "Moving speed (km/h)"],
        ["1", "5.00", "10:25", "28.8"],
      ],
      [
        ["Lap", "Distance (km)", "Elapsed time", "Elapsed speed (km/h)"],
        ["1", "5.40", "11:40", "27.8"],
      ],
      [
        ["Distance", "Elapsed time", "Elapsed speed (km/h)"],
        ["10 km", "20:50", "28.8"],
      ],
    ],
  ])(
    "shows %s in splits, laps and best efforts, under headings that name moving and elapsed time",
    async (_, activity, splits, laps, efforts) => {
      renderActivity(activity, "Europe/Copenhagen");

      const grid = (name: string) =>
        within(screen.getByRole("region", { name }))
          .getAllByRole("row")
          .map((row) => Array.from(row.querySelectorAll("th, td"), (cell) => cell.textContent));

      expect(await screen.findByRole("region", { name: "Splits" })).toBeInTheDocument();
      expect(grid("Splits")).toEqual(splits);
      expect(grid("Laps")).toEqual(laps);
      expect(grid("Best efforts")).toEqual(efforts);
    },
  );

  it("shows a ride's speed in its summary and its chart, with no pace", async () => {
    renderActivity(
      detail({
        series: [8, 8.5, 9].map((speed, index) => ({
          ...noSensors,
          distance_m: index * 100,
          moving_s: index * 30,
          elapsed_s: index * 12,
          pace_s_per_km: 1000 / speed,
          speed_mps: speed,
          heart_rate_bpm: null,
          altitude_m: null,
        })),
        series_bounds: {
          ...noSensors,
          pace_s_per_km: { low: 1000 / 9, high: 125 },
          speed_mps: { low: 8, high: 9 },
          heart_rate_bpm: null,
          altitude_m: null,
        },
      }),
      "Europe/Copenhagen",
    );

    const summary = await screen.findByRole("region", { name: "Summary" });
    expect(within(summary).getByText("Speed").closest("div")).toHaveTextContent("20.0 km/h");
    expect(screen.getByTestId("speed_mps-readout")).toHaveTextContent("28.8 km/h - 32.4 km/h");
    expect(screen.queryByTestId("pace_s_per_km-readout")).toBeNull();
    expect(screen.queryByText(/\/km/)).toBeNull();
  });

  it("marks the available clock when a shared link requests moving time without any movement", async () => {
    renderActivity(
      detail({
        moving_s: 0,
        series_axis: "elapsed",
        series: [0, 40].map((elapsed_s) => ({
          ...noSensors,
          elapsed_s,
          moving_s: 0,
          distance_m: elapsed_s,
          heart_rate_bpm: 120,
          altitude_m: null,
          pace_s_per_km: null,
          speed_mps: null,
        })),
        series_bounds: {
          ...noSensors,
          heart_rate_bpm: { low: 120, high: 120 },
          altitude_m: null,
          pace_s_per_km: null,
          speed_mps: null,
        },
      }),
      null,
      "/activities/7?axis=time",
    );
    expect(await screen.findByRole("link", { name: "Elapsed time" })).toHaveAttribute("aria-current", "page");
  });

  it("steps every chart's crosshair and readouts from the keyboard, keeping the point between charts", async () => {
    const user = userEvent.setup();
    renderActivity(
      detail({
        sport: "running",
        is_running: true,
        shows_speed: false,
        pause_markers: [{ distance_m: 230, moving_s: 69, elapsed_s: 69, duration_s: 15 }],
        series: Array.from({ length: 21 }, (_, index) => ({
          ...noSensors,
          distance_m: index * 100,
          moving_s: index * 30,
          elapsed_s: index * 30,
          cadence_spm: 168 + index,
          vertical_oscillation_mm: 80 + index,
          temperature_c: -2,
          pace_s_per_km: 240 + index * 3,
          speed_mps: 1000 / (240 + index * 3),
          heart_rate_bpm: 130 + index,
          altitude_m: null,
        })),
        series_bounds: {
          ...noSensors,
          pace_s_per_km: { low: 240, high: 300 },
          speed_mps: { low: 1000 / 300, high: 1000 / 240 },
          heart_rate_bpm: { low: 130, high: 150 },
          cadence_spm: { low: 168, high: 188 },
          vertical_oscillation_mm: { low: 80, high: 100 },
          temperature_c: { low: -2, high: -2 },
          altitude_m: null,
        },
      }),
      "Europe/Copenhagen",
    );

    const heartRate = await screen.findByRole("slider", { name: "Heart rate over distance" });
    const position = screen.getByTestId("hover-position");
    const paceReadout = screen.getByTestId("pace_s_per_km-readout");
    const steps: [string, string][] = [
      ["{ArrowRight}", "0.10 km · 0:30, Heart rate 131 bpm"],
      ["{End}", "2.00 km · 10:00, Heart rate 150 bpm"],
      ["{ArrowRight}", "2.00 km · 10:00, Heart rate 150 bpm"],
      ["{Home}", "0.00 km · 0:00, Heart rate 130 bpm"],
      ["{ArrowLeft}", "0.00 km · 0:00, Heart rate 130 bpm"],
      ["{PageUp}", "0.30 km · 1:30, Heart rate 133 bpm"],
    ];

    act(() => {
      heartRate.focus();
    });
    expect(heartRate).toHaveAttribute("aria-valuetext", "0.00 km · 0:00, Heart rate 130 bpm");
    expect(position).toHaveTextContent("0.00 · 0:00");
    const shown = [];
    for (const [key] of steps) {
      await user.keyboard(key);
      shown.push(heartRate.getAttribute("aria-valuetext"));
    }
    expect(shown).toEqual(steps.map(([, text]) => text));
    expect(position).toHaveTextContent("0.30 · 1:30");
    expect(paceReadout).toHaveTextContent("4:09 /km");
    expect(screen.getByTestId("cadence_spm-readout")).toHaveTextContent("171 steps/min");
    expect(screen.getByTestId("vertical_oscillation_mm-readout")).toHaveTextContent("8.3 cm");
    expect(screen.getByTestId("temperature_c-readout")).toHaveTextContent("-2.0 °C");
    expect(screen.queryByRole("slider", { name: "Power over distance" })).toBeNull();
    expect(screen.getAllByRole("slider")).toHaveLength(5);
    expect(screen.getByText("1 pause")).toBeVisible();
    expect(screen.getByRole("button", { name: "Temperature" })).toBeVisible();

    const pace = screen.getByRole("slider", { name: "Pace over distance, faster is up" });
    act(() => {
      pace.focus();
    });
    expect(pace).toHaveAttribute("aria-valuetext", "0.30 km · 1:30, Pace 4:09 /km");
    expect(screen.getByTestId("heart_rate_bpm-readout")).toHaveTextContent("133 bpm");

    act(() => {
      screen.getAllByRole("link")[0]?.focus();
    });
    expect(position).toBeEmptyDOMElement();
    expect(screen.getByTestId("heart_rate_bpm-readout")).toHaveTextContent("130 bpm - 150 bpm");
    expect(paceReadout).toHaveTextContent("4:00 /km - 5:00 /km");
  });

  it("marks the route shape's start at its first point and its finish at its last", async () => {
    renderActivity(
      detail({
        route_shape: {
          points: [
            { x: 0, y: 0 },
            { x: 500, y: 250 },
            { x: 1000, y: 400 },
          ],
          width: 1000,
          height: 400,
        },
      }),
      "Europe/Copenhagen",
    );

    const shape = await screen.findByRole("img", { name: "Route shape, north up" });
    const centre = (testId: string) => {
      const mark = within(shape).getByTestId(testId);
      return [mark.getAttribute("cx"), mark.getAttribute("cy")];
    };

    expect(centre("route-start")).toEqual(["32", "32"]);
    expect(centre("route-finish")).toEqual(["1032", "432"]);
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
        shows_speed: false,
        series: paces.map((pace, index) => ({
          ...noSensors,
          distance_m: index * 100,
          moving_s: index * 30,
          elapsed_s: index * 30,
          pace_s_per_km: pace,
          speed_mps: 1000 / pace,
          heart_rate_bpm: null,
          altitude_m: null,
        })),
        series_bounds: {
          ...noSensors,
          pace_s_per_km: { low: 250, high: 300 },
          speed_mps: { low: 1000 / 300, high: 4 },
          heart_rate_bpm: null,
          altitude_m: null,
        },
      }),
      "Europe/Copenhagen",
    );

    expect((await screen.findByTestId("pace_s_per_km-readout")).textContent).toBe(caption);
  });
});
