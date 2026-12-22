import { type ReactNode, useId } from "react";

import { MetricTerm } from "@/components/metric-term";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import {
  calories,
  exerciseLoad,
  trainingEffect,
  decoupling,
  distance,
  duration,
  groundContact,
  heartRate,
  metres,
  pace,
  power,
  powerPerKg,
  speed,
  stepLength,
  trimp,
  verticalOscillation,
  withUnit,
} from "@/lib/format";
import type { Term } from "@/lib/glossary";

type Stat = { label: string; term: Term; measured: number | null; value: string; detail?: string | null };
type Group = { name: string; stats: (Stat | false)[]; missing?: string };

function withPerKg(watts: number | null, wattsPerKg: number | null): Pick<Stat, "measured" | "value" | "detail"> {
  return {
    measured: watts,
    value: withUnit("power", power(watts)),
    detail: wattsPerKg === null ? null : withUnit("power_per_kg", powerPerKg(wattsPerKg)),
  };
}

function groups(activity: ActivityDetail): { name: string; stats: Stat[]; missing?: string }[] {
  const running = activity.is_running;
  const dynamics = activity.running_dynamics;
  const device = activity.device_figures;
  const all: Group[] = [
    {
      name: "Time and distance",
      stats: [
        {
          label: "Distance",
          term: "Distance",
          measured: activity.distance_m,
          value: withUnit("distance", distance(activity.distance_m)),
        },
        { label: "Moving time", term: "Moving time", measured: activity.moving_s, value: duration(activity.moving_s) },
        {
          label: "Elapsed time",
          term: "Elapsed time",
          measured: activity.elapsed_s,
          value: duration(activity.elapsed_s),
        },
        activity.shows_speed
          ? {
              label: "Speed",
              term: "Speed",
              measured: activity.speed_mps,
              value: withUnit("speed", speed(activity.speed_mps)),
            }
          : {
              label: "Pace",
              term: "Pace",
              measured: activity.pace_s_per_km,
              value: withUnit("pace", pace(activity.pace_s_per_km)),
            },
        running && {
          label: "Grade-adjusted pace",
          term: "Grade-adjusted pace",
          measured: activity.grade_adjusted_pace_s_per_km,
          value: withUnit("pace", pace(activity.grade_adjusted_pace_s_per_km)),
        },
        {
          label: "Climb",
          term: "Climb",
          measured: activity.elevation_gain_m,
          value: withUnit("metres", metres(activity.elevation_gain_m)),
        },
      ],
    },
    {
      name: "Heart rate",
      missing: activity.avg_heart_rate_bpm === null ? "No heart rate was recorded." : undefined,
      stats: [
        {
          label: "Avg heart rate",
          term: "Average heart rate",
          measured: activity.avg_heart_rate_bpm,
          value: withUnit("heart_rate", heartRate(activity.avg_heart_rate_bpm)),
        },
        running && {
          label: "Aerobic decoupling",
          term: "Aerobic decoupling",
          measured: activity.aerobic_decoupling_percent,
          value: withUnit("decoupling", decoupling(activity.aerobic_decoupling_percent)),
        },
        activity.settings_set && {
          label: "TRIMP",
          term: "TRIMP",
          measured: activity.trimp,
          value: trimp(activity.trimp),
        },
      ],
    },
    {
      name: "Device figures",
      stats: [
        device !== null &&
          device.aerobic_training_effect !== null && {
            label: "Aerobic training effect",
            term: "Aerobic training effect",
            measured: device.aerobic_training_effect,
            value: trainingEffect(device.aerobic_training_effect),
          },
        device !== null &&
          device.anaerobic_training_effect !== null && {
            label: "Anaerobic training effect",
            term: "Anaerobic training effect",
            measured: device.anaerobic_training_effect,
            value: trainingEffect(device.anaerobic_training_effect),
          },
        device !== null &&
          device.exercise_load !== null && {
            label: "Exercise load",
            term: "Exercise load",
            measured: device.exercise_load,
            value: exerciseLoad(device.exercise_load),
          },
        device !== null &&
          device.calories_kcal !== null && {
            label: "Calories",
            term: "Calories",
            measured: device.calories_kcal,
            value: withUnit("calories", calories(device.calories_kcal)),
          },
      ],
    },
    {
      name: "Power",
      stats: [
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
      ],
    },
    {
      name: "Running dynamics",
      stats: [
        {
          label: "Ground contact",
          term: "Ground contact time",
          measured: dynamics.ground_contact_time_ms,
          value: withUnit("ground_contact", groundContact(dynamics.ground_contact_time_ms)),
        },
        {
          label: "Vertical oscillation",
          term: "Vertical oscillation",
          measured: dynamics.vertical_oscillation_mm,
          value: withUnit("vertical_oscillation", verticalOscillation(dynamics.vertical_oscillation_mm)),
        },
        {
          label: "Step length",
          term: "Step length",
          measured: dynamics.step_length_m,
          value: withUnit("step_length", stepLength(dynamics.step_length_m)),
        },
      ],
    },
  ];
  return all
    .map((group) => ({ ...group, stats: group.stats.filter((stat) => stat !== false) }))
    .filter((group) => group.missing !== undefined || group.stats.some((stat) => stat.measured !== null));
}

export function SummaryStats({ activity }: { activity: ActivityDetail }) {
  return (
    <section aria-label="Summary" className="flex flex-wrap gap-x-10 gap-y-6">
      {groups(activity).map((group) => (
        <StatGroup key={group.name} name={group.name} missing={group.missing}>
          {group.stats.map((stat) => (
            <Tile key={stat.label} label={<MetricTerm term={stat.term}>{stat.label}</MetricTerm>}>
              {stat.value}
              {stat.detail && (
                <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">{stat.detail}</span>
              )}
            </Tile>
          ))}
        </StatGroup>
      ))}
    </section>
  );
}

function StatGroup({ name, missing, children }: { name: string; missing?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 basis-full sm:basis-auto">
      <h2
        id={id}
        className="border-b border-rule pb-2 font-semi-condensed text-xs font-semibold tracking-[0.08em] uppercase"
      >
        {name}
      </h2>
      {missing === undefined ? (
        <dl className="grid grid-cols-2 sm:flex sm:flex-wrap">{children}</dl>
      ) : (
        <p className="max-w-[65ch] py-3.5 pr-4 text-muted-foreground">{missing}</p>
      )}
    </section>
  );
}

function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="row-span-2 grid grid-rows-subgrid py-3.5 pr-4 sm:block sm:w-48">
      <dt className="font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 font-semi-condensed text-2xl font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
