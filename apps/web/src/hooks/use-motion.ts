import { useMemo } from "react";

import { usePreferences } from "@/hooks/use-preferences";

export function useMotion() {
  const { motionScale } = usePreferences();
  return useMemo(
    () => (motionScale ? { duration: 480 * motionScale, easing: "cubic-bezier(0.22, 0.82, 0.26, 1)" } : null),
    [motionScale],
  );
}
