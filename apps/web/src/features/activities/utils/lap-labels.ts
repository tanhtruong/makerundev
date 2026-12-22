import type { LapIntensity } from "@/lib/api/model/lap-intensity.gen";
import type { LapTrigger } from "@/lib/api/model/lap-trigger.gen";

export const INTENSITY: Record<LapIntensity, string> = {
  warmup: "Warm up",
  active: "Work",
  rest: "Rest",
  recovery: "Recovery",
  cooldown: "Cool down",
  other: "Other",
};

export const TRIGGER: Record<LapTrigger, string> = {
  manual: "Manual",
  time: "Time",
  distance: "Distance",
  position: "Position",
  heart_rate: "Heart rate",
  end: "Session end",
  other: "Other",
};
