import { Link } from "@tanstack/react-router";

import { Page } from "@/components/layouts/page";
import { LoadError } from "@/components/load-error";
import { StepIcon } from "@/components/ui/step-icon";
import { Button } from "@/components/ui/button";
import { RecentActivities } from "@/features/dashboard/components/recent-activities";
import { WeekOverview, WeeklyProgress } from "@/features/dashboard/components/week-overview";
import { usePreferences } from "@/hooks/use-preferences";
import { useGetDashboard } from "@/lib/api/endpoints/dashboard/dashboard.gen";
import type { Dashboard } from "@/lib/api/model/dashboard.gen";
import type { Sport } from "@/lib/api/model/sport.gen";
import { moveDay } from "@/lib/calendar";
import { calendarDay } from "@/lib/format";

export type DashboardSearch = { week?: string; scope?: "all" };
const RUNS: Sport[] = ["running", "trail_running", "treadmill_running"];

export function DashboardPage({ search }: { search: DashboardSearch }) {
  const { preferences } = usePreferences();
  const sport = search.scope ? undefined : RUNS;
  const query = useGetDashboard({ week: search.week, sport });
  const data = query.data;
  return (
    <Page>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule pb-2 sm:mb-5 sm:pb-4">
        <h1 className="text-[clamp(1.5rem,3vw,2rem)] leading-tight font-semibold tracking-tight">Dashboard</h1>
        <div role="group" aria-label="Activities to include" className="flex items-center gap-4 text-sm sm:text-base">
          {([undefined, "all"] as const).map((scope) => (
            <Link
              key={scope ?? "runs"}
              to="/"
              search={{ week: search.week, scope }}
              resetScroll={false}
              activeOptions={{ exact: true }}
              data-active={search.scope === scope}
              className="inline-flex min-h-10 items-center border-b-2 border-transparent font-medium text-muted-foreground hover:text-foreground data-[active=true]:border-primary data-[active=true]:text-primary"
            >
              {scope ? "All sports" : "Runs"}
            </Link>
          ))}
        </div>
      </div>
      {query.isError ? (
        <LoadError
          onRetry={() => {
            void query.refetch();
          }}
        >
          This week could not be loaded.
        </LoadError>
      ) : !data ? (
        <p role="status">Loading training…</p>
      ) : (
        <>
          <div className={preferences.progress ? "grid gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}>
            <section
              aria-labelledby="week-heading"
              className={preferences.progress ? "min-w-0 lg:pr-8 xl:pr-12" : "min-w-0"}
            >
              <WeekNavigation data={data} scope={search.scope} />
              <WeekOverview data={data} sport={sport} />
            </section>
            {preferences.progress && <WeeklyProgress data={data} scope={search.scope} />}
          </div>
          {preferences.recent && <RecentActivities data={data} sport={sport} />}
        </>
      )}
    </Page>
  );
}

function WeekNavigation({ data, scope }: { data: Dashboard; scope?: "all" }) {
  const start = data.days[0]?.date ?? data.through;
  const end = moveDay(start, 6);
  const current = end >= data.today;
  const previous = moveDay(start, -7);
  const next = moveDay(start, 7);
  const date = calendarDay(start);
  return (
    <div className="flex items-start justify-between gap-x-2">
      <div aria-live="polite">
        <h2 className="section-title" id="week-heading">
          {current ? "This week" : "Training week"}
        </h2>
        <p className="mt-1 text-[13px] text-muted-foreground sm:text-sm">
          {start.slice(0, 4) === end.slice(0, 4) ? date.slice(0, -5) : date} - {calendarDay(end)}
          <span className="block sm:inline">
            <span className="hidden sm:inline"> · </span>
            {data.timezone}
          </span>
        </p>
      </div>
      <nav aria-label="Training week" className="flex w-[5.5rem] shrink-0 flex-wrap items-center gap-2 sm:w-auto">
        {!current && (
          <Link
            to="/"
            search={{ scope }}
            className="mr-1 text-sm font-medium text-primary hover:underline max-sm:order-last max-sm:w-full max-sm:text-center"
          >
            This week
          </Link>
        )}
        <WeekArrow scope={scope} week={previous} disabled={previous < "0002-01-01"} previous />
        <WeekArrow scope={scope} week={next} disabled={current} />
      </nav>
    </div>
  );
}

function WeekArrow({ scope, week, previous, disabled }: DashboardSearch & { previous?: boolean; disabled: boolean }) {
  const label = previous ? "Previous week" : "Next week";
  const icon = <StepIcon previous={previous} />;
  return disabled ? (
    <Button disabled aria-label={label} className="size-10 p-0 opacity-60">
      {icon}
    </Button>
  ) : (
    <Button asChild className="size-10 p-0">
      <Link to="/" search={{ week, scope }} aria-label={label}>
        {icon}
      </Link>
    </Button>
  );
}
