import { expect, test } from "./server";

test.use({ app: "garmin_e2e_server:create" });

test("health import is optional and shows how much history remains", async ({ page, request }) => {
  await page.goto("/garmin");
  const section = page.getByRole("region", { name: "Daily health" });
  await expect(page.getByLabel("Personal API key")).toBeVisible();
  await expect(section).toHaveCount(0);
  await page.getByLabel("Personal API key").fill("personal-api-key-0123456789");
  await page.getByRole("button", { name: "Save key" }).click();
  await section.getByRole("button", { name: "Sync health" }).click();
  await expect(section).toContainText("50 requests left");
  await section.getByRole("button", { name: "Continue health sync" }).click();
  await expect(section).toContainText("40 requests left");
  const days = (await (await request.get("/api/health")).json()) as { total: number };
  expect(days.total).toBeGreaterThan(0);
});

test("the health page shares a date across all charts and leaves missing days blank", async ({ page, request }) => {
  expect((await request.post("/e2e/garmin/hold-health")).ok()).toBe(true);
  const status = page.waitForResponse((response) => response.url().endsWith("/api/garmin/health"));
  await page.goto("/health");
  await status;
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Health" });
  await expect(page.getByRole("link", { name: "Sync health on the Garmin page" })).toBeVisible();
  await expect(link).toHaveCount(0);
  await page.getByRole("link", { name: "Sync health on the Garmin page" }).click();
  await page.getByLabel("Personal API key").fill("personal-api-key-0123456789");
  await page.getByRole("button", { name: "Save key" }).click();
  await page.getByRole("button", { name: "Sync health" }).click();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole("slider", { name: "Garmin resting heart rate by day" })).toBeVisible();
  expect((await request.post("/e2e/garmin/release")).ok()).toBe(true);
  const sleep = page.getByRole("slider", { name: "Garmin sleep by day" });
  const hrv = page.getByRole("slider", { name: "Garmin overnight HRV by day" });
  await expect(page.getByRole("slider")).toHaveCount(8);
  await expect(page.getByRole("link", { name: "180 days" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "90 days" }).click();
  await expect(sleep).toHaveAttribute("aria-valuemax", "89");
  await sleep.press("End");
  await expect(sleep).toHaveAttribute("aria-valuetext", /No reading/);
  await sleep.press("ArrowLeft");
  await expect(sleep).toHaveAttribute("aria-valuetext", /7:40:00/);
  await expect(hrv).toHaveAttribute("aria-valuetext", /68 ms/);
  await expect(hrv).toHaveAttribute("aria-valuenow", "88");
  await hrv.press("ArrowLeft");
  await expect(sleep).toHaveAttribute("aria-valuetext", /No reading/);
  await page.getByRole("button", { name: "Garmin sleep", exact: true }).click();
  await expect(page.getByText(/The time Garmin counts as sleep/)).toBeVisible();
});
