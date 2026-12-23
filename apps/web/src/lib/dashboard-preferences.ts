import type { TrainingTotals } from "@/lib/api/model/training-totals.gen";

export const SECTIONS = { overview: "Weekly overview", progress: "Weekly progress", recent: "Recent activities" };

export const WEEKLY_METRICS = {
  distance_m: "Distance",
  moving_s: "Moving time",
  activities: "Activities",
  elevation_gain_m: "Climb",
  elapsed_s: "Elapsed time",
  active_days: "Active days",
} as const satisfies Record<keyof TrainingTotals, string>;

export const RECENT_METRICS = {
  distance: "Distance",
  time: "Moving time",
  rate: "Pace or speed",
  heart: "Avg HR",
  climb: "Climb",
  elapsed: "Elapsed time",
  trimp: "TRIMP",
};

export type Section = keyof typeof SECTIONS;
export type WeeklyMetric = keyof typeof WEEKLY_METRICS;
export type RecentMetric = keyof typeof RECENT_METRICS;
export type DashboardPreferences = {
  order: Section[];
  hidden: Section[];
  totals: WeeklyMetric[];
  progress: WeeklyMetric;
  recent: RecentMetric[];
};

export const DASHBOARD_DEFAULTS: DashboardPreferences = {
  order: ["overview", "progress", "recent"],
  hidden: [],
  totals: ["distance_m", "moving_s", "activities", "elevation_gain_m"],
  progress: "distance_m",
  recent: ["distance", "time", "rate", "heart"],
};

function choices<K extends string>(labels: Record<K, string>, value: unknown, fallback: K[]) {
  return Array.isArray(value) ? (Object.keys(labels) as K[]).filter((key) => value.includes(key)) : fallback;
}

export function readDashboardPreferences(saved: Record<string, unknown>): DashboardPreferences {
  const raw = saved.dashboard;
  if (!raw || typeof raw !== "object") {
    return {
      ...DASHBOARD_DEFAULTS,
      hidden: DASHBOARD_DEFAULTS.order.filter((key) => key !== "overview" && saved[key] === false),
    };
  }
  const { order, hidden, totals, progress, recent } = raw as Record<string, unknown>;
  const known = Array.isArray(order)
    ? order.filter((key): key is Section => typeof key === "string" && Object.hasOwn(SECTIONS, key))
    : [];
  return {
    order: [...new Set([...known, ...DASHBOARD_DEFAULTS.order])],
    hidden: choices(SECTIONS, hidden, []),
    totals: choices(WEEKLY_METRICS, totals, DASHBOARD_DEFAULTS.totals),
    progress:
      typeof progress === "string" && Object.hasOwn(WEEKLY_METRICS, progress)
        ? (progress as WeeklyMetric)
        : DASHBOARD_DEFAULTS.progress,
    recent: choices(RECENT_METRICS, recent, DASHBOARD_DEFAULTS.recent),
  };
}
