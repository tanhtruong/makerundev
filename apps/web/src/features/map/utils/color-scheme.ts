import type { RouteColors } from "@/features/map/utils/map-style";
import { useMedia, usePreferences } from "@/hooks/use-preferences";

export function prefersDark(): boolean {
  return document.documentElement.dataset.scheme === "dark";
}

export function usePrefersDark(): boolean {
  const {
    preferences: { theme },
  } = usePreferences();
  const night = useMedia("(prefers-color-scheme: dark)");
  return theme === "system" ? night : theme === "dark";
}

export function routeColors(): RouteColors {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return { line: read("--foreground"), casing: read("--background"), background: read("--background") };
}
