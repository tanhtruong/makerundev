import { gpx } from "./gpx";
import { expect, test } from "./server";

test("trends preserve the selected figure and filters and link each point to the run", async ({ page, request }) => {
  for (const [name, day, hr] of [
    ["Canal", 1, 150],
    ["Hills", 2, 160],
    ["Trail", 3, undefined],
  ] as const) {
    await request.post("/api/activities", {
      multipart: {
        files: {
          name: name + ".gpx",
          mimeType: "application/gpx+xml",
          buffer: Buffer.from(gpx(name, `2026-03-0${day}T08:30:00Z`, 3, hr ? { heartRate: () => hr } : {})),
        },
      },
    });
  }
  await request.post("/api/activities", {
    multipart: {
      files: {
        name: "ride.gpx",
        mimeType: "application/gpx+xml",
        buffer: Buffer.from(
          gpx("Ride", "2026-03-01T08:36:00Z", 3, { heartRate: () => 150 }).replace("<type>running", "<type>cycling"),
        ),
      },
    },
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Trends" }).click();
  const figure = page.getByLabel("Figure");
  await figure.selectOption("avg_heart_rate_bpm");
  await expect(page.getByText("3 of 4 activities · 1 missing")).toBeVisible();
  const early = page.getByRole("link", { name: /Canal.*150 bpm/ });
  await early.click({ timeout: 3000 });
  await expect(page.getByRole("heading", { name: "Canal", exact: true })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page).toHaveURL(/figure=avg_heart_rate_bpm/);
  await expect(page).toHaveURL(/sport=.*running/);
  await page.reload();
  await expect(figure).toHaveValue("avg_heart_rate_bpm");
  await expect(page.getByText("2 of 3 activities · 1 missing")).toBeVisible();
  const chart = page.getByRole("region", { name: "Activity trend" });
  await expect(chart.getByText("155 bpm", { exact: true })).toBeVisible();
  await chart.getByRole("link", { name: /Hills.*160 bpm/ }).press("PageDown");
  await expect(early).toBeFocused();
  await early.press("Enter");
  await expect(page.getByRole("heading", { name: "Canal", exact: true })).toBeVisible();
});
