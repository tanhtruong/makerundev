import { type ReactNode, useId } from "react";

import { MetricTerm } from "@/components/metric-term";
import { rangeColumns, type RangeColumn } from "@/features/activities/utils/range-figures";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import {
  cadence,
  cyclingCadence,
  type Metric,
  calories,
  exerciseLoad,
  duration,
  trainingEffect,
  decoupling,
  power,
  powerPerKg,
  trimp,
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

function measured(
  label: string,
  term: Term,
  value: number | null,
  metric: Metric,
  format: (value: number) => string,
): Stat | false {
  return value !== null && { label, term, measured: value, value: withUnit(metric, format(value)) };
}

function groups(activity: ActivityDetail): { name: string; stats: Stat[]; missing?: string }[] {
  const swim = activity.pool_swim;
  const running = activity.is_running;
  const dynamics = activity.running_dynamics;
  const device = activity.device_figures;
  const rpm = activity.avg_cadence_rpm !== null || activity.max_cadence_rpm !== null;
  const cadenceUnit = rpm ? "cycling_cadence" : "cadence";
  const cadenceFormat = rpm ? cyclingCadence : cadence;
  const columns = rangeColumns(activity.shows_speed);
  function figure(field: RangeColumn["field"], required = false): Stat | false {
    const column = columns.find((c) => c.field === field);
    if (!column) return false;
    const value = {
      ...activity,
      ...dynamics,
      respiration_rate_breaths_per_min: activity.avg_respiration_rate_breaths_per_min,
    }[field];
    if (!required && value === null) return false;
    const { label, term, format, metric } = column;
    const formatted = format(value);
    return { label, term, measured: value, value: metric === "duration" ? formatted : withUnit(metric, formatted) };
  }
  const all: Group[] = [
    {
      name: "Time and distance",
      stats: [
        figure("distance_m", true),
        swim ? measured("Swim time", "Swim time", swim.active_s, "duration", duration) : figure("moving_s", true),
        figure("elapsed_s", true),
        swim
          ? measured("Swim pace", "Swim pace", swim.pace_s_per_100m, "swim_pace", duration)
          : figure(activity.shows_speed ? "speed_mps" : "pace_s_per_km", true),
        swim !== null &&
          swim.stroke_count !== null && {
            label: "Strokes",
            term: "Stroke count",
            measured: swim.stroke_count,
            value: String(swim.stroke_count),
          },
        running && figure("grade_adjusted_pace_s_per_km", true),
        figure("elevation_gain_m"),
        figure("elevation_loss_m"),
      ],
    },
    {
      name: "Heart rate",
      missing: activity.avg_heart_rate_bpm === null ? "No heart rate was recorded." : undefined,
      stats: [
        figure("avg_heart_rate_bpm", true),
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
      name: "Breathing",
      stats: [figure("respiration_rate_breaths_per_min")],
    },
    {
      name: "Cadence",
      stats: [
        figure(rpm ? "avg_cadence_rpm" : "avg_cadence_spm"),
        measured(
          "Max cadence",
          "Maximum cadence",
          activity.max_cadence_spm ?? activity.max_cadence_rpm,
          cadenceUnit,
          cadenceFormat,
        ),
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
        measured("Max power", "Maximum power", activity.max_power_w, "power", power),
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
        figure("ground_contact_time_ms"),
        figure("vertical_oscillation_mm"),
        figure("step_length_m"),
        figure("vertical_ratio_percent"),
        figure("ground_contact_balance_percent"),
      ],
    },
    {
      name: "Conditions",
      stats: [figure("avg_temperature_c")],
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
    <div className="row-span-2 grid grid-rows-subgrid py-3.5 pr-4 sm:block sm:max-w-60 sm:min-w-44">
      <dt className="font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 font-semi-condensed text-2xl font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
