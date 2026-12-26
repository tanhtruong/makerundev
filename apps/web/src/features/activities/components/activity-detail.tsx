import { Link, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";

import { isDemo } from "@/lib/demo";
import { Page, PageHeading } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { ActivityCharts } from "@/features/activities/components/activity-charts";
import { ActivityBreakdown } from "@/features/activities/components/activity-breakdown";
import { ExclusionToggle } from "@/features/activities/components/exclusion-toggle";
import { PoolLengths } from "@/features/activities/components/pool-lengths";
import { RouteShape } from "@/features/activities/components/route-shape";
import { SummaryStats } from "@/features/activities/components/summary-stats";
import { WorkoutTable } from "@/features/activities/components/workout-table";
import { activityStart } from "@/lib/activity-start";
import { parseListSearch } from "@/features/activities/utils/list-search";
import { useTimeZone } from "@/hooks/use-time-zone";
import { ApiError } from "@/lib/api-client";
import { useGetActivity } from "@/lib/api/endpoints/activities/activities.gen";
import type { ActivityDetail as Detail } from "@/lib/api/model/activity-detail.gen";
import type { ChartAxis } from "@/lib/api/model/chart-axis.gen";
import type { RoutePoint } from "@/lib/api/model/route-point.gen";

type RouteSlot = (points: RoutePoint[], shape: ReactNode) => ReactNode;

export function ActivityDetail({
  activityId,
  axis,
  route,
}: {
  activityId: number;
  axis: ChartAxis | undefined;
  route: RouteSlot;
}) {
  const query = useGetActivity(activityId, axis ? { axis } : undefined, {
    query: {
      placeholderData: (previous) => (previous?.id === activityId ? previous : undefined),
      retry: (failures, error) => !isMissing(error) && failures < 1,
    },
  });
  const timeZone = useTimeZone();

  if (query.isPending || timeZone.isPending) {
    return <Loading />;
  }
  if (query.isError || timeZone.isError) {
    const missing = isMissing(query.error);
    return (
      <Page>
        <PageHeading>{missing ? "Activity not found" : "Activity"}</PageHeading>
        <div role="alert" className="flex items-center gap-4 border-y border-border py-6">
          {missing ? (
            <span>
              There is no activity with this id.{" "}
              <Link to="/activities" className="underline">
                Go to your activities
              </Link>
              .
            </span>
          ) : (
            <>
              <span>The activity could not be loaded.</span>
              <Button
                onClick={() => {
                  void query.refetch();
                  void timeZone.refetch();
                }}
              >
                Try again
              </Button>
            </>
          )}
        </div>
      </Page>
    );
  }
  return <Loaded activity={query.data} timeZone={timeZone.data} route={route} />;
}

function isMissing(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function Loaded({ activity, timeZone, route }: { activity: Detail; timeZone: string | null; route: RouteSlot }) {
  const search = useSearch({ from: "/activities/$activityId" });
  const origin = parseListSearch(search);
  const start = activityStart(activity, timeZone);
  const heading = activity.name ?? start;
  const title = `${heading} - makerundev`;

  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <Page>
      <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground">
        {search.figure ? (
          <Link
            to="/trends"
            search={{ ...origin, figure: search.figure, activity: activity.id }}
            className="hover:text-foreground hover:underline"
          >
            Back to trends
          </Link>
        ) : (
          <Link to="/activities" search={origin} className="hover:text-foreground hover:underline">
            All activities
          </Link>
        )}
        {activity.series.length > 0 && (
          <a className="text-primary hover:underline lg:hidden" href="#activity-charts">
            Jump to charts
          </a>
        )}
      </div>
      <PageHeading
        aside={
          activity.is_running && (
            <Button asChild>
              <Link to="/studio" search={{ run: activity.id }}>
                Create post
              </Link>
            </Button>
          )
        }
      >
        {heading}
      </PageHeading>
      <Meta activity={activity} start={start} />
      <SummaryStats activity={activity} />
      {activity.pool_swim && <PoolLengths swim={activity.pool_swim} />}
      {(activity.route_shape !== null || activity.series.length > 0) && (
        <div className="mt-[var(--section)] grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          {activity.route_shape !== null && (
            <div className="grid lg:sticky lg:top-4 lg:aspect-square lg:max-h-[30rem] lg:w-full lg:self-start">
              {activity.route === null ? (
                <RouteShape shape={activity.route_shape} />
              ) : (
                route(activity.route, <RouteShape shape={activity.route_shape} />)
              )}
            </div>
          )}
          {activity.series.length > 0 && (
            <div
              className={activity.route_shape === null ? "min-w-0 lg:col-span-2" : "min-w-0"}
              id="activity-charts"
              tabIndex={-1}
            >
              <ActivityCharts activity={activity} />
            </div>
          )}
        </div>
      )}
      {activity.workout && <WorkoutTable workout={activity.workout} showsSpeed={activity.shows_speed} />}
      <ActivityBreakdown activity={activity} />
      {activity.counts_for_performance && !isDemo ? (
        <ExclusionToggle activityId={activity.id} excluded={activity.excluded_from_performance} />
      ) : (
        activity.sport === "treadmill_running" && (
          <div className="mt-[var(--section)] border-t border-border pt-5">
            <p className="max-w-[65ch] text-muted-foreground">
              Treadmill runs don't count toward VDOT and critical speed on the training load page: a treadmill's
              distance comes from belt or footpod calibration and can inflate an effort.
            </p>
          </div>
        )
      )}
    </Page>
  );
}

function Meta({ activity, start }: { activity: Detail; start: string }) {
  const parts = [
    ...(activity.name === null ? [] : [start]),
    ...(activity.filename === activity.name ? [] : [activity.filename]),
    ...(activity.device ? [activity.device] : []),
    ...activity.sensors.map((sensor) => {
      if (sensor.kind === "other") return sensor.name ?? "External sensor";
      const kind = sensor.kind.replaceAll("_", " ");
      return sensor.name ? `${sensor.name} (${kind})` : kind;
    }),
  ];

  return (
    <p className="-mt-3 mb-8 text-muted-foreground">
      {parts.join(" · ")}
      {activity.garmin_url !== null && (
        <>
          {" · "}
          <a href={activity.garmin_url} rel="noopener" className="text-foreground underline">
            View on Garmin Connect
          </a>
        </>
      )}
      {activity.strava_url !== null && (
        <>
          {" · "}
          <a href={activity.strava_url} rel="noopener" className="text-foreground underline">
            View on Strava
          </a>
        </>
      )}
    </p>
  );
}

function Loading() {
  return (
    <Page>
      <div aria-busy="true" aria-label="Loading the activity">
        <div className="mb-6 h-10 w-96 max-w-full bg-muted" />
        <div className="border-b border-rule pb-2">
          <div className="h-3 w-28 bg-muted" />
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap">
          {Array.from({ length: 6 }, (_, tile) => (
            <div key={tile} className="py-3.5 pr-4 sm:w-48">
              <div className="h-3 w-20 bg-muted" />
              <div className="mt-2 h-6 w-24 bg-muted" />
            </div>
          ))}
        </div>
        <div className="mt-[var(--section)] h-72 bg-muted" />
      </div>
    </Page>
  );
}
