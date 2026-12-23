import type { Sport } from "@/lib/api/model/sport.gen";

import { localDay, localTime } from "@/lib/format";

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

export function activityStart(activity: { sport: Sport; start_time: string }, timeZone: string | null) {
  return `${NAMES[activity.sport]} on ${localDay(activity.start_time, timeZone)} at ${localTime(activity.start_time, timeZone)}`;
}
