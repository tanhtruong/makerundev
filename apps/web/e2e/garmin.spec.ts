import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

import { gpx } from "./gpx";
import { expect, test } from "./server";

const TEST_KEY = "personal-api-key-0123456789";
const ATHLETE_ZONE = "America/Los_Angeles";
const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: ATHLETE_ZONE,
});
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: ATHLETE_ZONE });

function lastSyncNow(): string {
  const now = new Date();
  return `Last sync ${DAY.format(now).replace("Sept", "Sep")} ${HOUR.format(now)}:`;
}

test.use({ app: "garmin_e2e_server:create" });

test("on a phone Studio offers the run picker once the first Garmin sync finishes", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "Start with a run" })).toBeVisible();
  const picker = page.getByRole("button", { name: "Choose run" });
  await expect(picker).toBeHidden();
  await page.getByRole("link", { name: "Connect Garmin" }).click();
  await page.getByLabel("Personal API key").fill(TEST_KEY);
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByText("Nothing synced yet.")).toBeVisible();
  await page.getByRole("link", { name: "Open Studio" }).click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByRole("button", { name: "Syncing…" })).toBeDisabled();
  expect((await request.post("/e2e/garmin/release")).ok()).toBe(true);
  await expect(page.getByRole("heading", { name: "Run 2", exact: true })).toBeVisible();
  await picker.click();
  await page.getByRole("link", { name: /Run 1/ }).click();
  await expect(page.getByRole("heading", { name: "Run 1", exact: true })).toBeVisible();
  await expect(picker).toHaveAttribute("aria-expanded", "false");
});

