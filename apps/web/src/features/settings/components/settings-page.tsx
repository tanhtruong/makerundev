import type { ReactNode } from "react";

import { Page, PageHeading } from "@/components/layouts/page";
import { LoadError } from "@/components/load-error";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { MOTION_SCALE, usePreferences } from "@/hooks/use-preferences";
import { useGetSettings } from "@/lib/api/endpoints/settings/settings.gen";

export function SettingsPage({ children }: { children?: ReactNode }) {
  const query = useGetSettings();

  return (
    <Page>
      <PageHeading>Settings</PageHeading>
      <TransitionSpeed />
      <p className="mb-8 max-w-[65ch] text-muted-foreground">
        Your heart rate and body mass. Zones, TRIMP and estimated power are computed from them.
      </p>
      {query.isPending ? (
        <LoadingFields />
      ) : query.isError ? (
        <LoadError onRetry={() => void query.refetch()}>Your settings could not be loaded.</LoadError>
      ) : (
        <SettingsForm view={query.data} />
      )}
      {children}
    </Page>
  );
}

function TransitionSpeed() {
  const { preferences, motionScale, change, saved } = usePreferences();
  const speeds = Object.keys(MOTION_SCALE) as (keyof typeof MOTION_SCALE)[];
  return (
    <div
      role="group"
      aria-labelledby="speed-label"
      aria-describedby="speed-note"
      className="mb-7 grid max-w-2xl items-center gap-3 border-b border-rule pb-6 sm:grid-cols-[1fr_19rem] sm:gap-6"
    >
      <div>
        <p id="speed-label" className="font-semibold">
          Transition speed
        </p>
        <p id="speed-note" className="mt-1 text-sm text-muted-foreground">
          {!motionScale && preferences.speed !== "off"
            ? "Animations are off while your device requests reduced motion."
            : "Applies immediately in this browser."}
        </p>
      </div>
      <div className="grid grid-cols-4 rounded-md border border-rule p-0.5">
        {speeds.map((speed) => (
          <label key={speed} className="relative">
            <input
              type="radio"
              name="transition-speed"
              value={speed}
              checked={preferences.speed === speed}
              onChange={() => {
                change({ speed });
              }}
              className="peer absolute inset-0 size-full opacity-0"
            />
            <span className="flex min-h-9 items-center justify-center rounded-sm text-sm font-medium peer-checked:bg-primary peer-checked:text-background peer-hover:not-peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary forced-colors:peer-checked:underline pointer-coarse:min-h-11">
              {speed.charAt(0).toUpperCase() + speed.slice(1)}
            </span>
          </label>
        ))}
      </div>
      {!saved && (
        <p role="status" className="text-sm sm:col-span-2">
          Browser storage is unavailable. This choice lasts until you reload.
        </p>
      )}
    </div>
  );
}

function LoadingFields() {
  return (
    <div aria-busy="true" aria-label="Loading settings" className="grid max-w-2xl gap-6">
      {Array.from({ length: 4 }, (_, section) => (
        <div key={section} className="grid gap-3 border-t border-rule pt-3">
          <div className="h-3 w-24 bg-muted" />
          <div className="h-8 w-48 bg-muted" />
        </div>
      ))}
    </div>
  );
}
