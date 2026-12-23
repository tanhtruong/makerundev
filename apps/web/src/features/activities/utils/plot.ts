import type { Metric } from "@/features/activities/utils/chart-metrics";
import type { Bounds } from "@/lib/api/model/bounds.gen";
import type { ChartAxis } from "@/lib/api/model/chart-axis.gen";
import type { SeriesRow } from "@/lib/api/model/series-row.gen";
import { clockTicks, type Tick, valueTicks } from "@/lib/ticks";

export const AXES = {
  distance: { key: "distance_m", label: "Distance (km)", description: "distance" },
  time: { key: "moving_s", label: "Moving time", description: "moving time" },
  elapsed: { key: "elapsed_s", label: "Elapsed time", description: "elapsed time" },
} as const;

type Coordinate = (typeof AXES)[ChartAxis]["key"];

export function axisTicks(series: SeriesRow[], key: Coordinate, plotWidth: number): Tick[] {
  const first = series[0]?.[key];
  const last = series.at(-1)?.[key];
  if (first === undefined || last === undefined) {
    return [];
  }
  const most = Math.max(2, Math.floor(plotWidth / (key === "distance_m" ? 48 : 68)));
  if (key !== "distance_m") return clockTicks(first, last, most);
  return valueTicks(first / 1000, last / 1000, most).map((tick) => ({ ...tick, value: tick.value * 1000 }));
}

export function domain(bounds: Bounds, minSpan = 2): [number, number] {
  const span = bounds.high - bounds.low;
  if (span > 0 && span >= minSpan) return [bounds.low, bounds.high];
  const middle = (bounds.low + bounds.high) / 2;
  const half = Math.max(span, minSpan) / 2;
  return [middle - half, middle + half];
}

type Side = "below" | "above";

function sideOf(value: number | null, [bottom, top]: [number, number]): Side | null {
  if (value === null) return null;
  if (value < bottom) return "below";
  if (value > top) return "above";
  return null;
}

type Mark = { row: SeriesRow; side: Side; value: number };

export function offScale(series: SeriesRow[], metric: Metric, [bottom, top]: [number, number]) {
  const marks: Mark[] = [];
  let run: Mark | undefined;
  for (const row of series) {
    const value = row[metric];
    const side = sideOf(value, [bottom, top]);
    if (value === null || side === null) {
      run = undefined;
      continue;
    }
    if (run?.side !== side) {
      run = { row, side, value };
      marks.push(run);
    } else if (side === "below" ? value < run.value : value > run.value) {
      Object.assign(run, { row, value });
    }
  }
  const lows = marks.filter((mark) => mark.side === "below").map((mark) => mark.value);
  const highs = marks.filter((mark) => mark.side === "above").map((mark) => mark.value);
  const extremes = [...(lows.length ? [Math.min(...lows)] : []), ...(highs.length ? [Math.max(...highs)] : [])];
  const isolated = series.filter(
    (row, index) =>
      row[metric] !== null &&
      (series[index - 1]?.[metric] ?? null) === null &&
      (series[index + 1]?.[metric] ?? null) === null,
  );
  const pinned =
    marks.length === 0
      ? series
      : series.map((row) => {
          const value = row[metric];
          return value === null ? row : { ...row, [metric]: Math.min(Math.max(value, bottom), top) };
        });
  return { pinned, marks, extremes, isolated };
}
