import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import { AppProvider } from "@/app/provider";
import { createAppRouter } from "@/app/router";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { SettingsView } from "@/lib/api/model/settings-view.gen";
import { server } from "@/testing/server";

function settingsIn(timezone: string | null) {
  const view: SettingsView = {
    settings:
      timezone === null
        ? null
        : {
            threshold_heart_rate_bpm: null,
            zone_floors_bpm: null,
            max_heart_rate_bpm: 190,
            resting_heart_rate_bpm: 50,
            trimp_coefficients: "male",
            zone_model: "max_hr_percent",
            zone_thresholds_percent: [60, 70, 80, 90],
            body_mass_kg: 70,
            timezone,
          },
    defaults: {
      trimp_coefficients: "male",
      zone_model: "max_hr_percent",
      zone_thresholds_percent: [60, 70, 80, 90],
      timezone: "Europe/Copenhagen",
    },
    zone_starts_bpm: null,
    highest_heart_rate_bpm: null,
    timezones: [],
  };
  return http.get("/api/settings", () => HttpResponse.json(view));
}

export function renderActivity(activity: ActivityDetail, timezone: string | null, url = "/activities/7") {
  server.use(
    http.get("/api/activities/7", () => HttpResponse.json(activity)),
    settingsIn(timezone),
  );
  const router = createAppRouter(createMemoryHistory({ initialEntries: [url] }));
  render(
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>,
  );
}
