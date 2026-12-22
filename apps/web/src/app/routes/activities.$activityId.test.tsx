import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderActivity } from "@/app/render-activity";
import { detail } from "@/testing/activity-detail";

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

  it("shows pool lengths with pace per 100 m and unnumbered rests", async () => {
    renderActivity(
      detail({
        sport: "swimming",
        shows_speed: false,
        pool_swim: {
          pool_length_m: 25,
          active_lengths: 2,
          stroke_count: 18,
          active_s: 47.062,
          pace_s_per_100m: 94.124,
          lengths: [
            { is_rest: false, stroke: "breaststroke", stroke_count: 7, duration_s: 22.062, pace_s_per_100m: 88.248 },
            { is_rest: true, stroke: null, stroke_count: null, duration_s: 10, pace_s_per_100m: null },
            { is_rest: false, stroke: "freestyle", stroke_count: 11, duration_s: 25, pace_s_per_100m: 100 },
          ],
        },
      }),
      null,
    );
    const pool = await screen.findByRole("region", { name: "Pool lengths" });
    const rows = within(pool)
      .getAllByRole("row")
      .map((row) =>
        within(row)
          .queryAllByRole("cell")
          .map((cell) => cell.textContent),
      );
    expect(rows.slice(1)).toEqual([
      ["1", "Breaststroke", "0:22", "1:28", "7"],
      ["-", "Rest", "0:10", "-", "-"],
      ["2", "Freestyle", "0:25", "1:40", "11"],
    ]);
    expect(pool).toHaveTextContent("min/100 m");
    expect(screen.getByRole("region", { name: "Summary" })).toHaveTextContent("1:34 /100 m");
  });
});
