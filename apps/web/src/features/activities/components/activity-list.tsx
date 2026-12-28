import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";

import { activityNow, isDemo } from "@/lib/demo";
import { activityStart } from "@/lib/activity-start";
import { Page } from "@/components/layouts/page";
import { LoadError } from "@/components/load-error";
import { ActivityPreview } from "@/features/activities/components/activity-preview";
import { ActivityTable } from "@/features/activities/components/activity-table";
import { FilterBar } from "@/features/activities/components/filter-bar";
import { ImportForm } from "@/features/activities/components/import-form";
import { Paging } from "@/features/activities/components/paging";
import {
  apiParams,
  DEFAULT_SORT,
  isFiltered,
  type ListSearch,
  withoutFilters,
} from "@/features/activities/utils/list-search";
import { useMotion } from "@/hooks/use-motion";
import { usePageTitle } from "@/hooks/use-page-title";
import { useMedia, usePreferences } from "@/hooks/use-preferences";
import { useTimeZone } from "@/hooks/use-time-zone";
import { useListActivities } from "@/lib/api/endpoints/activities/activities.gen";
import type { ActivityPage } from "@/lib/api/model/activity-page.gen";
import { activityCount, distance, duration, localDay, localTime, sport } from "@/lib/format";

export function ActivityList({ search }: { search: ListSearch }) {
  usePageTitle("Activities");
  const timeZone = useTimeZone();
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    if (rail.current) rail.current.scrollTop = 0;
  }, [search.page]);
  const params = apiParams(search, timeZone.data ?? "UTC", activityNow());
  const query = useListActivities(params, {
    query: {
      placeholderData: (previous) => (previous?.total ? previous : undefined),
      enabled: !search.period || timeZone.isSuccess,
    },
  });
  const total = query.data?.total ?? 0;
  const empty = query.isSuccess && total === 0 && !isFiltered(search);

  const {
    preferences: { layout },
  } = usePreferences();
  const wide = useMedia("(min-width: 900px)");
  const split = wide && layout !== "focus";
  const items = query.data?.items;
  const selected = items?.find((a) => a.id === search.activity) ?? (split ? items?.[0] : undefined);
  const table = layout === "table" && !(search.dashboard && search.activity && selected);
  const hideList = !split && selected && !table;
  const preview = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const motion = useMotion();
  useLayoutEffect(() => {
    const row = rail.current?.querySelector<HTMLElement>('a[aria-current="true"]') ?? null;
    const last = previous.current;
    previous.current = row;
    if (!motion || !row || !preview.current || row === last || (split && !last?.isConnected)) return;
    const offset = split && last ? last.offsetTop - row.offsetTop : 0;
    const highlight = row.querySelector("[data-selection]")?.animate({ translate: [`0 ${offset}px`, "0 0"] }, motion);
    const entrance = preview.current.animate(
      { opacity: [0.68, 1], translate: [split ? `0 ${offset > 0 ? -12 : 12}px` : "12px 0", "0 0"] },
      motion,
    );
    return () => {
      highlight?.cancel();
      entrance.cancel();
    };
  }, [selected?.id, split, motion]);
  const back = search.dashboard && (
    <Link
      to="/"
      search={{ week: search.dashboard, scope: search.sport ? undefined : "all" }}
      className="mb-3 inline-flex min-h-9 items-center text-sm font-medium text-primary hover:underline"
    >
      Back to dashboard
    </Link>
  );
  const heading = (
    <div className="mb-5 flex items-baseline gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Activities</h1>
      {total > 0 && <span className="text-sm text-muted-foreground">{activityCount(total)}</span>}
    </div>
  );
  const list = (
    <>
      {back}
      {heading}
      {split && selected && !table && (
        <a className="sr-only focus:not-sr-only focus:block focus:py-2" href="#activity-preview">
          Skip to preview
        </a>
      )}
      {!empty && <FilterBar search={search} compact={!table} />}
      <ListBody query={query} timeZone={timeZone} search={search} table={table} selected={selected?.id} />
    </>
  );
  return (
    <>
      {!isDemo && <ImportForm empty={empty} open={Boolean(search.upload)} />}
      {empty || table || query.isError || timeZone.isError ? (
        <Page>{list}</Page>
      ) : (
        <div
          className={
            split
              ? `mx-auto flex max-w-[1640px] items-start ${layout === "right" ? "flex-row-reverse" : ""}`
              : "mx-auto max-w-[1080px]"
          }
        >
          <aside
            data-scroll-restoration-id={`activity-log-${search.page ?? 1}`}
            ref={rail}
            hidden={Boolean(hideList)}
            className={
              split
                ? `sticky top-0 max-h-dvh min-h-[calc(100dvh-4.25rem)] w-[27.25%] max-w-[410px] min-w-[310px] shrink-0 overflow-y-auto bg-muted px-5 py-[var(--section)] ${layout === "right" ? "border-l" : "border-r"}`
                : "px-4 py-6"
            }
          >
            {list}
          </aside>
          {selected && (
            <div ref={preview} className="relative mx-4 my-[var(--section)] min-w-0 flex-1 sm:mx-8 xl:mx-14">
              {!split && back && <div>{back}</div>}
              {!split && (
                <Link
                  className="mr-3 mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary"
                  to="/activities"
                  search={(previous) => ({ ...previous, activity: undefined })}
                >
                  All activities
                </Link>
              )}
              <ActivityPreview
                standalone={!split}
                key={selected.id}
                activity={selected}
                timeZone={timeZone.data ?? null}
              />
            </div>
          )}
          {split && !selected && <div className="flex-1 px-10 py-8">{query.isPending ? <LoadingRows /> : null}</div>}
        </div>
      )}
    </>
  );
}

