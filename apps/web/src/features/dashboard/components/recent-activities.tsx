import { Link } from "@tanstack/react-router";

import { LoadError } from "@/components/load-error";
import { useListActivities } from "@/lib/api/endpoints/activities/activities.gen";
import type { Dashboard } from "@/lib/api/model/dashboard.gen";
import type { Sport } from "@/lib/api/model/sport.gen";
import { activityStart } from "@/lib/activity-start";
import { distance, duration, heartRate, localDay, localTime, pace, sport as sportName, withUnit } from "@/lib/format";

export function RecentActivities({ data, sport }: { data: Dashboard; sport?: Sport[] }) {
  const to = data.through;
  const query = useListActivities({ limit: 5, sport, to });
  const search = { sport, dashboard: data.days[0]?.date };
  const zone = data.timezone;
  const longest = Math.max(0, ...(query.data?.items.map((item) => item.distance_m) ?? []));
  return (
    <section aria-labelledby="recent-heading" className="mt-[var(--section)] border-t border-rule pt-5">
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
        </p>
      ) : (
        <ul className="divide-y border-y">
          {query.data.items.map((item) => (
            <li key={item.id}>
              <Link
                to="/activities"
                search={{ ...search, to, activity: item.id }}
                className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-[var(--cell)] text-sm hover:bg-muted sm:grid-cols-[minmax(0,1fr)_6rem_6rem_7rem] md:px-2 lg:grid-cols-[minmax(0,1.65fr)_1fr_7rem_7rem_8rem_7rem]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium group-hover:underline">
                    {item.name ?? activityStart(item, zone)}
                  </span>
                  {item.name && (
                    <span className="block text-muted-foreground">
                      {localDay(item.start_time, zone)} · {localTime(item.start_time, zone)}
                    </span>
                  )}
                </span>
                <span className="h-1.5 max-lg:hidden">
                  <span
                    className="block h-full bg-primary/75 group-hover:bg-primary"
                    style={{ width: longest ? `${(100 * item.distance_m) / longest}%` : "0%" }}
                  />
                </span>
                <span className="text-right font-semibold">{distance(item.distance_m)} km</span>
                <span className="text-muted-foreground sm:text-right">
                  <span className="sr-only">Moving time </span>
                  {duration(item.moving_s)}
                </span>
                <span className="text-right text-muted-foreground">
                  {sport ? withUnit("pace", pace(item.pace_s_per_km)) : sportName(item.sport)}
                </span>
                <span className="text-right text-muted-foreground max-lg:hidden">
                  {withUnit("heart_rate", heartRate(item.avg_heart_rate_bpm))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
