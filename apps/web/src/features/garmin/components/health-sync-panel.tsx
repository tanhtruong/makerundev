import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { syncOutcome } from "@/features/garmin/utils/sync-outcome";
import { getGarminHealthStatusQueryKey, useStartHealthSync } from "@/lib/api/endpoints/garmin/garmin.gen";
import type { HealthStatus } from "@/lib/api/model/health-status.gen";
import { localDay, localTime } from "@/lib/format";

function progress(status: HealthStatus, timeZone: string | null) {
  const { outcome, resume_at, requests, remaining, last_sync_at } = status;
  const left = remaining === 1 ? "1 request left" : `${remaining} requests left`;
  if (status.syncing) return `Syncing health. ${left}.`;
  if (!outcome) return "The first year takes several syncs, up to 10 requests at a time.";
  const message = outcome === "partial" ? "More history available." : syncOutcome({ outcome, resume_at }, new Date());
  const last = last_sync_at
    ? ` Last sync ${localDay(last_sync_at, timeZone)} ${localTime(last_sync_at, timeZone)}.`
    : "";
  return `${message}${remaining ? ` ${requests} completed, ${left}.` : ""}${last}`;
}

export function HealthSyncPanel({
  status,
  activitySyncing,
  timeZone,
}: {
  status: HealthStatus;
  activitySyncing: boolean;
  timeZone: string | null;
}) {
  const cache = useQueryClient();
  const start = useStartHealthSync({
    mutation: {
      onSuccess: (next) => {
        cache.setQueryData(getGarminHealthStatusQueryKey(), next);
      },
    },
  });
  return (
    <section aria-label="Daily health" className="mt-8 border-y border-border py-6">
      <h2 className="font-condensed text-2xl leading-tight font-bold">Daily health</h2>
      <p className="mt-2 max-w-[65ch] text-muted-foreground">
        Import sleep, HRV, resting heart rate, Body Battery, stress, VO2 max and weight. The original reports stay in
        your data directory.
      </p>
      <p className="mt-3 max-w-[65ch]" aria-live="polite">
        {progress(status, timeZone)}
      </p>
      <Button
        className="mt-4"
        disabled={activitySyncing || status.syncing || start.isPending}
        onClick={() => {
          start.mutate();
        }}
      >
        {status.remaining ? "Continue health sync" : "Sync health"}
      </Button>
      {start.isError && (
        <p role="alert" className="mt-2 text-sm">
          Health sync could not start. Wait for any other Garmin sync to finish and try again.
        </p>
      )}
    </section>
  );
}
