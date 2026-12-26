import { Link } from "@tanstack/react-router";

import { isDemo } from "@/lib/demo";
import { MetricTerm } from "@/components/metric-term";
import type { Dashboard } from "@/lib/api/model/dashboard.gen";
import type { Sport } from "@/lib/api/model/sport.gen";
import type { TrainingTotals } from "@/lib/api/model/training-totals.gen";
import { WEEKLY_METRICS, type WeeklyMetric } from "@/lib/dashboard-preferences";
import { activityCount, calendarDay, distance, duration, metres, withUnit } from "@/lib/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortDate = (date: string) => calendarDay(date).split(" ").slice(0, 2).join(" ");
const scale = (value: number, max: number) => (max ? `${(100 * value) / max}%` : "0%");

const UNITS = { distance_m: "km", elevation_gain_m: "m", moving_s: "", elapsed_s: "", activities: "", active_days: "" };

function show(totals: TrainingTotals, metric: WeeklyMetric) {
  switch (metric) {
    case "distance_m":
      return distance(totals.distance_m);
    case "moving_s":
    case "elapsed_s":
      return duration(totals[metric]);
    case "elevation_gain_m":
      return metres(totals.elevation_gain_m);
    case "activities":
    case "active_days":
      return String(totals[metric]);
  }
}

function amount(totals: TrainingTotals, metric: WeeklyMetric) {
  const value = show(totals, metric);
  if (metric === "distance_m") return withUnit("distance", value);
  if (metric === "elevation_gain_m") return withUnit("metres", value);
  return value;
}

function previousPeriod(last: number) {
  return last === 6 ? "Previous week" : last === 0 ? "Last Monday" : `Mon - ${WEEKDAYS[last]} last week`;
}

export function WeekOverview({ data, sport, metrics }: { data: Dashboard; sport?: Sport[]; metrics: WeeklyMetric[] }) {
  const { days, totals, previous } = data;
  const max = Math.max(0, ...days.flatMap((day) => (day.distance_m === null ? [] : [day.distance_m, day.previous_m])));
  const start = days[0]?.date;
  const last = days.findIndex((day) => day.date === data.through);
  const comparison = previousPeriod(last);
  const columns =
    metrics.length > 4
      ? "grid-cols-2 @min-[23rem]:grid-cols-3 @min-[49rem]:grid-cols-6"
      : metrics.length === 4
        ? "grid-cols-2 @min-[29rem]:grid-cols-4"
        : metrics.length === 3
          ? "grid-cols-2 @min-[22rem]:grid-cols-3"
          : "grid-cols-2 @min-[36rem]:grid-cols-4";
  return (
    <>
      {metrics.length > 0 && (
        <dl className={`my-4 grid gap-y-3 sm:my-5 ${columns}`}>
          {metrics.map((metric) => {
            const label = metric === "activities" && sport ? "Runs" : WEEKLY_METRICS[metric];
            const prior = amount(previous, metric);
            return (
              <div key={metric} className="pr-1">
                <dt className="text-sm text-muted-foreground">
                  {label === "Runs" || label === "Activities" || label === "Active days" ? (
                    label
                  ) : (
                    <MetricTerm term={label} />
                  )}
                </dt>
                <dd className="my-0.5 text-lg font-semibold tracking-tight @min-[28rem]:text-2xl @min-[48rem]:text-[1.875rem]">
                  {amount(totals, metric)}
                </dd>
                {prior !== "-" && (
                  <dd className="text-xs text-muted-foreground sm:text-sm">
                    <span className="sr-only">{comparison} </span>vs {prior}
                  </dd>
                )}
              </div>
            );
          })}
        </dl>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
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
                      className="chart-column w-[24%] max-w-7 rounded-t-[2px] bg-primary"
                      style={{ height: scale(value, max) }}
                    />
                    <span
                      className="chart-column w-[20%] max-w-6 rounded-t-[2px] bg-muted-foreground/75"
                      style={{ height: scale(prior, max) }}
                    />
                  </>
                )}
              </span>
              <span
                className={`mt-2 block ${date === data.today ? "font-bold text-primary" : "text-muted-foreground"}`}
              >
                {WEEKDAYS[i]} <span className="hidden @min-[30rem]:inline">{Number(date.slice(-2))}</span>
              </span>
              {value !== null && (
                <>
                  <span className="mt-0.5 block font-medium text-primary">{distance(value)}</span>
                  <span className="block text-muted-foreground">{distance(prior)}</span>
                </>
              )}
            </>
          );
          const style = "min-w-0 pb-1 text-center text-[11px] @min-[21rem]:text-xs @min-[27rem]:text-sm";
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
            : metrics.includes("elevation_gain_m") && totals.elevation_gain_m === null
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
        {!totals.activities && !isDemo && (
          <Link to="/activities" search={{ upload: 1 }} className="font-medium text-primary hover:underline">
            Import files
          </Link>
        )}
      </div>
    </>
  );
}

