import { createContext, useContext, useSyncExternalStore } from "react";

import { DASHBOARD_DEFAULTS, type DashboardPreferences, readDashboardPreferences } from "@/lib/dashboard-preferences";

export const OPTIONS = {
  layout: { left: "List on left", right: "List on right", focus: "Focus", table: "Table" },
  theme: { system: "System", light: "Light", dark: "Dark" },
  accent: { iris: "Iris", lake: "Lake", pine: "Pine", clay: "Clay" },
  spacing: { normal: "Default", compact: "Compact", roomy: "Roomy" },
};

export const MOTION_SCALE = { off: 0, slow: 1.5, normal: 1, fast: 0.5 };
const choices = { ...OPTIONS, speed: MOTION_SCALE };

export const METRICS = {
  distance: "Distance",
  time: "Moving time",
  rate: "Pace or speed",
  heart: "Avg HR",
  climb: "Climb",
  trimp: "TRIMP",
};

export type SummaryKey = keyof typeof METRICS;
export type Preferences = { [K in keyof typeof choices]: keyof (typeof choices)[K] } & {
  metrics: SummaryKey[];
  dashboard: DashboardPreferences;
};

export const DEFAULTS: Preferences = {
  dashboard: DASHBOARD_DEFAULTS,
  layout: "left",
  theme: "system",
  accent: "iris",
  spacing: "normal",
  speed: "normal",
  metrics: ["distance", "time", "rate", "heart", "climb"],
};

const KEY = "makerundev.display.v1";

export function readPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (typeof saved !== "object" || !saved) return DEFAULTS;
    const value = saved as Record<string, unknown>;
    function choice<K extends keyof typeof choices>(key: K) {
      const field = value[key];
      return typeof field === "string" && Object.hasOwn(choices[key], field)
        ? (field as Preferences[K])
        : DEFAULTS[key];
    }
    const metrics = value.metrics;
    return {
      dashboard: readDashboardPreferences(value),
      layout: choice("layout"),
      theme: choice("theme"),
      accent: choice("accent"),
      spacing: choice("spacing"),
      speed: choice("speed"),
      metrics: Array.isArray(metrics) ? summaryKeys.filter((key) => metrics.includes(key)) : DEFAULTS.metrics,
    };
  } catch {
    return DEFAULTS;
  }
}

export const summaryKeys = Object.keys(METRICS) as SummaryKey[];

export function savePreferences(value: Preferences) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const DisplayContext = createContext<{
  preferences: Preferences;
  motionScale: number;
  change: (value: Partial<Preferences>) => void;
  saved: boolean;
  customizing: boolean;
  setCustomizing: (open: boolean) => void;
} | null>(null);

export function usePreferences() {
  const display = useContext(DisplayContext);
  if (!display) throw new Error("Missing display provider");
  return display;
}

export function useMedia(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const match = window.matchMedia(query);
      match.addEventListener("change", notify);
      return () => {
        match.removeEventListener("change", notify);
      };
    },
    () => window.matchMedia(query).matches,
  );
}
