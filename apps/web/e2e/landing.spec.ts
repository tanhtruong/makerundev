import path from "node:path";
import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto(pathToFileURL(path.resolve(import.meta.dirname, "../../landing/index.html")).href);
});

test("the public sample keeps the selected point when changing metrics and axes", async ({ page }) => {
  const position = page.getByRole("slider", { name: "Sample position" });
  await position.press("End");
  await expect(position).toHaveAttribute("aria-valuetext", /10\.51 km.*5:52 \/km/);
  await page.getByLabel("Chart metric").selectOption({ label: "Heart rate" });
  await page.getByLabel("Chart axis").selectOption({ label: "Time" });
  await expect(position).toHaveAttribute("aria-valuetext", /50:48.*140 bpm/);
  await position.press("Home");
  await expect(position).toHaveAttribute("aria-valuetext", /0:00.*128 bpm/);
});

test("the sample expands all splits and resets the table for each breakdown", async ({ page }) => {
  const rows = page.getByRole("rowheader");
  await expect(rows).toHaveCount(6);
  await page.getByRole("button", { name: "Show all 11 splits" }).click();
  await expect(rows).toHaveCount(11);
  await page.getByRole("button", { name: "Laps", exact: true }).click();
  await expect(rows).toHaveCount(6);
  await page.getByRole("button", { name: "Show all 14 laps" }).click();
  await expect(rows).toHaveCount(14);
  await page.getByRole("button", { name: "Best efforts" }).click();
  await expect(rows.last()).toHaveText("10 km");
  await expect(page.getByRole("button", { name: /Show all|Show fewer/ })).toHaveCount(0);
});
