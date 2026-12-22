import { readFileSync } from "node:fs";
import path from "node:path";

import { gpx } from "./gpx";
import { expect, test } from "./server";

const SETTINGS = {
  max_heart_rate_bpm: 190,
  resting_heart_rate_bpm: 50,
  trimp_coefficients: "male",
  zone_model: "max_hr_percent",
  zone_thresholds_percent: [60, 70, 80, 90],
  body_mass_kg: 70,
  timezone: "America/New_York",
};

const GAP_ENTRY = "**Grade-adjusted pace** (GAP) - ";

function gapDefinition(): string {
  const glossary = readFileSync(path.resolve(import.meta.dirname, "../../../glossary/pace-speed-and-power.md"), "utf8");
  const line = glossary.split("\n").find((entry) => entry.startsWith(GAP_ENTRY));
  if (!line) throw new Error("the glossary has no grade-adjusted pace entry");
  return line.slice(GAP_ENTRY.length);
}

function tempo(): string {
  let point = 0;
  return gpx("Canal tempo", "2026-03-01T07:00:00Z", 3).replace(/<time>[^<]+<\/time>/g, (time) => {
    const hr = point < 15 ? 140 : 155;
    const ele = 10 + point;
    point += 1;
    return `<ele>${ele}</ele>${time}<extensions><hr>${hr}</hr><power>250</power></extensions>`;
  });
}

test("an activity page draws the run, links its charts on hover and excludes it from VDOT", async ({
  page,
  request,
}) => {
  expect((await request.put("/api/settings", { data: SETTINGS })).ok()).toBe(true);
  const imported = await request.post("/api/activities", {
    multipart: { files: { name: "canal.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(tempo()) } },
  });
  const { results } = (await imported.json()) as { results: { activity_id: number }[] };

  await page.goto(`/activities/${results[0]?.activity_id}`);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Canal tempo");
  await expect(page).toHaveTitle("Canal tempo - makerundev");
  await expect(page.getByText("Running on 1 Mar 2026 at 02:00 · canal.gpx")).toBeVisible();
  const summary = page.getByLabel("Summary");
  await expect(summary.getByRole("definition").first()).toHaveText("3.00 km");
  await expect(summary.getByText("3.57 W/kg")).toBeVisible();
  await expect(summary.getByRole("term").filter({ hasText: "Grade-adjusted pace" })).toHaveText(
    "Grade-adjusted pace est.",
  );
  await summary.getByRole("button", { name: "Grade-adjusted pace" }).focus();
  await page.keyboard.press("Enter");
  const definition = page.getByRole("dialog", { name: "Grade-adjusted pace" });
  await expect(definition).toHaveText(`Grade-adjusted pace Estimate${gapDefinition()}`);
  await page.keyboard.press("Escape");
  await expect(definition).toBeHidden();
  await expect(page.getByRole("region", { name: "Splits" }).getByRole("row")).toHaveCount(4);
  await expect(page.getByRole("img", { name: "Route shape, north up" })).toBeVisible();
  const zones = page.getByRole("region", { name: "Time in zones" });
  await expect(zones.getByRole("row")).toHaveCount(6);
  await expect(zones.getByTestId("zone-bar")).toHaveCount(2);

  const paceChart = page.getByRole("slider", { name: "Pace over distance, faster is up" });
  await paceChart.scrollIntoViewIfNeeded();
  const pace = await paceChart.boundingBox();
  if (!pace) throw new Error("the pace chart is not on screen");
  const heartRate = page.getByTestId("heart_rate_bpm-readout");
  await expect(heartRate).toHaveText("140 bpm - 155 bpm");
  await page.mouse.move(pace.x + pace.width * 0.25, pace.y + pace.height / 2);
  await expect(heartRate).toHaveText("140 bpm");
  await expect(page.getByTestId("pace_s_per_km-readout")).toHaveText(/^\d:\d\d \/km$/);
  await page.mouse.move(pace.x + pace.width * 0.75, pace.y + pace.height / 2);
  await expect(heartRate).toHaveText("155 bpm");
  await page.mouse.move(0, 0);
  await expect(heartRate).toHaveText("140 bpm - 155 bpm");

  await page.getByRole("button", { name: "30 s average" }).focus();
  await page.keyboard.press("Tab");
  await expect(paceChart).toBeFocused();
  await expect(paceChart).toHaveCSS("outline-style", "solid");
  await expect(heartRate).toHaveText("140 bpm");
  await page.keyboard.press("End");
  await expect(heartRate).toHaveText("155 bpm");
  await page.keyboard.press("Home");
  await expect(heartRate).toHaveText("140 bpm");
  const heartRateChart = page.getByRole("slider", { name: "Heart rate over distance" });
  await heartRateChart.click();
  await expect(heartRateChart).toBeFocused();
  await expect(heartRateChart).toHaveCSS("outline-style", "none");

  const axis = page.getByRole("navigation", { name: "Chart axis" });
  const count = await page.getByRole("slider").count();
  await axis.getByRole("link", { name: "Moving time" }).click();
  await expect(page).toHaveURL(/\?axis=time$/);
  await expect(page.getByRole("slider", { name: /over moving time/ })).toHaveCount(count);
  await page.reload();
  await expect(axis.getByRole("link", { name: "Moving time" })).toHaveAttribute("aria-current", "page");
  await expect(axis.locator('[aria-current="page"]')).toHaveCount(1);
  const byTime = page.getByRole("slider", { name: "Heart rate over moving time" });
  await expect(byTime.getByText("10:00", { exact: true })).toBeVisible();
  await byTime.press("End");
  await expect(byTime).toHaveAttribute("aria-valuetext", /15:00, Heart rate 155 bpm$/);
  await axis.getByRole("link", { name: "Distance (km)" }).click();
  await expect(heartRateChart).toBeVisible();
  await expect(page).not.toHaveURL(/axis=/);
  await page.getByRole("button", { name: "Exclude from VDOT and critical speed" }).click();
  await expect(page.getByText("Excluded from VDOT and critical speed on the training load page.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Include in VDOT and critical speed" })).toBeVisible();
});
