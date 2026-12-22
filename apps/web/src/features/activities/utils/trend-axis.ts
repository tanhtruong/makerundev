import { localDay, type Metric } from "@/lib/format";
import { monthTicks } from "@/lib/ticks";

const DAY = 86400000;
export function trendDates(start: number, end: number, width: number, zone: string | null) {
  const most = Math.max(2, Math.floor(width / 100));
  if (end - start < 60 * DAY) {
    if (end === start) return [{ value: start, label: localDay(new Date(start).toISOString(), zone) }];
    const options: Intl.DateTimeFormatOptions =
      end - start < DAY
        ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
        : { day: "numeric", month: "short" };
    const display = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone ?? "UTC" });
    const count = Math.min(most, Math.floor((end - start) / DAY) + 2);
    return Array.from({ length: count }, (_, index) => {
      const value = start + ((end - start) * index) / (count - 1);
      return { value, label: display.format(value) };
    }).filter((tick, index, all) => index === 0 || tick.label !== all[index - 1]?.label);
  }
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone ?? "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone ?? "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const offset = (time: number) => Date.parse(`${day.format(time)}T${clock.format(time)}Z`) - time;
  return monthTicks(day.format(start), day.format(end), most)
    .map(({ value, label }) => {
      const local = value - offset(value);
      return { value: value - offset(local), label };
    })
    .filter((tick) => tick.value >= start && tick.value <= end);
}

export function trendBounds(min: number, max: number, metric: Metric): [number, number] {
  const minimum = metric === "pace" ? 60 : metric === "speed" ? 5 / 3.6 : 0;
  const padding = (max - min) * 0.08 || Math.max(Math.abs(min) * 0.05, 1);
  const span = Math.max(minimum, max - min + 2 * padding);
  const low = Math.max(metric === "temperature" ? -Infinity : 0, (max + min - span) / 2);
  return [low, low + span];
}
