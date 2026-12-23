import type { TrainingTotals } from "@/lib/api/model/training-totals.gen";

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

export type WeeklyMetric = keyof typeof WEEKLY_METRICS;
export type RecentMetric = keyof typeof RECENT_METRICS;
export const WIDTHS = { 2: "Third", 3: "Half", 4: "Two thirds", 6: "Full" } as const;
export type Width = keyof typeof WIDTHS;
export const widths = Object.keys(WIDTHS).map(Number) as Width[];
export type Widget = { width: Width } & (
  { kind: "overview" | "recent" } | { kind: "progress" | "total"; metric: WeeklyMetric }
);

export type DashboardPreferences = {
  widgets: Widget[];
  totals: WeeklyMetric[];
  recent: RecentMetric[];
};

export const DASHBOARD_DEFAULTS: DashboardPreferences = {
  widgets: [
    { kind: "overview", width: 4 },
    { kind: "progress", metric: "distance_m", width: 2 },
    { kind: "recent", width: 6 },
  ],
  totals: ["distance_m", "moving_s", "activities", "elevation_gain_m"],
  recent: ["distance", "time", "rate", "heart"],
};

export function widgetName(widget: Widget) {
  if ("metric" in widget) return WEEKLY_METRICS[widget.metric] + " " + widget.kind;
  return widget.kind === "overview" ? "Weekly overview" : "Recent activities";
}

export function widgetId(widget: Widget) {
  return "metric" in widget ? widget.kind + "-" + widget.metric : widget.kind;
}

export const metricKeys = Object.keys(WEEKLY_METRICS) as WeeklyMetric[];
export const catalog: Widget[] = [
  { kind: "overview", width: 4 },
  { kind: "recent", width: 6 },
  ...metricKeys.map((metric) => ({ kind: "total", metric, width: 2 }) as const),
  ...metricKeys.map((metric) => ({ kind: "progress", metric, width: 3 }) as const),
];

function choices<K extends string>(labels: Record<K, string>, value: unknown, fallback: K[]) {
  return Array.isArray(value) ? (Object.keys(labels) as K[]).filter((key) => value.includes(key)) : fallback;
}

function readWidgets(saved: unknown[]) {
  const widgets = new Map<string, Widget>();
  for (const entry of saved) {
    if (!entry || typeof entry !== "object") continue;
    const { kind, metric, width } = entry as Record<string, unknown>;
    const item = catalog.find(
      (candidate) => candidate.kind === kind && (!("metric" in candidate) || candidate.metric === metric),
    );
    if (!item || widgets.has(widgetId(item))) continue;
    widgets.set(
      widgetId(item),
      typeof width === "number" && Object.hasOwn(WIDTHS, width) ? { ...item, width: width as Width } : item,
    );
  }
  return saved.length && !widgets.size ? DASHBOARD_DEFAULTS.widgets : [...widgets.values()];
}

function fromSections({ order, hidden, progress }: Record<string, unknown>): Widget[] {
  const prior: unknown[] = Array.isArray(order) ? order : [];
  const keys = new Set([...prior, "overview", "progress", "recent"]);
  const visible = [...keys].filter(
    (key) =>
      !(Array.isArray(hidden) && hidden.includes(key)) &&
      (key === "overview" || key === "progress" || key === "recent"),
  );
  const paired =
    visible.includes("progress") &&
    visible.includes("overview") &&
    Math.abs(visible.indexOf("progress") - visible.indexOf("overview")) === 1;
  const metric = metricKeys.find((key) => key === progress) ?? "distance_m";
  return visible.map((kind) => {
    if (kind === "progress") return { kind, metric, width: paired ? 2 : 6 };
    return kind === "overview" ? { kind, width: paired ? 4 : 6 } : { kind: "recent", width: 6 };
  });
}

export function readDashboardPreferences(saved: Record<string, unknown>): DashboardPreferences {
  const raw = saved.dashboard;
  const value: Record<string, unknown> =
    raw && typeof raw === "object"
      ? (raw as Record<string, unknown>)
      : { hidden: ["progress", "recent"].filter((key) => saved[key] === false) };
  return {
    widgets: Array.isArray(value.widgets) ? readWidgets(value.widgets) : fromSections(value),
    totals: choices(WEEKLY_METRICS, value.totals, DASHBOARD_DEFAULTS.totals),
    recent: choices(RECENT_METRICS, value.recent, DASHBOARD_DEFAULTS.recent),
  };
}
