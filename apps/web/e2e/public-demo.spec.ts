import { gpx } from "./gpx";
import { expect, test } from "./server";

test.use({ app: "public_demo_e2e_server:create", serverEnv: { PYTHONPATH: "scripts" } });

test("visitors can explore the sample workout and training load but cannot import or connect accounts", async ({
  page,
  request,
}) => {
  const attempt = await request.post("/api/activities", {
    multipart: {
      files: {
        name: "extra.gpx",
        mimeType: "application/gpx+xml",
        buffer: Buffer.from(gpx("Extra", "2026-10-12T10:00:00Z", 1)),
      },
    },
  });
  expect(attempt.status()).toBe(405);
  expect((await request.put("/api/settings")).status()).toBe(405);
  expect((await request.get("/strava/callback")).status()).toBe(404);
  expect((await request.get("/api/garmin")).status()).toBe(404);

  await page.clock.setFixedTime(new Date("2027-01-19T12:00:00Z"));
  await page.goto("/");
  await page.getByRole("link", { name: /6 x 800 m/ }).click();
  const preview = page.getByRole("region", { name: "Activity preview" });
  await preview.getByRole("link", { name: "Full activity" }).click();
  await expect(page.getByLabel("Summary").getByRole("definition").first()).toHaveText("10.51 km");
  await expect(page.getByRole("button", { name: /Exclude from VDOT/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page.getByRole("region", { name: "Post preview" }).getByRole("img")).toBeVisible();

  await page.getByRole("link", { name: "Training load" }).click();
  await expect(page.getByRole("table", { name: "By week" })).toContainText("18 Oct 2026");
  await page.goto("/activities?upload=1&period=this_month");
  await expect(page.getByRole("heading", { name: "6 x 800 m" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Import files" })).toHaveCount(0);
  await expect(page.getByLabel("Import activities")).toHaveCount(0);
});

test("clearing an empty demo search loads the workouts without offering account connections", async ({ page }) => {
  await page.goto("/activities?q=absent");
  const clear = page.getByRole("link", { name: "Clear the filters" });
  await expect(clear).toBeVisible();

  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/api/activities" && !url.searchParams.has("q"),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  try {
    await clear.click();
    await expect(clear).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^(Strava|Garmin Connect)$/ })).toHaveCount(0);
    await expect(page.getByRole("complementary").getByLabel("Loading activities")).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole("heading", { name: "6 x 800 m" })).toBeVisible();
});
