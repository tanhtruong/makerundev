import { gpx } from "./gpx";
import { expect, test } from "./server";

test.use({ app: "garmin_e2e_server:create" });

test("Garmin settings are previewed and only the selected readings reach the usual save", async ({ page, request }) => {
  const settings = {
    max_heart_rate_bpm: 190,
    resting_heart_rate_bpm: 50,
    trimp_coefficients: "male",
    zone_model: "max_hr_percent",
    zone_thresholds_percent: [60, 70, 80, 90],
    body_mass_kg: 70,
    timezone: "UTC",
  };
  await request.put("/api/settings", { data: settings });
  const run = gpx("Easy", "2026-03-01T10:00:00Z", 2, { heartRate: () => 145 });
  await request.post("/api/activities", {
    multipart: { files: { name: "easy.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(run) } },
  });
  const action = page.getByRole("button", { name: "Import from Garmin" });
  await page.goto("/settings");
  await expect(page.getByLabel("Max heart rate")).toHaveValue("190");
  await expect(page.getByRole("form", { name: "Athlete settings" })).toHaveAttribute("aria-busy", "false");
  await expect(action).toHaveCount(0);
  await request.put("/api/garmin/key", { data: { key: "personal-api-key-0123456789" } });
  await page.reload();
  await action.click();
  const max = page.getByRole("row").filter({ hasText: "Max heart rate" });
  await expect(max).toContainText("190");
  await expect(max).toContainText("198");
  const use = (field: string) => page.getByRole("checkbox", { name: "Use " + field, exact: true });
  const missing = page.getByRole("row").filter({ hasText: "Zone 1" });
  await expect(missing.getByRole("cell").nth(1)).toHaveText("-");
  await expect(missing.getByRole("checkbox")).toHaveCount(0);
  await use("Max heart rate").check();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Max heart rate")).toHaveValue("190");
  await request.put("/api/settings", { data: { ...settings, resting_heart_rate_bpm: 55 } });
  await action.click();
  await expect(page.getByRole("row").filter({ hasText: "Resting heart rate" })).toContainText("55 bpm");
  await expect(use("Max heart rate")).not.toBeChecked();
  await use("Max heart rate").check();
  await use("Threshold heart rate").check();
  await use("Zone 2").check();
  await use("Body mass").check();
  await expect(use("Resting heart rate")).not.toBeChecked();
  await page.getByRole("button", { name: "Use selected values" }).click();
  await expect(page.getByLabel("Max heart rate")).toHaveValue("198");
  await expect(page.getByLabel("Resting heart rate")).toHaveValue("55");
  await expect(page.getByLabel("Body mass")).toHaveValue("68.25");
  const saved = async () =>
    ((await (await request.get("/api/settings")).json()) as { settings: typeof settings }).settings;
  expect(await saved()).toMatchObject({ ...settings, resting_heart_rate_bpm: 55 });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByRole("status")).toContainText("TRIMP recomputed for 1 activity");
  expect(await saved()).toEqual({
    ...settings,
    max_heart_rate_bpm: 198,
    resting_heart_rate_bpm: 55,
    threshold_heart_rate_bpm: 174,
    zone_floors_bpm: [null, 121, null, null, null],
    body_mass_kg: 68.25,
  });
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Threshold heart rate" })).toHaveValue("174");
  await expect(page.getByLabel("Zone 2 fixed start")).toHaveValue("121");
  await expect(action).toBeVisible();
  await request.delete("/api/garmin/key");
  await action.click();
  await expect(action).toHaveCount(0);
});
