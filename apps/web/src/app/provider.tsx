import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useLayoutEffect, useState } from "react";

import {
  DisplayContext,
  MOTION_SCALE,
  type Preferences,
  readPreferences,
  savePreferences,
  useMedia,
} from "@/hooks/use-preferences";

export function AppProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));
  const [preferences, setPreferences] = useState(readPreferences);
  const [customizing, setCustomizing] = useState(false);
  const [saved, setSaved] = useState(true);
  const night = useMedia("(prefers-color-scheme: dark)");
  const motionScale = useMedia("(prefers-reduced-motion: no-preference)") ? MOTION_SCALE[preferences.speed] : 0;
  const { theme, accent, spacing } = preferences;
  const scheme = theme === "system" ? (night ? "dark" : "light") : theme;
  useLayoutEffect(() => {
    Object.assign(document.documentElement.dataset, { scheme, accent, spacing });
    document.documentElement.style.setProperty("--motion-scale", String(motionScale));
    document.documentElement.toggleAttribute("data-motion-off", motionScale === 0);
  }, [scheme, accent, spacing, motionScale]);
  function change(patch: Partial<Preferences>) {
    const updated = { ...preferences, ...patch };
    setPreferences(updated);
    setSaved(savePreferences(updated));
  }
  return (
    <QueryClientProvider client={client}>
      <DisplayContext value={{ preferences, motionScale, change, saved, customizing, setCustomizing }}>
        {children}
      </DisplayContext>
    </QueryClientProvider>
  );
}
