import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

import { activityNow } from "@/lib/demo";
import { Page, PageHeading } from "@/components/layouts/page";
import { LoadError } from "@/components/load-error";
import { ActivityFilters, type Change } from "@/features/activities/components/filter-bar";
import { TrendChart } from "@/features/activities/components/trend-chart";
import { filterParams, type ListSearch } from "@/features/activities/utils/list-search";
import { FIGURES, choices, parseFigure } from "@/features/activities/utils/trend-figures";
import { useTimeZone } from "@/hooks/use-time-zone";
import { useGetActivityTrend } from "@/lib/api/endpoints/activities/activities.gen";
import type { ActivityTrendFigure } from "@/lib/api/model/activity-trend-figure.gen";
import { activityCount, UNITS } from "@/lib/format";

export function ActivityTrends({ figure, search }: { figure: ActivityTrendFigure; search: ListSearch }) {
  const navigate = useNavigate({ from: "/trends" });
  const change = useCallback<Change>(
    (update, replace = false) => {
      void navigate({
        search: (previous) => ({ ...update(previous), figure: previous.figure }),
        replace,
        resetScroll: false,
      });
    },
    [navigate],
  );
  const zone = useTimeZone();
  const query = useGetActivityTrend(
    { figure, ...filterParams(search, zone.data ?? "UTC", activityNow()) },
    { query: { enabled: zone.isSuccess } },
  );
  const trend = query.data;
  return (
    <Page>
      <PageHeading
        aside={
          trend && (
            <span className="text-right text-muted-foreground">
              {trend.series.length} of {activityCount(trend.total)} · {trend.missing} missing
            </span>
          )
        }
      >
        Trends
      </PageHeading>
      <div className="mb-3 flex items-center gap-x-5">
        <label className="w-20 shrink-0 type-label text-muted-foreground" htmlFor="trend-figure">
          Figure
        </label>
        <select
          id="trend-figure"
          value={figure}
          className="h-9 min-w-0 border border-input bg-background px-2 font-medium sm:w-80"
          onChange={(event) => {
            const next = parseFigure(event.target.value);
            void navigate({ search: (previous) => ({ ...previous, figure: next }), resetScroll: false });
          }}
        >
          {choices.map((option) => {
            const info = FIGURES[option];
            const unit = UNITS[info.metric];
            return (
              <option key={option} value={option}>
                {info.label}
                {unit ? ` (${unit})` : ""}
              </option>
            );
          })}
        </select>
      </div>
      <ActivityFilters search={search} change={change} />
      {zone.isError || query.isError ? (
        <LoadError
          onRetry={() => {
            void zone.refetch();
            void query.refetch();
          }}
        >
          The trend could not be loaded.
        </LoadError>
      ) : !trend ? (
        <p role="status">Loading trend…</p>
      ) : trend.total === 0 ? (
        <p>No activities match these filters.</p>
      ) : !trend.series.length ? (
        <p>No matching activity has a reading for {FIGURES[figure].label.toLowerCase()}.</p>
      ) : (
        <TrendChart key={figure} initialActivity={search.activity} trend={trend} timeZone={zone.data ?? null} />
      )}
    </Page>
  );
}
