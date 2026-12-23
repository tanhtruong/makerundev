import { createContext, useContext, useSyncExternalStore } from "react";

export const OPTIONS = {
  layout: { left: "List on left", right: "List on right", focus: "Focus", table: "Table" },
  theme: { system: "System", light: "Light", dark: "Dark" },
  accent: { iris: "Iris", lake: "Lake", pine: "Pine", clay: "Clay" },
  spacing: { normal: "Default", compact: "Compact", roomy: "Roomy" },
};

export const METRICS = {
  distance: "Distance",
  time: "Moving time",
  rate: "Pace or speed",
  heart: "Avg HR",
  climb: "Climb",
  trimp: "TRIMP",
};

export const SECTIONS = { progress: "Weekly progress", recent: "Recent activities" };

export type SummaryKey = keyof typeof METRICS;
export type Preferences = { [K in keyof typeof OPTIONS]: keyof (typeof OPTIONS)[K] } & {
  metrics: SummaryKey[];
  progress: boolean;
  recent: boolean;
};

export const DEFAULTS: Preferences = {
  progress: true,
  recent: true,
  layout: "left",
  theme: "system",
  accent: "iris",
  spacing: "normal",
  metrics: ["distance", "time", "rate", "heart", "climb"],
};

const KEY = "makerundev.display.v1";

export function readPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (typeof saved !== "object" || !saved) return DEFAULTS;
    const value = saved as Record<string, unknown>;
    function choice<K extends keyof typeof OPTIONS>(key: K) {
      const field = value[key];
      return typeof field === "string" && Object.hasOwn(OPTIONS[key], field)
        ? (field as Preferences[K])
        : DEFAULTS[key];
    }
    const metrics = value.metrics;
    return {
      progress: value.progress !== false,
      recent: value.recent !== false,
      layout: choice("layout"),
      theme: choice("theme"),
      accent: choice("accent"),
      spacing: choice("spacing"),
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
  change: (value: Partial<Preferences>) => void;
  saved: boolean;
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
