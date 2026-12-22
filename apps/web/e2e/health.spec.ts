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
