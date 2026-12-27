import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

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
  const moving = axis.getByRole("link", { name: "Moving time" });
  await moving.press("Enter");
  await expect(page).toHaveURL(/\?axis=time$/);
  await expect(page.getByRole("slider", { name: /over moving time/ })).toHaveCount(count);
  await expect(moving).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(axis.getByRole("link", { name: "Elapsed time" })).toBeFocused();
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

async function whileSelectionLoads(page: Page, check: () => Promise<void>) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/selection?*",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await check();
  } finally {
    release();
  }
}

test("a range zooms every chart, survives sharing and clears by keyboard or button", async ({ page, request }) => {
  const result = await request.post("/api/activities", {
    multipart: { files: { name: "run.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(tempo()) } },
  });
  const { results } = (await result.json()) as { results: { activity_id: number }[] };
  const selections: string[] = [];
  page.on("request", (r) => {
    if (/\/(selection|records)\b/.test(r.url())) selections.push(r.url());
  });
  await page.goto(`/activities/${results[0]?.activity_id}`);
  const hr = page.getByRole("slider", { name: "Heart rate over distance" });
  const pace = page.getByRole("slider", { name: /^Pace over distance/ });
  await hr.focus();
  expect(selections).toEqual([]);
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await page.keyboard.press("PageUp");
  await page.keyboard.press("Enter");
  const selection = page.getByRole("region", { name: "Selection" });
  await expect(selection).toContainText("0.40 km");
  await expect(selection.getByRole("button", { name: "Clear selection" })).toBeFocused();
  await expect(selection.getByText("140 bpm")).toBeVisible();
  await expect(selection.getByText("2:00", { exact: true }).first()).toBeVisible();
  await expect(selection.getByText("250 W")).toBeVisible();
  await expect(pace).toHaveAttribute("aria-valuemax", "4");
  await expect(hr).toHaveAttribute("aria-valuemax", "4");
  await expect(page).toHaveURL(/start_s=0.*end_s=120/);
  const axis = page.getByRole("navigation", { name: "Chart axis" });
  const elapsed = axis.getByRole("link", { name: "Elapsed time" });
  await whileSelectionLoads(page, async () => {
    await elapsed.press("Enter");
    await expect(elapsed).toHaveAttribute("aria-current", "page");
    await expect(axis.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(selection).toContainText("0.40 km");
  });
  const slider = page.getByRole("slider", { name: "Heart rate over elapsed time" });
  await expect(slider).toHaveAttribute("aria-valuemax", "4");
  await expect(elapsed).toBeFocused();

  // On a shared link the full run is interactive while the selection loads.
  await whileSelectionLoads(page, async () => {
    await page.reload();
    await expect(selection.getByRole("status")).toBeVisible();
    await slider.press("End");
    await slider.press("Enter");
    await expect(slider).toHaveAttribute("aria-valuenow", "30");
  });
  await expect(selection).toContainText("0.40 km");
  await expect(slider).toHaveAttribute("aria-valuemax", "4");
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await expect(slider).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(selection).toHaveCount(0);
  await page.getByRole("link", { name: "Distance (km)" }).click();
  await expect(hr).toHaveAttribute("aria-valuemax", "30");
  await hr.scrollIntoViewIfNeeded();
  const box = await hr.boundingBox();
  if (!box) throw new Error("heart rate chart is missing");
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(selection).toBeVisible();
  await expect(pace).not.toHaveAttribute("aria-valuemax", "30");
  await selection.getByRole("button", { name: "Clear selection" }).click();
  await expect(page).not.toHaveURL(/start_s/);
  await expect(selection).toHaveCount(0);
  await hr.scrollIntoViewIfNeeded();
  const bounds = await hr.boundingBox();
  if (!bounds) throw new Error("heart rate chart is missing");
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(bounds.x + bounds.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width + 12, y, { steps: 6 });
  await page.mouse.up();
  await expect(page).toHaveURL(/end_s=900/);
});
