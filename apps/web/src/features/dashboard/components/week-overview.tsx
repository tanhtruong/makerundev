import { Link } from "@tanstack/react-router";

import { MetricTerm } from "@/components/metric-term";
import type { Dashboard } from "@/lib/api/model/dashboard.gen";
import type { Sport } from "@/lib/api/model/sport.gen";
import { activityCount, calendarDay, distance, duration, metres, withUnit } from "@/lib/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortDate = (date: string) => calendarDay(date).split(" ").slice(0, 2).join(" ");
const scale = (value: number, max: number) => (max ? `${(100 * value) / max}%` : "0%");

export function WeekOverview({ data, sport }: { data: Dashboard; sport?: Sport[] }) {
  const { days, totals, previous } = data;
  const max = Math.max(0, ...days.flatMap((day) => (day.distance_m === null ? [] : [day.distance_m, day.previous_m])));
  const start = days[0]?.date;
  const last = days.findIndex((day) => day.date === data.through);
  const comparison = last === 6 ? "Previous week" : last === 0 ? "Last Monday" : `Mon - ${WEEKDAYS[last]} last week`;
  const figures = [
    [
      "Distance",
      withUnit("distance", distance(totals.distance_m)),
      withUnit("distance", distance(previous.distance_m)),
    ],
    ["Moving time", duration(totals.moving_s), duration(previous.moving_s)],
    [sport ? "Runs" : "Activities", String(totals.activities), String(previous.activities)],
    [
      "Climb",
      withUnit("metres", metres(totals.elevation_gain_m)),
      withUnit("metres", metres(previous.elevation_gain_m)),
    ],
  ] as const;
  return (
    <>
      <dl className="my-4 grid grid-cols-2 gap-y-3 min-[380px]:grid-cols-[1.2fr_1.25fr_0.8fr_1fr] sm:my-5">
        {figures.map(([label, amount, prior]) => (
          <div key={label} className="pr-1">
            <dt className="text-sm text-muted-foreground">
              {label === "Runs" || label === "Activities" ? label : <MetricTerm term={label} />}
            </dt>
            <dd className="my-0.5 text-lg font-semibold tracking-tight sm:text-[clamp(1.35rem,2.1vw,1.9rem)]">
              {amount}
            </dd>
            {prior !== "-" && (
              <dd className="text-xs text-muted-foreground sm:text-sm">
                <span className="sr-only">{comparison} </span>vs {prior}
              </dd>
            )}
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <h3 className="flex items-center gap-2 font-medium">
          <span className="size-2.5 bg-primary" />
          Daily distance (km)
        </h3>
        <span className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block size-2.5 bg-muted-foreground/75" />
          {comparison}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-7">
        {days.map(({ date, activities, distance_m: value, previous_m: prior }, i) => {
          const label = `${WEEKDAYS[i]} ${calendarDay(date)}`;
          const text = value === null ? "Upcoming" : `${activityCount(activities)}, ${distance(value)} km`;
          const info = label + ", " + text + (i <= last ? `, previous week ${distance(prior)} km` : "");
          const content = (
            <>
              <span className="relative flex h-24 items-end justify-center gap-0.5 border-b border-rule sm:h-36 sm:gap-1">
                {value !== null && (
                  <>
                    <span
                      className="w-[24%] max-w-7 rounded-t-[2px] bg-primary"
                      style={{ height: scale(value, max) }}
                    />
                    <span
                      className="w-[20%] max-w-6 rounded-t-[2px] bg-muted-foreground/75"
                      style={{ height: scale(prior, max) }}
                    />
                  </>
                )}
              </span>
              <span
                className={`mt-2 block ${date === data.today ? "font-bold text-primary" : "text-muted-foreground"}`}
              >
                {WEEKDAYS[i]} <span className="hidden sm:inline">{Number(date.slice(-2))}</span>
              </span>
              {value !== null && (
                <>
                  <span className="mt-0.5 block font-medium text-primary">{distance(value)}</span>
                  <span className="block text-muted-foreground">{distance(prior)}</span>
                </>
              )}
            </>
          );
          const style = "min-w-0 pb-1 text-center text-[11px] min-[370px]:text-xs sm:text-sm";
          return activities ? (
            <Link
              key={date}
              to="/activities"
              search={{ from: date, to: date, sport, dashboard: start }}
              title={info}
              aria-label={info}
              className={`${style} text-primary hover:bg-muted hover:underline`}
            >
              {content}
            </Link>
          ) : (
            <div key={date} className={style}>
              <span className="sr-only">{info}</span>
              <span aria-hidden="true">{content}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {!totals.activities
            ? sport
              ? "No runs recorded this week."
              : "No activities recorded this week."
            : totals.elevation_gain_m === null
              ? "Climb is missing from some recordings."
              : null}
        </span>
        {totals.activities > 0 && (
          <Link
            className="font-medium text-primary hover:underline"
            to="/activities"
            search={{ sport, from: start, to: data.through, dashboard: start }}
          >
            View week in Activities
          </Link>
        )}
        {!totals.activities && (
          <Link to="/activities" search={{ upload: 1 }} className="font-medium text-primary hover:underline">
            Import files
          </Link>
        )}
      </div>
    </>
  );
}

export function WeeklyProgress({ data, scope }: { data: Dashboard; scope?: "all" }) {
  const max = Math.max(...data.weeks.map((week) => week.distance_m));
  return (
    <section aria-label="Weekly progress" className="min-w-0 lg:border-l lg:pl-8 xl:pl-12">
      <h2 className="section-title">Weekly progress</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">Distance by week (km)</p>
      <div className="grid">
        {data.weeks.map(({ start, distance_m: value }, i) => {
          const selected = i === data.weeks.length - 1;
          const style = "grid min-h-10 grid-cols-[4.25rem_1fr_4.25rem] items-center gap-2 text-sm";
          const content = (
            <>
              <span>{shortDate(start)}</span>
              <span className="block h-2.5 bg-muted">
                <span
                  className={`block h-full ${selected ? "bg-primary" : "bg-primary/75 group-hover:bg-primary"}`}
                  style={{ width: scale(value, max) }}
                />
              </span>
              <span className="text-right">{distance(value)}</span>
            </>
          );
          return selected || start < "0002-01-01" ? (
            <div
              className={`${style} font-semibold text-primary`}
              key={start}
              aria-current={selected ? "date" : undefined}
            >
              {content}
            </div>
          ) : (
            <Link
              to="/"
              search={{ week: start, scope }}
              className={`group ${style} hover:text-primary hover:underline`}
              key={start}
              aria-label={`Week of ${calendarDay(start)}, ${distance(value)} km`}
            >
              {content}
            </Link>
          );
        })}
      </div>
      {data.through === data.today && data.days.at(-1)?.date !== data.today && (
        <p className="mt-3 text-sm text-muted-foreground">Current week through {shortDate(data.today)}</p>
      )}
    </section>
  );
}
