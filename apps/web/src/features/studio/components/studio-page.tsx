import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { isDemo } from "@/lib/demo";
import { Page, PageHeading } from "@/components/layouts/page";
import { LoadError } from "@/components/load-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Editor } from "@/features/studio/components/editor";
import { useTimeZone } from "@/hooks/use-time-zone";
import { activityStart } from "@/lib/activity-start";
import {
  getListActivitiesQueryKey,
  useGetStudioRun,
  useListActivities,
} from "@/lib/api/endpoints/activities/activities.gen";
import { getGarminStatusQueryKey, useGarminStatus, useStartGarminSync } from "@/lib/api/endpoints/garmin/garmin.gen";
import type { Sport } from "@/lib/api/model/sport.gen";
import { distance, duration, localDay, sport } from "@/lib/format";

const sports: Sport[] = ["running", "treadmill_running", "trail_running"];
const pageSize = 8;

function Connection() {
  const cache = useQueryClient();
  const status = useGarminStatus({ query: { refetchInterval: (q) => (q.state.data?.sync?.syncing ? 2000 : false) } });
  const start = useStartGarminSync({
    mutation: {
      onSuccess: (next) => {
        cache.setQueryData(getGarminStatusQueryKey(), next);
        void cache.invalidateQueries({ queryKey: getGarminStatusQueryKey() });
      },
    },
  });
  const busy = !!status.data?.sync?.syncing || start.isPending;
  const wasSyncing = useRef(false);
  useEffect(() => {
    if (wasSyncing.current && !busy) {
      void cache.invalidateQueries({ queryKey: getListActivitiesQueryKey() });
      void cache.invalidateQueries({ predicate: (query) => query.meta?.studio === true });
    }
    wasSyncing.current = busy;
  }, [busy, cache]);
  const connected = status.data?.key_saved;
  const sync = status.data?.sync;
  const notice = sync && !busy && sync.outcome && sync.outcome !== "up_to_date" ? "Check sync status" : null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
      {start.isError && <span role="alert">Check Garmin sync.</span>}
      <Link to="/garmin" className="font-medium text-primary hover:underline">
        {notice ?? (connected ? "Garmin Connect" : "Connect Garmin")}
      </Link>
      {connected && (
        <Button
          disabled={busy}
          onClick={() => {
            start.mutate();
          }}
        >
          {busy ? "Syncing…" : "Sync now"}
        </Button>
      )}
    </div>
  );
}

export function StudioPage({ selected }: { selected: number | undefined }) {
  const zone = useTimeZone();
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const recent = useListActivities({ sport: sports, limit: pageSize, offset: 0, q: "" });
  const runs = useListActivities({ sport: sports, limit: pageSize, offset, q });
  const latest = recent.data?.items[0]?.id;
  const [initialRun, setInitialRun] = useState(latest);
  if (initialRun === undefined && latest !== undefined) setInitialRun(latest);
  const id = selected ?? initialRun;
  return (
    <Page>
      <PageHeading aside={!isDemo && <Connection />}>Studio</PageHeading>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(13rem,22%)_minmax(0,1fr)] xl:gap-9">
        <aside>
          {id && (
            <Button
              className="w-full lg:hidden"
              aria-expanded={open}
              onClick={() => {
                setOpen(!open);
              }}
              disabled={busy}
            >
              {open ? "Close run picker" : "Choose run"}
            </Button>
          )}
          <div className={open ? "max-lg:mt-3" : "max-lg:hidden"}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Runs</h2>
              <span className="text-sm text-muted-foreground">{runs.data?.total}</span>
            </div>
            <Input
              type="search"
              aria-label="Search runs"
              placeholder="Search runs"
              maxLength={100}
              value={q}
              onChange={(event) => {
                setOffset(0);
                setQ(event.target.value);
              }}
            />
            <nav
              aria-label="Run picker"
              className="mt-3 divide-y divide-border border-y border-border max-lg:max-h-64 max-lg:overflow-y-auto"
            >
              {runs.isPending ? (
                <p className="py-4 text-sm">Loading runs…</p>
              ) : runs.isError ? (
                <LoadError onRetry={() => void runs.refetch()}>Could not load runs.</LoadError>
              ) : !runs.data.total ? (
                <p className="py-4 text-sm">{q ? "No matching runs." : "No runs yet."}</p>
              ) : (
                runs.data.items.map((run) => (
                  <Link
                    key={run.id}
                    to="/studio"
                    search={{ run: run.id }}
                    disabled={busy}
                    onClick={() => {
                      setOpen(false);
                    }}
                    resetScroll={false}
                    aria-current={id === run.id ? "true" : undefined}
                    className="block p-3 text-sm hover:bg-muted aria-current:bg-selected aria-current:text-primary"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <strong className="truncate font-semibold">{run.name || sport(run.sport)}</strong>
                      {id === run.id && (
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          className="shrink-0"
                          aria-hidden="true"
                        >
                          <path d="m2 8 4 4 8-8" />
                        </svg>
                      )}
                    </span>
                    <span className="mt-1 flex flex-wrap justify-between gap-x-1 text-[13px]">
                      <span>{localDay(run.start_time, zone.data ?? null)}</span>
                      <span>{distance(run.distance_m)} km</span>
                    </span>
                  </Link>
                ))
              )}
            </nav>
            {(offset > 0 || (runs.data?.total ?? 0) > pageSize) && (
              <div className="mt-3 flex justify-between">
                <Button
                  disabled={!offset}
                  onClick={() => {
                    setOffset(offset - pageSize);
                  }}
                >
                  Newer
                </Button>
                <Button
                  disabled={offset + pageSize >= (runs.data?.total ?? 0)}
                  onClick={() => {
                    setOffset(offset + pageSize);
                  }}
                >
                  Older
                </Button>
              </div>
            )}
          </div>
        </aside>
        {id ? (
          <SelectedRun key={id} id={id} zone={zone.data ?? null} setBusy={setBusy} />
        ) : recent.isSuccess ? (
          <section className="bg-muted p-8">
            <h2 className="mb-2 text-xl font-semibold">Start with a run</h2>
            <p className="max-w-prose text-muted-foreground">
              Sync activities from Garmin Connect or use Import to add a FIT, GPX or TCX file. Choose a run here to make
              a carousel or an animated Reel.
            </p>
            <Button className="mt-5" asChild>
              <Link to="/garmin">Set up Garmin</Link>
            </Button>
          </section>
        ) : null}
      </div>
    </Page>
  );
}

function SelectedRun({ id, zone, setBusy }: { id: number; zone: string | null; setBusy: (busy: boolean) => void }) {
  const [manual, setManual] = useState<number>();
  const query = useGetStudioRun(id, manual ? { connect_distance_m: manual } : undefined, {
    query: { retry: false, meta: { studio: true } },
  });
  if (query.isPending) return <p role="status">Loading preview…</p>;
  if (query.isError)
    return (
      <LoadError
        onRetry={() => {
          void query.refetch();
        }}
      >
        Choose another run or try loading this one again.
      </LoadError>
    );
  const run = query.data;
  return (
    <Editor
      data={run.story}
      key={manual}
      setBusy={setBusy}
      manual={manual}
      setManual={setManual}
      heading={
        <div>
          <h2 className="text-xl font-semibold tracking-tight wrap-anywhere">
            <Link className="hover:underline" to="/activities/$activityId" params={{ activityId: id }}>
              {run.name || sport(run.sport)}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{activityStart(run, zone)}</p>
          <p className="mt-1 text-sm">
            {distance(run.story.distance_m)} km · {duration(run.story.moving_s)} moving
          </p>
        </div>
      }
    />
  );
}
