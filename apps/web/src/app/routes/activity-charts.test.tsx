import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderActivity } from "@/app/render-activity";
import { detail, noSensors } from "@/testing/activity-detail";

describe("the activity page", () => {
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
          stryd_cadence_spm: 172 + index,
          power_w: 220 + index,
          stryd_power_w: 220 + index,
          stryd_leg_spring_stiffness_kn_per_m: 10.25,
          stryd_humidity_percent: 66,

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
          stryd_cadence_spm: { low: 172, high: 192 },
          power_w: { low: 220, high: 240 },
          stryd_power_w: { low: 220, high: 240 },
          stryd_leg_spring_stiffness_kn_per_m: { low: 10.25, high: 10.25 },
          stryd_humidity_percent: { low: 66, high: 66 },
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
    expect(screen.getByRole("slider", { name: "Power over distance" })).toBeVisible();
    expect(screen.getByRole("slider", { name: "Stryd power over distance" })).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("223 W"),
    );
    expect(screen.getByTestId("stryd_cadence_spm-readout")).toHaveTextContent("175 steps/min");
    expect(screen.getByTestId("stryd_leg_spring_stiffness_kn_per_m-readout")).toHaveTextContent("10.2 kN/m");
    expect(screen.getByTestId("stryd_humidity_percent-readout")).toHaveTextContent("66%");
    expect(screen.getAllByRole("slider")).toHaveLength(10);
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
