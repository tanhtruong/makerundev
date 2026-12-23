import { gpx } from "./gpx";
import { expect, test } from "./server";

test("the dashboard opens a training week, drills into a day and remembers its metrics and section order", async ({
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
  const controls = page.getByRole("region", { name: "Customize" });
  const totals = controls.getByRole("group", { name: "Weekly totals" });
  const recent = controls.getByRole("group", { name: "Recent activity metrics" });
  await totals.getByLabel("Distance").uncheck();
  await totals.getByLabel("Active days").check();
  await recent.getByLabel("Distance").uncheck();
  await recent.getByLabel("Elapsed time").check();
  await controls.getByLabel("Progress metric").selectOption({ label: "Moving time" });
  await controls
    .getByTitle("Drag Recent activities to reorder")
    .dragTo(controls.getByTitle("Drag Weekly progress to reorder"));
  await controls.getByRole("button", { name: "Move Recent activities up" }).press("Enter");
  await page.reload();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "Recent runs",
    "Weekly overview",
    "Weekly progress",
  ]);
  const overview = main.getByRole("region", { name: "Weekly overview" });
  await expect(overview.getByRole("term").filter({ hasText: "Active days" })).toBeVisible();
  await expect(overview.getByRole("button", { name: "Distance" })).toHaveCount(0);
  await expect(progress.getByRole("link", { name: /24 Feb/ })).toContainText("15:00");
  const canal = main.getByRole("link", { name: /Canal/ });
  await expect(canal).toHaveAccessibleName(/Elapsed time 10:00/);
  await expect(canal).not.toContainText("2.00 km");
  await page.getByRole("button", { name: "Customize" }).click();
  await controls.getByRole("checkbox", { name: "Weekly progress" }).uncheck();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible();
  await expect(progress).toHaveCount(0);
  await page.getByRole("button", { name: "Customize" }).click();
  await controls.getByRole("button", { name: "Restore defaults" }).click();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Training week", "Weekly progress", "Recent runs"]);
  await expect(canal).toContainText("2.00 km");
  await page.setViewportSize({ width: 390, height: 844 });
  await controls.getByRole("checkbox", { name: "Weekly overview" }).uncheck();
  await controls.getByRole("button", { name: "Metrics" }).click();
  await controls.getByLabel("Progress metric").selectOption({ label: "Active days" });
  await controls.getByRole("button", { name: "Done" }).click();
  await page.getByRole("link", { name: "Previous week" }).click();
  await expect(progress.getByText("Active days by week")).toBeVisible();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Weekly progress", "Recent runs"]);
});
