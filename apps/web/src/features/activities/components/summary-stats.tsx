import { type ReactNode, useId } from "react";

import { MetricTerm } from "@/components/metric-term";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import {
  cadence,
  cyclingCadence,
  temperature,
  verticalRatio,
  groundContactBalance,
  respirationRate,
  type Metric,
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
  const running = activity.is_running;
  const dynamics = activity.running_dynamics;
  const device = activity.device_figures;
  const rpm = activity.avg_cadence_rpm !== null || activity.max_cadence_rpm !== null;
  const cadenceUnit = rpm ? "cycling_cadence" : "cadence";
  const cadenceFormat = rpm ? cyclingCadence : cadence;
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
        measured("Climb", "Climb", activity.elevation_gain_m, "metres", metres),
        measured("Descent", "Descent", activity.elevation_loss_m, "metres", metres),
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
      name: "Breathing",
      stats: [
        measured(
          "Avg respiration rate",
          "Average respiration rate",
          activity.avg_respiration_rate_breaths_per_min,
          "respiration_rate",
          respirationRate,
        ),
      ],
    },
    {
      name: "Cadence",
      stats: [
        measured(
          "Avg cadence",
          "Average cadence",
          activity.avg_cadence_spm ?? activity.avg_cadence_rpm,
          cadenceUnit,
          cadenceFormat,
        ),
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
        measured(
          "Ground contact",
          "Ground contact time",
          dynamics.ground_contact_time_ms,
          "ground_contact",
          groundContact,
        ),
        measured(
          "Vertical oscillation",
          "Vertical oscillation",
          dynamics.vertical_oscillation_mm,
          "vertical_oscillation",
          verticalOscillation,
        ),
        measured("Step length", "Step length", dynamics.step_length_m, "step_length", stepLength),
        measured(
          "Vertical ratio",
          "Average vertical ratio",
          dynamics.vertical_ratio_percent,
          "vertical_ratio",
          verticalRatio,
        ),
        measured(
          "Ground contact balance, left",
          "Average ground contact balance",
          dynamics.ground_contact_balance_percent,
          "ground_contact_balance",
          groundContactBalance,
        ),
      ],
    },
    {
      name: "Conditions",
      stats: [
        measured("Avg temperature", "Average temperature", activity.avg_temperature_c, "temperature", temperature),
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
    <div className="row-span-2 grid grid-rows-subgrid py-3.5 pr-4 sm:block sm:max-w-60 sm:min-w-44">
      <dt className="font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 font-semi-condensed text-2xl font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
