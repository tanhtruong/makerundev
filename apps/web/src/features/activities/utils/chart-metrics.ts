import type { SeriesBounds } from "@/lib/api/model/series-bounds.gen";
import {
  cadence,
  cyclingCadence,
  groundContact,
  groundContactBalance,
  heartRate,
  legSpringStiffness,
  humidity,
  type Metric as Figure,
  metres,
  pace,
  power,
  respirationRate,
  speed,
  stepLength,
  temperature,
  UNITS,
  verticalOscillation,
  verticalRatio,
  withUnit,
} from "@/lib/format";
import type { Term } from "@/lib/glossary";
import { clockTicks, speedTicks, type Tick, valueTicks } from "@/lib/ticks";

export type Metric = keyof SeriesBounds;

function measured(
  metric: Metric,
  title: Term,
  figure: Figure,
  format: (value: number) => string,
  minSpan = 2,
  ticks = valueTicks,
) {
  return {
    metric,
    title,
    unit: UNITS[figure],
    format: (value: number) => withUnit(figure, format(value)),
    ticks,
    minSpan,
  };
}

function oscillationTicks(low: number, high: number, most: number) {
  return valueTicks(low / 10, high / 10, most).map((tick) => ({ ...tick, value: tick.value * 10 }));
}

export const CHARTS: {
  metric: Metric;
  title: Term;
  unit: string | null;
  format: (value: number) => string;
  ticks: (low: number, high: number, most: number) => Tick[];
  minSpan?: number;
  reversed?: boolean;
  smoothing?: Term;
}[] = [
  {
    metric: "pace_s_per_km",
    title: "Pace",
    unit: UNITS.pace,
    format: (value) => withUnit("pace", pace(value)),
    ticks: clockTicks,
    minSpan: 60,
    reversed: true,
    smoothing: "Pace chart",
  },
  {
    metric: "speed_mps",
    title: "Speed",
    unit: UNITS.speed,
    format: (value) => withUnit("speed", speed(value)),
    ticks: speedTicks,
    minSpan: 5 / 3.6,
    smoothing: "Speed chart",
  },
  measured("heart_rate_bpm", "Heart rate", "heart_rate", heartRate),
  measured("altitude_m", "Elevation", "metres", metres),
  measured("cadence_spm", "Cadence", "cadence", cadence),
  measured("cadence_rpm", "Cadence", "cycling_cadence", cyclingCadence),
  measured("power_w", "Power", "power", power),
  measured("ground_contact_time_ms", "Ground contact time", "ground_contact", groundContact),
  measured(
    "vertical_oscillation_mm",
    "Vertical oscillation",
    "vertical_oscillation",
    verticalOscillation,
    2,
    oscillationTicks,
  ),
  measured("step_length_m", "Step length", "step_length", stepLength, 0.1),
  measured("vertical_ratio_percent", "Vertical ratio", "vertical_ratio", verticalRatio, 0.5),
  measured(
    "ground_contact_balance_percent",
    "Ground contact balance",
    "ground_contact_balance",
    groundContactBalance,
    0.5,
  ),
  measured("respiration_rate_breaths_per_min", "Respiration rate", "respiration_rate", respirationRate),
  measured("temperature_c", "Temperature", "temperature", temperature),
  measured("stryd_power_w", "Power", "power", power),
  measured("stryd_form_power_w", "Form power", "power", power),
  measured("stryd_air_power_w", "Air power", "power", power),
  measured(
    "stryd_leg_spring_stiffness_kn_per_m",
    "Leg spring stiffness",
    "leg_spring_stiffness",
    legSpringStiffness,
    0.5,
  ),
  measured("stryd_cadence_spm", "Cadence", "cadence", cadence),
  measured("stryd_ground_contact_time_ms", "Ground contact time", "ground_contact", groundContact),
  measured(
    "stryd_vertical_oscillation_mm",
    "Vertical oscillation",
    "vertical_oscillation",
    verticalOscillation,
    2,
    oscillationTicks,
  ),
  measured("stryd_temperature_c", "Temperature", "temperature", temperature),
  measured("stryd_humidity_percent", "Humidity", "humidity", humidity),
];
