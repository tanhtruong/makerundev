import { gpx } from "./gpx";
import { expect, test } from "./server";

test("the dashboard opens a training week, drills into a day and remembers visible sections", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  for (const [name, date, distance] of [
    ["Canal", "2025-03-04", 2],
    ["Forest", "2025-02-26", 3],
  ] as const) {
    await request.post("/api/activities", {
      multipart: {
        files: {
          name: name + ".gpx",
          mimeType: "application/gpx+xml",
          buffer: Buffer.from(gpx(name, date + "T10:00:00Z", distance)),
        },
      },
    });
  }
  await page.goto("/?week=2025-03-03");
  const progress = page.getByRole("region", { name: "Weekly progress" });
  await progress.getByRole("link", { name: /24 Feb/ }).click();
  await expect(page.getByRole("link", { name: /Wed 26 Feb/ })).toContainText("3.00");
  await page.getByRole("link", { name: "View all runs" }).click();
  await expect(
    page.getByRole("navigation", { name: "Activity list" }).getByRole("link", { name: /Canal/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await page.getByRole("link", { name: "Next week" }).click();
  await page.getByRole("link", { name: /Tue 4 Mar/ }).click();
  const activities = page.getByRole("navigation", { name: "Activity list" });
  await expect(activities.getByRole("link")).toHaveCount(1);
  await expect(activities.getByRole("link", { name: /Canal/ })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: /Forest/ }).click();
  const preview = page.getByRole("region", { name: "Activity preview" });
  await expect(preview.getByRole("heading", { name: "Forest" })).toBeVisible();
  await preview.getByRole("link", { name: "Full activity" }).click();
  await page.getByRole("link", { name: "All activities" }).click();
  await expect(preview.getByRole("heading", { name: "Forest" })).toBeVisible();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page.getByRole("link", { name: /Tue 4 Mar/ })).toBeVisible();
  await page.getByRole("button", { name: "Customize" }).click();
  await page.getByRole("checkbox", { name: "Weekly progress" }).uncheck();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible();
  await expect(progress).toHaveCount(0);
});
