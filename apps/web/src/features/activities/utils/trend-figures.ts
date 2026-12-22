import { ActivityTrendFigure } from "@/lib/api/model/activity-trend-figure.gen";
import type { Term } from "@/lib/glossary";
import * as fmt from "@/lib/format";

type Figure = { term: Term; label: string; metric: fmt.Metric; format: (value: number) => string };
export const FIGURES: Record<ActivityTrendFigure, Figure> = {
  distance_m: { term: "Distance", label: "Distance", metric: "distance", format: fmt.distance },
  elapsed_s: { term: "Elapsed time", label: "Elapsed time", metric: "duration", format: fmt.duration },
  moving_s: { term: "Moving time", label: "Moving time", metric: "duration", format: fmt.duration },
  pace_s_per_km: { term: "Pace", label: "Pace", metric: "pace", format: fmt.pace },
  speed_mps: { term: "Speed", label: "Speed", metric: "speed", format: fmt.speed },
  elevation_gain_m: { term: "Climb", label: "Climb", metric: "metres", format: fmt.metres },
  elevation_loss_m: { term: "Descent", label: "Descent", metric: "metres", format: fmt.metres },
  avg_heart_rate_bpm: {
    term: "Average heart rate",
    label: "Average heart rate",
    metric: "heart_rate",
    format: fmt.heartRate,
  },
  max_heart_rate_bpm: { term: "Heart rate", label: "Maximum heart rate", metric: "heart_rate", format: fmt.heartRate },
  trimp: { term: "TRIMP", label: "TRIMP", metric: "trimp", format: fmt.trimp },
  avg_power_w: { term: "Average power", label: "Average power", metric: "power", format: fmt.power },
  max_power_w: { term: "Maximum power", label: "Maximum power", metric: "power", format: fmt.power },
  avg_cadence_spm: { term: "Average cadence", label: "Average step cadence", metric: "cadence", format: fmt.cadence },
  max_cadence_spm: { term: "Maximum cadence", label: "Maximum step cadence", metric: "cadence", format: fmt.cadence },
  avg_cadence_rpm: {
    term: "Average cadence",
    label: "Average pedal cadence",
    metric: "cycling_cadence",
    format: fmt.cyclingCadence,
  },
  max_cadence_rpm: {
    term: "Maximum cadence",
    label: "Maximum pedal cadence",
    metric: "cycling_cadence",
    format: fmt.cyclingCadence,
  },
  avg_ground_contact_time_ms: {
    term: "Ground contact time",
    label: "Ground contact time",
    metric: "ground_contact",
    format: fmt.groundContact,
  },
  avg_vertical_oscillation_mm: {
    term: "Vertical oscillation",
    label: "Vertical oscillation",
    metric: "vertical_oscillation",
    format: fmt.verticalOscillation,
  },
  avg_step_length_m: { term: "Step length", label: "Step length", metric: "step_length", format: fmt.stepLength },
  avg_vertical_ratio_percent: {
    term: "Average vertical ratio",
    label: "Average vertical ratio",
    metric: "vertical_ratio",
    format: fmt.verticalRatio,
  },
  avg_ground_contact_balance_percent: {
    term: "Average ground contact balance",
    label: "Ground contact balance, left",
    metric: "ground_contact_balance",
    format: fmt.groundContactBalance,
  },
  avg_respiration_rate_breaths_per_min: {
    term: "Average respiration rate",
    label: "Average respiration rate",
    metric: "respiration_rate",
    format: fmt.respirationRate,
  },
  avg_temperature_c: {
    term: "Average temperature",
    label: "Average temperature",
    metric: "temperature",
    format: fmt.temperature,
  },
  device_aerobic_training_effect: {
    term: "Aerobic training effect",
    label: "Device aerobic training effect",
    metric: "training_effect",
    format: fmt.trainingEffect,
  },
  device_anaerobic_training_effect: {
    term: "Anaerobic training effect",
    label: "Device anaerobic training effect",
    metric: "training_effect",
    format: fmt.trainingEffect,
  },
  device_exercise_load: {
    term: "Exercise load",
    label: "Device exercise load",
    metric: "exercise_load",
    format: fmt.exerciseLoad,
  },
  device_calories_kcal: { term: "Calories", label: "Device calories", metric: "calories", format: fmt.calories },
  best_400m_s: { term: "Best effort", label: "Best 400 m", metric: "duration", format: fmt.duration },
  best_1000m_s: { term: "Best effort", label: "Best 1 km", metric: "duration", format: fmt.duration },
  best_mile_s: { term: "Best effort", label: "Best mile", metric: "duration", format: fmt.duration },
  best_3000m_s: { term: "Best effort", label: "Best 3 km", metric: "duration", format: fmt.duration },
  best_5000m_s: { term: "Best effort", label: "Best 5 km", metric: "duration", format: fmt.duration },
  best_10000m_s: { term: "Best effort", label: "Best 10 km", metric: "duration", format: fmt.duration },
  best_half_marathon_s: { term: "Best effort", label: "Best half marathon", metric: "duration", format: fmt.duration },
  best_marathon_s: { term: "Best effort", label: "Best marathon", metric: "duration", format: fmt.duration },
};

export const choices = Object.values(ActivityTrendFigure);

export function parseFigure(value: unknown) {
  return choices.find((option) => option === value);
}
