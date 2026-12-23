import { keepPreviousData } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { activityStart } from "@/lib/activity-start";
import { LoadError } from "@/components/load-error";
import { MetricTerm } from "@/components/metric-term";
import { Button } from "@/components/ui/button";
import { PreviewChart } from "@/features/activities/components/preview-chart";
import { PreviewRows } from "@/features/activities/components/preview-rows";
import { type SummaryKey, usePreferences } from "@/hooks/use-preferences";
import { useGetActivity } from "@/lib/api/endpoints/activities/activities.gen";
import type { ActivitySummary } from "@/lib/api/model/activity-summary.gen";
import type { ChartAxis } from "@/lib/api/model/chart-axis.gen";
import { distance, duration, heartRate, metres, pace, speed, trimp, withUnit } from "@/lib/format";
import type { Term } from "@/lib/glossary";

export function ActivityPreview({
  activity,
  timeZone,
  standalone,
}: {
  activity: ActivitySummary;
  timeZone: string | null;
  standalone: boolean;
}) {
  const Title = standalone ? "h1" : "h2";
  const {
    preferences: { metrics },
  } = usePreferences();
  const [axis, setAxis] = useState<ChartAxis>();
  const { data, isError, refetch } = useGetActivity(activity.id, axis ? { axis } : undefined, {
    query: { gcTime: 60000, placeholderData: keepPreviousData },
  });
  const swim = data?.pool_swim;
  const figures: Record<SummaryKey, [Term, string, string]> = {
    distance: ["Distance", "Distance", withUnit("distance", distance(activity.distance_m))],
    time: swim
      ? ["Swim time", "Swim time", duration(swim.active_s)]
      : ["Moving time", "Moving time", duration(activity.moving_s)],
    rate: swim
      ? ["Swim pace", "Swim pace", withUnit("swim_pace", duration(swim.pace_s_per_100m))]
      : activity.shows_speed
        ? ["Speed", "Avg speed", withUnit("speed", speed(activity.speed_mps))]
        : ["Pace", "Avg pace", withUnit("pace", pace(activity.pace_s_per_km))],
    heart: ["Average heart rate", "Avg heart rate", withUnit("heart_rate", heartRate(activity.avg_heart_rate_bpm))],
    climb: ["Climb", "Climb", withUnit("metres", metres(activity.elevation_gain_m))],
    trimp: ["TRIMP", "TRIMP", trimp(activity.trimp)],
  };
  return (
    <section id="activity-preview" tabIndex={-1} aria-label="Activity preview" className="min-w-0 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-48">
          <Title
            className="text-[clamp(1.5rem,2.4vw,2rem)] leading-tight font-semibold tracking-tight text-balance wrap-anywhere"
            aria-live="polite"
          >
            {activity.name ?? activityStart(activity, timeZone)}
          </Title>
          <p className="mt-2 text-sm wrap-anywhere text-muted-foreground">
            {activity.name ? activityStart(activity, timeZone) : activity.filename}
          </p>
        </div>
        <Button asChild className={standalone ? "absolute top-0 right-0" : undefined}>
          <Link
            preload={false}
            to="/activities/$activityId"
            params={{ activityId: activity.id }}
            search={(previous) => ({ ...previous, activity: activity.id, axis })}
          >
            <svg
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M14 4h6v6m0-6-7 7M4 14v6h6m-6 0 7-7" />
            </svg>
            <span className={standalone ? "" : "max-sm:sr-only"}>Full activity</span>
          </Link>
        </Button>
      </div>
      {metrics.length > 0 && (
        <dl className="mt-[var(--section)] grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.25rem),1fr))] gap-y-4 border-b pb-6">
          {metrics.map((key) => {
            const [term, label, value] = figures[key];
            const [amount, ...suffix] = value.split(" ");
            const unit = suffix.join(" ");
            return (
              <div key={key} className="pr-1">
                <dt className="text-sm text-muted-foreground">
                  <MetricTerm term={term}>{label}</MetricTerm>
                </dt>
                <dd className="mt-1 text-[clamp(1.2rem,2vw,1.65rem)] font-semibold tracking-tight">
                  {amount}
                  {unit && (
                    <>
                      {" "}
                      <span className="text-sm font-normal tracking-normal text-muted-foreground">{unit}</span>
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {isError ? (
        <LoadError onRetry={() => void refetch()}>This activity could not be loaded.</LoadError>
      ) : data ? (
        <>
          <PreviewChart activity={data} setAxis={setAxis} />
          <PreviewRows activity={data} />
        </>
      ) : (
        <div
          role="status"
          className="my-8 h-72 rounded-md bg-muted motion-safe:transition-opacity motion-safe:delay-100 motion-safe:duration-[calc(200ms*var(--motion-scale))] motion-safe:starting:opacity-0"
        >
          <span className="sr-only">Loading activity</span>
        </div>
      )}
    </section>
  );
}
