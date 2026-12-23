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

test("phone users can inspect readings before opening one and return to the trend", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, time] of [
    ["Canal", "10:00"],
    ["Trail", "10:01"],
  ] as const) {
    await request.post("/api/activities", {
      multipart: {
        files: {
          name: name + ".gpx",
          mimeType: "application/gpx+xml",
          buffer: Buffer.from(gpx(name, "2025-03-03T" + time + ":00Z", 2)),
        },
      },
    });
  }
  await page.goto("/trends?sport=running");
  await expect(page.getByRole("button", { name: /Filters/ })).toHaveAttribute("aria-expanded", "false");
  const chart = page.getByRole("region", { name: "Activity trend" });
  await chart.getByRole("button", { name: "Previous activity" }).click();
  await expect(chart.getByRole("link", { name: /Open Canal/ })).toBeVisible();
  await chart.getByRole("button", { name: "Next activity" }).click();
  await expect(chart.getByRole("link", { name: /Open Trail/ })).toBeVisible();
  await chart.getByRole("button", { name: "Previous activity" }).click();
  await chart.getByRole("link", { name: /Open Canal/ }).click();
  await expect(page.getByRole("heading", { name: "Canal", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Back to trends" }).click();
  await expect(page).toHaveURL(/sport=running/);
  await expect(chart.getByRole("link", { name: /Open Canal/ })).toBeVisible();
});
