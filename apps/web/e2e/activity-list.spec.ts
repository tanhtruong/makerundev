import type { Response } from "@playwright/test";

import { gpx } from "./gpx";
import { expect, test } from "./server";

test("runs imported through the form are reported per file, listed newest first and open their activity page", async ({
  page,
}) => {
  const origins = new Set<string>();
  page.on("request", (sent) => origins.add(new URL(sent.url()).origin));
  const tempo = Buffer.from(gpx("Tempo along the canal", "2026-03-03T23:30:00Z", 4));

  await page.goto("/activities");
  await expect(page.getByText("No activities yet.")).toBeVisible();
  await page.getByLabel("Import activities").setInputFiles([
    {
      name: "harbour.gpx",
      mimeType: "application/gpx+xml",
      buffer: Buffer.from(gpx("Harbour loop", "2026-03-01T07:00:00Z", 2)),
    },
    { name: "tempo.gpx", mimeType: "application/gpx+xml", buffer: tempo },
    { name: "tempo-again.gpx", mimeType: "application/gpx+xml", buffer: tempo },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an activity") },
  ]);
  await page.getByRole("button", { name: "Import", exact: true }).click();

  const results = page.getByRole("list", { name: "Import results" }).getByRole("listitem");
  await expect(results).toHaveText([
    /^harbour\.gpx\s*Imported$/,
    /^tempo\.gpx\s*Imported$/,
    /^tempo-again\.gpx\s*Already imported$/,
    /^notes\.txt\s*unsupported file: expected FIT, GPX or TCX$/,
  ]);
  const preview = page.getByRole("region", { name: "Activity preview" });
  await expect(preview.getByRole("heading", { name: "Tempo along the canal" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Activity list" })
    .getByRole("link", { name: /Harbour loop/ })
    .click();
  await expect(preview.getByRole("heading", { name: "Harbour loop" })).toBeVisible();
  await expect(preview.getByRole("region", { name: "Splits" }).getByRole("row")).toHaveCount(3);
  await page.getByRole("button", { name: "Customize" }).click();
  await page.getByLabel("Layout").selectOption({ label: "Table" });
  await page.getByRole("button", { name: "Customize" }).click();
  const rows = page.getByRole("row");
  await expect(rows.nth(1)).toContainText("3 Mar 202623:30 UTCTempo along the canal");
  await expect(rows.nth(2)).toContainText("1 Mar 202607:00 UTCHarbour loop");
  await expect(page.getByRole("navigation", { name: "Pages" }).getByText("1-2 of 2")).toBeVisible();
  expect([...origins]).toEqual([new URL(page.url()).origin]);

  await results.first().getByRole("link", { name: "harbour.gpx" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harbour loop");
  await expect(page.getByText("Running on 1 Mar 2026 at 07:00 UTC · harbour.gpx")).toBeVisible();
  await page.goBack();

  const lane = await rows.nth(1).getByTestId("lane").boundingBox();
  if (!lane) throw new Error("the lane bar is not on screen");
  await page.mouse.click(lane.x + lane.width / 2, lane.y + lane.height / 2);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tempo along the canal");
  await expect(page.getByText("Running on 3 Mar 2026 at 23:30 UTC · tempo.gpx")).toBeVisible();
});

test("the activity list loads neither the map nor the chart library", async ({ page, request }) => {
  const imported = await request.post("/api/activities", {
    multipart: {
      files: {
        name: "harbour.gpx",
        mimeType: "application/gpx+xml",
        buffer: Buffer.from(gpx("Harbour loop", "2026-03-01T07:00:00Z", 2)),
      },
    },
  });
  expect(imported.ok()).toBe(true);
  const scripts: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) scripts.push(response);
  });

  await page.goto("/activities");
  await expect(page.getByRole("region", { name: "Activity preview" }).getByRole("img", { name: /Pace/ })).toBeVisible();
  await page.waitForLoadState("networkidle");

  const loaded = await Promise.all(
    scripts.map(async (script) => ({ path: new URL(script.url()).pathname, code: (await script.body()).toString() })),
  );
  const holding = (library: string) => loaded.filter(({ code }) => code.includes(library)).map(({ path }) => path);
  expect(loaded).not.toHaveLength(0);
  expect(holding("maplibregl")).toEqual([]);
  expect(holding("recharts")).toEqual([]);
});

test("the selected run and customized view survive a reload and reset independently", async ({ page, request }) => {
  for (const [name, day] of [
    ["Hills", 1],
    ["Canal", 2],
  ] as const) {
    await request.post("/api/activities", {
      multipart: {
        files: {
          name: name + ".gpx",
          mimeType: "application/gpx+xml",
          buffer: Buffer.from(gpx(name, `2026-03-0${day}T08:30:00Z`, day, { heartRate: () => 153 })),
        },
      },
    });
  }
  await page.goto("/activities");
  const preview = page.getByRole("region", { name: "Activity preview" });
  await expect(preview.getByRole("heading", { name: "Canal" })).toBeVisible();
  await page.getByRole("link", { name: /Hills/ }).click();
  await expect(preview.getByRole("heading", { name: "Hills" })).toBeVisible();
  await expect(preview.getByText("153 bpm")).toBeVisible();
  await preview.getByLabel("Chart metric").selectOption({ label: "Heart rate" });
  await preview.getByLabel("Chart axis").selectOption({ label: "Elapsed time" });
  await expect(preview.getByRole("img", { name: /Heart rate over elapsed time/ })).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  const log = page.getByRole("navigation", { name: "Activity list" });
  await expect(log).toBeHidden();
  await page.getByRole("link", { name: "All activities" }).click();
  await expect(preview).toBeHidden();
  await expect(page.getByRole("combobox", { name: "Sort" })).toBeVisible();
  await log.getByRole("link", { name: /Hills/ }).click();
  await expect(preview.getByRole("heading", { name: "Hills" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 850 });
  await expect(log).toBeVisible();
  const customize = page.getByRole("button", { name: "Customize" });
  await customize.click();
  await page.getByLabel("Layout").selectOption({ label: "List on right" });
  await page.getByLabel("Accent").selectOption({ label: "Pine" });
  await page.getByRole("checkbox", { name: "Avg HR" }).uncheck();
  await customize.click();
  await page.reload();
  await expect(preview.getByRole("heading", { name: "Hills" })).toBeVisible();
  await expect(preview.getByText("153 bpm")).toHaveCount(0);
  await customize.click();
  await expect(page.getByLabel("Accent")).toHaveValue("pine");
  await expect(page.getByLabel("Layout")).toHaveValue("right");
  await page.getByRole("button", { name: "Restore defaults" }).click();
  await expect(preview.getByText("153 bpm")).toBeVisible();
  await customize.click();
  await preview.getByRole("link", { name: "Full activity" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hills");
});
