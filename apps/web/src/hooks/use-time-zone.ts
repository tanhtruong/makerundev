import { useGetSettings } from "@/lib/api/endpoints/settings/settings.gen";
import type { SettingsView } from "@/lib/api/model/settings-view.gen";

function athleteTimeZone(view: SettingsView): string | null {
  return view.settings?.timezone ?? null;
}

export function useTimeZone() {
  return useGetSettings({ query: { select: athleteTimeZone } });
}
