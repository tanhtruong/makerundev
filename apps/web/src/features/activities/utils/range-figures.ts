import type { RangeFigures } from "@/lib/api/model/range-figures.gen";
import {
  cadence,
  cyclingCadence,
  distance,
  duration,
  groundContact,
  groundContactBalance,
  heartRate,
  metres,
  pace,
  power,
  respirationRate,
  speed,
  stepLength,
  temperature,
  verticalOscillation,
  verticalRatio,
  type Metric,
} from "@/lib/format";
import type { Term } from "@/lib/glossary";

export type RangeColumn = {
  field: keyof RangeFigures;
  term: Term;
  label: string;
  metric: Metric;
  format: (value: number | null) => string;
};

export function rangeColumns(showsSpeed: boolean): RangeColumn[] {
  const velocity: RangeColumn = showsSpeed
    ? { field: "speed_mps", label: "Speed", term: "Speed", metric: "speed", format: speed }
    : { field: "pace_s_per_km", label: "Pace", term: "Pace", metric: "pace", format: pace };
  return [
    { field: "distance_m", label: "Distance", term: "Distance", metric: "distance", format: distance },
    { field: "moving_s", label: "Moving time", term: "Moving time", metric: "duration", format: duration },
    { field: "elapsed_s", label: "Elapsed time", term: "Elapsed time", metric: "duration", format: duration },
    velocity,
    {
      field: "grade_adjusted_pace_s_per_km",
      label: "Grade-adjusted pace",
      term: "Grade-adjusted pace",
      metric: "pace",
      format: pace,
    },
    {
      field: "avg_heart_rate_bpm",
      label: "Avg heart rate",
      term: "Average heart rate",
      metric: "heart_rate",
      format: heartRate,
    },
    { field: "avg_cadence_spm", label: "Avg cadence", term: "Average cadence", metric: "cadence", format: cadence },
    {
      field: "avg_cadence_rpm",
      label: "Avg cadence",
      term: "Average cadence",
      metric: "cycling_cadence",
      format: cyclingCadence,
    },
    { field: "avg_power_w", label: "Avg power", term: "Average power", metric: "power", format: power },
    { field: "elevation_gain_m", label: "Climb", term: "Climb", metric: "metres", format: metres },
    { field: "elevation_loss_m", label: "Descent", term: "Descent", metric: "metres", format: metres },
    {
      field: "ground_contact_time_ms",
      label: "Ground contact",
      term: "Ground contact time",
      metric: "ground_contact",
      format: groundContact,
    },
    {
      field: "vertical_oscillation_mm",
      label: "Vertical oscillation",
      term: "Vertical oscillation",
      metric: "vertical_oscillation",
      format: verticalOscillation,
    },
    { field: "step_length_m", label: "Step length", term: "Step length", metric: "step_length", format: stepLength },
    {
      field: "vertical_ratio_percent",
      label: "Vertical ratio",
      term: "Average vertical ratio",
      metric: "vertical_ratio",
      format: verticalRatio,
    },
    {
      field: "ground_contact_balance_percent",
      label: "Ground contact balance, left",
      term: "Average ground contact balance",
      metric: "ground_contact_balance",
      format: groundContactBalance,
    },
    {
      field: "respiration_rate_breaths_per_min",
      label: "Avg respiration rate",
      term: "Average respiration rate",
      metric: "respiration_rate",
      format: respirationRate,
    },
    {
      field: "avg_temperature_c",
      label: "Avg temperature",
      term: "Average temperature",
      metric: "temperature",
      format: temperature,
    },
  ];
}
