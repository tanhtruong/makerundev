import type { Sport } from "@/lib/api/model/sport.gen";

const NAMES: Record<Sport, string> = {
  running: "Running",
  trail_running: "Trail running",
  treadmill_running: "Treadmill running",
  walking: "Walking",
  hiking: "Hiking",
  cycling: "Cycling",
  swimming: "Swimming",
  other: "Other",
};

export function sportName(sport: Sport): string {
  return NAMES[sport];
}