test("a saved key syncs from Garmin while the page follows its progress in the athlete's timezone, and removing it keeps the runs", async ({
  page,
  request,
}) => {
  const { defaults } = (await (await request.get("/api/settings")).json()) as { defaults: object };
  const saved = await request.put("/api/settings", {
    data: {
      ...defaults,
      max_heart_rate_bpm: 190,
      resting_heart_rate_bpm: 50,
      body_mass_kg: null,
      timezone: ATHLETE_ZONE,
    },
  });
  expect(saved.ok()).toBe(true);
  const origins = new Set<string>();
  page.on("request", (sent) => origins.add(new URL(sent.url()).origin));
  await page.goto("/garmin");
  await expect(page.getByRole("heading", { name: "Create your Personal API key" })).toBeVisible();

  const key = page.getByLabel("Personal API key");
  await key.fill("a-key-from-another-account");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(key).toHaveAccessibleDescription(
    "Garmin did not accept that key. Check it was copied whole and has not expired.",
  );

  await key.fill(TEST_KEY);
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByRole("status")).toHaveText("Key saved. Start a sync to bring your activities in.");
  await expect(page.getByText("Nothing synced yet.")).toBeVisible();

  const sync = page.getByRole("region", { name: "Sync" });
  await sync.getByRole("button", { name: "Sync now" }).click();
  await expect(sync.getByRole("definition").first()).toHaveText("Syncing");
  await expect(sync.getByRole("button", { name: "Sync now" })).toBeDisabled();

  expect((await request.post("/e2e/garmin/release")).ok()).toBe(true);

  const outcome = sync.getByText(/^Up to date\. Last sync /);
  await expect(outcome).toBeVisible();
  await expect.poll(async () => ((await outcome.textContent()) ?? "").includes(lastSyncNow())).toBe(true);
  await expect(sync.getByRole("definition")).toHaveText(["Key saved", "2", "0", "Complete"]);
  await expect(sync.getByRole("button", { name: "Sync now" })).toBeEnabled();
  const skipped = page.getByRole("row").filter({ hasText: "Run 3" });
  await expect(skipped).toContainText("3 Mar 2026Run 3a manual entry, with no file");
  await expect(skipped.getByRole("link", { name: "Run 3" })).toHaveAttribute(
    "href",
    "https://connect.garmin.com/modern/activity/3",
  );
  expect([...origins]).toEqual([new URL(page.url()).origin]);

  await page.locator("summary", { hasText: "Remove key" }).click();
  await page.getByRole("button", { name: "Remove key" }).click();
  await expect(page.getByRole("status")).toHaveText("Key removed. Activities imported from Garmin stay.");
  await expect(page.getByRole("heading", { name: "Create your Personal API key" })).toBeVisible();

  await page.getByRole("link", { name: "Activities" }).click();
  const runs = page.getByRole("navigation", { name: "Activity list" }).getByRole("link");
  await expect(runs).toContainText(["Run 2", "Run 1"]);
  await runs.getByText("Run 1", { exact: true }).click();
  await page.getByRole("link", { name: "Full activity" }).click();
  const charts = page.getByRole("slider");
  await expect(charts).toHaveCount(5);
  const pauses = charts.locator("line").filter({ hasText: "Pause at 1.20 km for 0:15" });
  await expect(pauses).toHaveCount(5);
  await page.getByRole("slider", { name: "Power over distance" }).hover();
  await expect(page.getByTestId("cadence_spm-readout")).toHaveText("170 steps/min");
  await expect(page.getByRole("slider", { name: "Temperature over distance" }).locator("circle")).toBeVisible();
  const workout = page.getByRole("region", { name: "Workout" });
  await expect(workout.getByRole("heading")).toContainText("Track intervals");
  await expect(workout.getByRole("row").filter({ hasText: "Warm up" })).toContainText("130-145 bpm");
  await expect(workout.getByText("Repeat 6 times")).toBeVisible();
  const work = workout.getByRole("row").filter({ hasText: "0.80 km" });
  await expect(work).toContainText("3:20-4:10 /km");
  await expect(workout.getByRole("row").filter({ hasText: "Recovery" })).toContainText("1:30");
  const laps = page.getByRole("region", { name: "Laps" });
  await expect(laps.getByRole("columnheader").filter({ hasText: "Avg cadence" })).toContainText("steps/min");
  await expect(laps.getByRole("columnheader").filter({ hasText: "Distance" })).toHaveCount(0);
  await expect(laps.getByRole("columnheader").filter({ hasText: "Elapsed pace" })).toHaveCount(0);
  await expect(laps.getByText("Ground contact")).toHaveCount(0);
  await expect(laps.getByRole("row").filter({ hasText: "Work" })).toContainText("Distance");
  const recovery = laps.getByRole("row").filter({ hasText: "Recovery" });
  await expect(recovery).toContainText("Time");
  await expect(laps.getByRole("row").filter({ hasText: "Work" })).toContainText("275");
  const splits = page.getByRole("region", { name: "Splits" }).getByRole("row");
  await expect(splits.nth(1)).toContainText("265");
  await expect(splits.nth(2)).toContainText("175");
  await recovery.getByText("175", { exact: true }).click();
  await expect(page).toHaveURL(/start_s=300.*end_s=390/);
  const selection = page.getByRole("region", { name: "Selection" });
  await expect(selection).toContainText("0.27 km");
  await page
    .getByRole("region", { name: "Splits" })
    .getByRole("link", { name: "Select split 1", exact: true })
    .press("Enter");
  await expect(page).toHaveURL(/start_s=0.*end_s=333/);
  await expect(selection).toContainText("1.00 km");

  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page.getByRole("heading", { name: "Run 1", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search runs" }).fill("Run 2");
  await page.getByRole("link", { name: /Run 2/ }).click();
  await expect(page.getByRole("heading", { name: "Run 2", exact: true })).toBeVisible();
  await page.getByLabel("Cover headline").fill("My workout");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export ZIP" }).click();
  const files = unzipSync(await readFile(await (await download).path()));
  expect(strFromU8(files["caption.txt"] ?? new Uint8Array())).toContain("3.00 km");
  expect(strFromU8(files["alt-text.txt"] ?? new Uint8Array())).toContain("My workout");
  const first = Buffer.from(files["01.png"] ?? new Uint8Array());
  expect([first.readUInt32BE(16), first.readUInt32BE(20)]).toEqual([1080, 1350]);
  expect(files["04.png"]?.byteLength).toBeGreaterThan(1000);
  expect((files["reel.mp4"] ?? files["reel.webm"])?.byteLength).toBeGreaterThan(10000);
  expect([...origins]).toEqual([new URL(page.url()).origin]);
});

test("an open Studio year recap includes newly synced runs and signs only the chosen export", async ({
  page,
  request,
}) => {
  await request.post("/api/activities", {
    multipart: {
      files: {
        name: "private.gpx",
        mimeType: "application/gpx+xml",
        buffer: Buffer.from(gpx("Private run", "2026-02-25T05:30:00Z", 2)),
      },
    },
  });
  await request.put("/api/garmin/key", { data: { key: TEST_KEY } });
  await page.goto("/studio");
  await page.getByRole("combobox", { name: "Story" }).selectOption({ label: "Year recap" });
  await page.getByLabel("Cover headline").fill("Winter training");
  const caption = page.getByLabel("Caption", { exact: true });
  await expect(caption).toHaveValue(/2\.00 km/);
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByRole("button", { name: "Syncing…" })).toBeDisabled();
  await request.post("/e2e/garmin/release");
  await expect(caption).toHaveValue(/3 runs/);
  await page.getByRole("combobox", { name: "Export" }).selectOption("carousel");
  async function collect() {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export ZIP" }).click();
    return unzipSync(await readFile(await (await download).path()));
  }
  const unsigned = await collect();
  expect(strFromU8(unsigned["caption.txt"] ?? new Uint8Array())).toContain("3 runs");
  const alt = strFromU8(unsigned["alt-text.txt"] ?? new Uint8Array());
  expect(alt).toContain("3 runs");
  expect(alt).toContain("Winter training");
  expect(alt).not.toMatch(/makerun\.dev|Private run|2026/);
  await page.getByRole("checkbox", { name: /makerun\.dev/ }).check();
  const signed = await collect();
  expect(strFromU8(signed["alt-text.txt"] ?? new Uint8Array())).toContain("makerun.dev");
  expect(signed["01.png"]?.byteLength).toBeGreaterThan(1000);
  expect(Buffer.from(unsigned["01.png"] ?? []).equals(Buffer.from(signed["01.png"] ?? []))).toBe(false);
});