function ListBody({
  query,
  timeZone,
  search,
  table,
  selected,
}: {
  query: UseQueryResult<ActivityPage, unknown>;
  timeZone: UseQueryResult<string | null, unknown>;
  search: ListSearch;
  table: boolean;
  selected?: number;
}): ReactNode {
  const results = useRef<HTMLDivElement>(null);
  function focusFirstActivity() {
    results.current?.querySelector<HTMLAnchorElement>(table ? "tbody a" : "nav a")?.focus({ preventScroll: true });
  }
  if (query.isError || timeZone.isError) {
    return (
      <LoadError
        onRetry={() => {
          void query.refetch();
          void timeZone.refetch();
        }}
      >
        The activity list could not be loaded.
      </LoadError>
    );
  }
  if (query.isPending || timeZone.isPending) {
    return <LoadingRows />;
  }
  const { items, total } = query.data;
  const page = search.page ?? 1;
  if (total === 0) {
    if (isFiltered(search)) return <NoMatches search={search} />;
    return isDemo ? <p>No sample activities are available.</p> : <EmptyState />;
  }
  if (items.length === 0) {
    return (
      <p className="border-y border-border py-6">
        There is no page {page}.{" "}
        <Link to="/activities" search={(previous) => ({ ...previous, page: undefined })} className="underline">
          Go to the first page
        </Link>
        .
      </p>
    );
  }
  return (
    <div ref={results} aria-busy={query.isPlaceholderData} className="transition-opacity aria-busy:opacity-60">
      {table ? (
        <ActivityTable activities={items} timeZone={timeZone.data} sort={search.sort ?? DEFAULT_SORT} />
      ) : (
        <nav aria-label="Activity list" className="isolate grid grid-cols-1">
          {items.map((item) => (
            <Link
              key={item.id}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                event.preventDefault();
                const row = event.currentTarget;
                const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
                if (next instanceof HTMLAnchorElement) next.focus();
              }}
              to="/activities"
              preload={false}
              search={(previous) => ({ ...previous, activity: item.id })}
              aria-current={item.id === selected ? "true" : undefined}
              activeOptions={{ exact: true }}
              className="group relative flex items-start justify-between gap-3 border-b px-3 py-[var(--row)] text-sm transition-colors hover:bg-accent aria-[current=true]:rounded-md aria-[current=true]:border-transparent aria-[current=true]:text-primary aria-[current=true]:hover:bg-transparent"
            >
              {item.id === selected && (
                <span
                  aria-hidden="true"
                  data-selection
                  className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-selected"
                />
              )}
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="line-clamp-2 text-[15px] font-medium wrap-anywhere">
                    {item.name ?? activityStart(item, timeZone.data)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="invisible size-1.5 shrink-0 rounded-full bg-primary group-aria-[current=true]:visible"
                  />
                </span>
                <span className="mt-1 block truncate text-[13px] text-muted-foreground">
                  {item.name
                    ? `${sport(item.sport)} · ${localDay(item.start_time, timeZone.data)} · ${localTime(item.start_time, timeZone.data)}`
                    : item.filename}
                </span>
              </span>
              <span className="shrink-0 text-right text-[15px] font-medium">
                {distance(item.distance_m)} km
                <span className="mt-1 block text-[13px] font-normal text-muted-foreground">
                  {duration(item.moving_s)}
                </span>
              </span>
            </Link>
          ))}
        </nav>
      )}
      <Paging
        page={page}
        shown={items.length}
        total={total}
        loading={query.isPlaceholderData}
        focusFirstActivity={focusFirstActivity}
      />
    </div>
  );
}

function NoMatches({ search }: { search: ListSearch }) {
  return (
    <p className="border-y border-border py-6">
      No activities match these filters.{" "}
      <Link to="/activities" search={withoutFilters(search)} className="underline">
        Clear the filters
      </Link>
      .
    </p>
  );
}

function LoadingRows() {
  return (
    <div aria-busy="true" aria-label="Loading activities" className="border-t border-rule">
      {Array.from({ length: 8 }, (_, row) => (
        <div key={row} className="flex items-center gap-6 border-b border-border py-3.5">
          <div className="h-3 w-28 bg-muted" />
          <div className="h-3 w-48 bg-muted" />
          <div className="h-2 flex-1 bg-muted" />
          <div className="h-3 w-16 bg-muted" />
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="border-y border-border py-10">
      <p className="font-semibold">No activities yet.</p>
      <p className="mt-2 max-w-[65ch] text-muted-foreground">
        Export a FIT, GPX or TCX file from your watch and import it above, or sync from{" "}
        <Link to="/strava" className="text-foreground underline">
          Strava
        </Link>{" "}
        or{" "}
        <Link to="/garmin" className="text-foreground underline">
          Garmin Connect
        </Link>
        .
      </p>
    </div>
  );
}
