import { Link } from "@tanstack/react-router";

import { isDemo } from "@/lib/demo";
import { LoadError } from "@/components/load-error";
import { useListActivities } from "@/lib/api/endpoints/activities/activities.gen";
import type { ActivitySummary } from "@/lib/api/model/activity-summary.gen";
import { RECENT_METRICS, type RecentMetric } from "@/lib/dashboard-preferences";
import type { Dashboard } from "@/lib/api/model/dashboard.gen";
import type { Sport } from "@/lib/api/model/sport.gen";
import { activityStart } from "@/lib/activity-start";
import {
  distance,
  duration,
  heartRate,
  localDay,
  localTime,
  metres,
  pace,
  speed,
  sport as sportName,
  trimp,
  withUnit,
} from "@/lib/format";

function value(item: ActivitySummary, key: RecentMetric) {
  switch (key) {
    case "distance":
      return withUnit("distance", distance(item.distance_m));
    case "time":
      return duration(item.moving_s);
    case "elapsed":
      return duration(item.elapsed_s);
    case "climb":
      return withUnit("metres", metres(item.elevation_gain_m));
    case "heart":
      return withUnit("heart_rate", heartRate(item.avg_heart_rate_bpm));
    case "trimp":
      return trimp(item.trimp);
    case "rate":
      return item.shows_speed ? withUnit("speed", speed(item.speed_mps)) : withUnit("pace", pace(item.pace_s_per_km));
  }
}

export function RecentActivities({
  data,
  sport,
  metrics,
}: {
  data: Dashboard;
  sport?: Sport[];
  metrics: RecentMetric[];
}) {
  const to = data.through;
  const query = useListActivities({ limit: 5, sport, to });
  const search = { sport, dashboard: data.days[0]?.date };
  const zone = data.timezone;
  const bars = metrics.includes("distance") && metrics.length <= 5;
  const columns = [
    bars ? "minmax(0,1.65fr) minmax(0,1fr)" : "minmax(0,1fr)",
    ...metrics.map((key) => (key === "rate" || key === "elapsed" || key === "time" ? "7rem" : "5.5rem")),
  ].join(" ");
  const grid = "items-center gap-x-2 @min-[55rem]:grid @min-[55rem]:px-2 @min-[70rem]:gap-x-3";
  const label = (key: RecentMetric) => (key === "rate" && sport ? "Pace" : RECENT_METRICS[key]);
  const longest = Math.max(0, ...(query.data?.items.map((item) => item.distance_m) ?? []));
  return (
    <section aria-labelledby="recent-heading" className="@container min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title" id="recent-heading">
          {sport ? "Recent runs" : "Recent activities"}
        </h2>
        <Link to="/activities" search={search} className="text-sm font-medium text-primary hover:underline">
          {sport ? "View all runs" : "View all activities"}
        </Link>
      </div>
      {query.isError ? (
        <LoadError
          onRetry={() => {
            void query.refetch();
          }}
        >
          Recent activities could not be loaded.
        </LoadError>
      ) : !query.data ? (
        <p role="status">Loading activities…</p>
      ) : !query.data.total ? (
        <p className="max-w-[65ch] text-muted-foreground">
          No {sport ? "runs" : "activities"} through this week.{" "}
          {isDemo ? (
            <Link className="text-primary underline" to="/">
              Return to the latest week
            </Link>
          ) : (
            <>
              <Link className="text-primary underline" to="/activities" search={{ upload: 1 }}>
                Import a file
              </Link>{" "}
              or sync from{" "}
              <Link className="text-primary underline" to="/garmin">
                Garmin
              </Link>{" "}
              or{" "}
              <Link className="text-primary underline" to="/strava">
                Strava
              </Link>
              .
            </>
          )}
        </p>
      ) : (
        <>
          {metrics.length > 0 && (
            <div
              aria-hidden="true"
              className={`${grid} mb-2 hidden text-right text-[13px] text-muted-foreground`}
              style={{ gridTemplateColumns: columns }}
            >
              <span className="text-left">Activity</span>
              {bars && <span />}
              {metrics.map((key) => (
                <span key={key}>{label(key)}</span>
              ))}
            </div>
          )}
          <ul className="divide-y border-y">
            {query.data.items.map((item) => (
              <li key={item.id}>
                <Link
                  to="/activities"
                  search={{ ...search, to, activity: item.id }}
                  className={`group block py-[var(--cell)] text-sm hover:bg-muted ${grid}`}
                  style={{ gridTemplateColumns: columns }}
                >
                  <span className="block min-w-0">
                    <span className="line-clamp-2 text-[15px] font-medium wrap-anywhere group-hover:underline">
                      {item.name ?? activityStart(item, zone)}
                    </span>
                    {item.name && (
                      <span className="block text-muted-foreground">
                        {!sport && sportName(item.sport) + " · "}
                        {localDay(item.start_time, zone)} · {localTime(item.start_time, zone)}
                      </span>
                    )}
                  </span>
                  {bars && (
                    <span className="hidden h-1.5 @min-[55rem]:block">
                      <span
                        className="chart-bar block h-full bg-primary/75 group-hover:bg-primary"
                        style={{ width: longest ? `${(100 * item.distance_m) / longest}%` : "0%" }}
                      />
                    </span>
                  )}
                  {metrics.length > 0 && (
                    <span className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-2 @min-[55rem]:contents">
                      {metrics.map((key) => (
                        <span key={key} className="@min-[55rem]:text-right">
                          <span className="block text-xs text-muted-foreground @min-[55rem]:sr-only">
                            {label(key)}{" "}
                          </span>
                          <span className={key === "distance" ? "font-semibold" : ""}>{value(item, key)}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