export function WeeklyTotal({ data, scope, metric }: { data: Dashboard; scope?: "all"; metric: WeeklyMetric }) {
  const label = metric === "activities" && !scope ? "Runs" : WEEKLY_METRICS[metric];
  const last = data.days.findIndex((day) => day.date === data.through);
  const comparison = previousPeriod(last);
  const max = Math.max(data.totals[metric] ?? 0, data.previous[metric] ?? 0);
  return (
    <section aria-label={label + " weekly total"}>
      <h2 className="section-title">
        {label === "Runs" || label === "Activities" || label === "Active days" ? label : <MetricTerm term={label} />}
      </h2>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[1.875rem] font-semibold tracking-tight">{amount(data.totals, metric)}</span>
        <span className="text-sm text-muted-foreground">Through {shortDate(data.through)}</span>
      </div>
      <div className="mt-2 h-2.5 bg-muted">
        <div className="chart-bar h-full bg-primary" style={{ width: scale(data.totals[metric] ?? 0, max) }} />
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground">
        <span>{comparison}</span>
        <span className="font-medium">{amount(data.previous, metric)}</span>
      </div>
      <div className="mt-2 h-2.5 bg-muted">
        <div
          className="chart-bar h-full bg-muted-foreground/75"
          style={{ width: scale(data.previous[metric] ?? 0, max) }}
        />
      </div>
    </section>
  );
}

export function WeeklyProgress({
  data,
  scope,
  metric,
  multiple,
}: {
  data: Dashboard;
  scope?: "all";
  metric: WeeklyMetric;
  multiple: boolean;
}) {
  const max = Math.max(0, ...data.weeks.map((week) => week[metric] ?? 0));
  const label = metric === "activities" && !scope ? "Runs" : WEEKLY_METRICS[metric];
  return (
    <section aria-label={WEEKLY_METRICS[metric] + " progress"} className="min-w-0">
      <h2 className="section-title">{multiple ? label + " by week" : "Weekly progress"}</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        {multiple ? "Eight weeks" : label + " by week"}
        {UNITS[metric] ? ` (${UNITS[metric]})` : ""}
      </p>
      <div className="grid">
        {data.weeks.map((week, i) => {
          const { start } = week;
          const value = week[metric];
          const selected = i === data.weeks.length - 1;
          const style = "grid min-h-10 grid-cols-[4.25rem_1fr_5.25rem] items-center gap-2 text-sm";
          const content = (
            <>
              <span>{shortDate(start)}</span>
              <span className="block h-2.5 bg-muted">
                <span
                  className={`chart-bar block h-full ${selected ? "bg-primary" : "bg-primary/75 group-hover:bg-primary"}`}
                  style={{ width: scale(value ?? 0, max) }}
                />
              </span>
              <span className="text-right">{show(week, metric)}</span>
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
              aria-label={`Week of ${calendarDay(start)}, ${label} ${value === null ? "unavailable" : amount(week, metric)}`}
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
