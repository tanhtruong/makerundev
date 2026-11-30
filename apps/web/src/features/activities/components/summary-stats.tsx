import type { ReactNode } from "react";

import { MetricTerm } from "@/components/metric-term";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import {
  decoupling,
  distance,
  duration,
  groundContact,
  heartRate,
  metres,
  pace,
  power,
  powerPerKg,
  stepLength,
  trimp,
  verticalOscillation,
  withUnit,
} from "@/lib/format";
import type { Term } from "@/lib/glossary";

type Stat = { label: string; term: Term; value: string; detail?: string | null };

function withPerKg(watts: number | null, wattsPerKg: number | null): Pick<Stat, "value" | "detail"> {
  return {
    value: withUnit("power", power(watts)),
    detail: wattsPerKg === null ? null : withUnit("power_per_kg", powerPerKg(wattsPerKg)),
  };
}

function stats(activity: ActivityDetail): Stat[] {
  const running = activity.is_running;
  const dynamics = activity.running_dynamics;
  const list: (Stat | false)[] = [
    { label: "Distance", term: "Distance", value: withUnit("distance", distance(activity.distance_m)) },
    { label: "Moving time", term: "Moving time", value: duration(activity.moving_s) },
    { label: "Pace", term: "Pace", value: withUnit("pace", pace(activity.pace_s_per_km)) },
    running && {
      label: "Grade-adjusted pace",
      term: "Grade-adjusted pace",
      value: withUnit("pace", pace(activity.grade_adjusted_pace_s_per_km)),
    },
    activity.avg_power_w !== null && {
      label: "Avg power",
      term: "Average power",
      ...withPerKg(activity.avg_power_w, activity.avg_power_w_per_kg),
    },
    running &&
      activity.body_mass_kg !== null && {
        label: "Estimated power",
        term: "Estimated power",
        ...withPerKg(activity.estimated_power_w, activity.estimated_power_w_per_kg),
      },
    {
      label: "Avg heart rate",
      term: "Average heart rate",
      value: withUnit("heart_rate", heartRate(activity.avg_heart_rate_bpm)),
    },
    running && {
      label: "Aerobic decoupling",
      term: "Aerobic decoupling",
      value: withUnit("decoupling", decoupling(activity.aerobic_decoupling_percent)),
    },
    { label: "Climb", term: "Climb", value: withUnit("metres", metres(activity.elevation_gain_m)) },
    { label: "Elapsed time", term: "Elapsed time", value: duration(activity.elapsed_s) },
    dynamics.ground_contact_time_ms !== null && {
      label: "Ground contact",
      term: "Ground contact time",
      value: withUnit("ground_contact", groundContact(dynamics.ground_contact_time_ms)),
    },
    dynamics.vertical_oscillation_mm !== null && {
      label: "Vertical oscillation",
      term: "Vertical oscillation",
      value: withUnit("vertical_oscillation", verticalOscillation(dynamics.vertical_oscillation_mm)),
    },
    dynamics.step_length_m !== null && {
      label: "Step length",
      term: "Step length",
      value: withUnit("step_length", stepLength(dynamics.step_length_m)),
    },
    activity.settings_set && { label: "TRIMP", term: "TRIMP", value: trimp(activity.trimp) },
  ];
  return list.filter((stat) => stat !== false);
}

export function SummaryStats({ activity }: { activity: ActivityDetail }) {
  return (
    <dl aria-label="Summary" className="grid grid-cols-2 border-t border-rule sm:grid-cols-3 lg:grid-cols-7">
      {stats(activity).map((stat) => (
        <Tile key={stat.label} label={<MetricTerm term={stat.term}>{stat.label}</MetricTerm>}>
          {stat.value}
          {stat.detail && (
            <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">{stat.detail}</span>
          )}
        </Tile>
      ))}
    </dl>
  );
}

function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="border-b border-border py-3.5 pr-4">
      <dt className="font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 font-semi-condensed text-2xl font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
