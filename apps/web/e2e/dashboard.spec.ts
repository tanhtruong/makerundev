import { gpx } from "./gpx";
import { expect, test } from "./server";

test("the dashboard opens a training week, drills into a day and remembers the chosen widgets, metrics and order", async ({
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
  await page.getByRole("link", { name: /Week of 24 Feb/ }).click();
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
  const main = page.getByRole("main");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await main.getByTitle("Drag Distance progress to reorder").hover();
  await page.mouse.down();
  await main.getByTitle("Drag Weekly overview to reorder").hover();
  await expect(main.getByText("Distance progress · 1 of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.reload();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Training week", "Weekly progress", "Recent runs"]);
  await button("Customize").click();
  await button("Edit Weekly overview metrics").click();
  const totals = page.getByRole("group", { name: "Weekly totals" });
  await totals.getByLabel("Distance").uncheck();
  await totals.getByLabel("Active days").check();
  await totals.getByLabel("Active days").press("Escape");
  await button("Edit Recent activities metrics").click();
  const recent = page.getByRole("group", { name: "Recent activity metrics" });
  await recent.getByLabel("Distance").uncheck();
  await recent.getByLabel("Elapsed time").check();
  await recent.getByLabel("Elapsed time").press("Escape");
  await button("Edit Distance progress metrics").click();
  await page.getByRole("combobox", { name: "Progress metric", exact: true }).selectOption({ label: "Moving time" });
  await button("Add widget").click();
  await button("Add Active days total").click();
  await button("Add widget").click();
  await button("Add Distance progress").click();
  await main.getByLabel("Width of Moving time progress").selectOption({ label: "Half" });
  await main
    .getByTitle("Drag Recent activities to reorder")
    .dragTo(main.getByTitle("Drag Moving time progress to reorder"));
  await button("Move Recent activities up").press("Enter");
  await page.reload();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "Recent runs",
    "Weekly overview",
    "Moving time by week",
    "Active days",
    "Distance by week",
  ]);
  const overview = main.getByRole("region", { name: "Weekly overview" });
  await expect(overview.getByRole("term").filter({ hasText: "Active days" })).toBeVisible();
  await expect(overview.getByRole("button", { name: "Distance" })).toHaveCount(0);
  await expect(
    main.getByRole("region", { name: "Moving time progress" }).getByRole("link", { name: /24 Feb/ }),
  ).toContainText("15:00");
  await expect(
    main.getByRole("region", { name: "Distance progress" }).getByRole("link", { name: /24 Feb/ }),
  ).toContainText("3.00");
  const canal = main.getByRole("link", { name: /Canal/ });
  await expect(canal).toHaveAccessibleName(/Elapsed time 10:00/);
  await expect(canal).not.toContainText("2.00 km");
  await button("Customize").click();
  await expect(main.getByLabel("Width of Moving time progress")).toHaveValue("3");
  await button("Remove Moving time progress").click();
  await page.reload();
  await expect(main.getByRole("region", { name: "Distance progress" })).toBeVisible();
  await expect(main.getByRole("region", { name: "Moving time progress" })).toHaveCount(0);
  await button("Customize").click();
  await button("Restore defaults").click();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "Weekly overview",
    "Weekly progress",
    "Recent runs",
  ]);
  await expect(canal).toContainText("2.00 km");
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Remove Weekly overview").click();
  await button("Edit Distance progress metrics").click();
  await page.getByRole("combobox", { name: "Progress metric", exact: true }).selectOption({ label: "Active days" });
  await button("Done").click();
  await page.getByRole("link", { name: "Previous week", exact: true }).click();
  await expect(main.getByText("Active days by week")).toBeVisible();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Weekly progress", "Recent runs"]);
});
