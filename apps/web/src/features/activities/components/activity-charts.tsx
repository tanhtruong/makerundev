import { cn } from "cn";
import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";

import { MetricTerm } from "@/components/metric-term";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { useChartCursor } from "@/hooks/use-chart-cursor";
import { useElementWidth } from "@/hooks/use-element-width";
import type { Bounds } from "@/lib/api/model/bounds.gen";
import type { SeriesBounds } from "@/lib/api/model/series-bounds.gen";
import type { SeriesRow } from "@/lib/api/model/series-row.gen";
import { distance, duration, withUnit } from "@/lib/format";
import type { PauseMarker } from "@/lib/api/model/pause-marker.gen";
import { CHARTS, type Metric } from "@/features/activities/utils/chart-metrics";
import { type Tick, tickProps, VALUE_AXIS_WIDTH, VALUE_TICKS, valueTicks } from "@/lib/ticks";

const DISTANCE_TICK_GAP = 48;
const CHART_MARGIN = { top: 8, right: 0, bottom: 8, left: 0 };

function distanceTicks(series: SeriesRow[], plotWidth: number): Tick[] {
  const first = series[0]?.distance_m;
  const last = series.at(-1)?.distance_m;
  if (first === undefined || last === undefined) {
    return [];
  }
  const most = Math.max(2, Math.floor(plotWidth / DISTANCE_TICK_GAP));
  return valueTicks(first / 1000, last / 1000, most).map((tick) => ({ ...tick, value: tick.value * 1000 }));
}

function domain(bounds: Bounds, minSpan = 2): [number, number] {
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

type Mark = { distance_m: number; side: Side; value: number };

function offScale(series: SeriesRow[], metric: Metric, [bottom, top]: [number, number]) {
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
      run = { distance_m: row.distance_m, side, value };
      marks.push(run);
    } else if (side === "below" ? value < run.value : value > run.value) {
      Object.assign(run, { distance_m: row.distance_m, value });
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

function Arrow({ cx, cy, fill, up }: { cx?: number; cy?: number; fill?: string; up: boolean }) {
  if (cx === undefined || cy === undefined) return <g />;
  const tip = up ? cy - 5 : cy + 5;
  return (
    <path
      d={`M${String(cx - 4)},${String(cy)}L${String(cx + 4)},${String(cy)}L${String(cx)},${String(tip)}Z`}
      fill={fill}
    />
  );
}

export function ActivityCharts({
  series,
  pauses,
  bounds,
  paceWindowS,
  showsSpeed,
  className,
}: {
  series: SeriesRow[];
  pauses: PauseMarker[];
  bounds: SeriesBounds;
  paceWindowS: number;
  showsSpeed: boolean;
  className?: string | undefined;
}) {
  const cursor = useChartCursor(series.length);
  const [measured, width] = useElementWidth();
  const xTicks = distanceTicks(series, width - VALUE_AXIS_WIDTH);
  const point = cursor.index === null ? undefined : series[cursor.index];
  const hidden: Metric = showsSpeed ? "pace_s_per_km" : "speed_mps";
  const charts = useMemo(
    () =>
      CHARTS.flatMap((chart) => {
        const metricBounds = chart.metric === hidden ? null : bounds[chart.metric];
        if (!metricBounds) return [];
        const yDomain = domain(metricBounds, chart.minSpan);
        return [{ ...chart, bounds: metricBounds, yDomain, ...offScale(series, chart.metric, yDomain) }];
      }),
    [bounds, hidden, series],
  );
  if (!charts.length) return null;

  return (
    <div ref={measured} className={cn("flex flex-col gap-4", className)} onMouseLeave={cursor.onMouseLeave}>
      <div className="sticky top-0 z-10 flex flex-wrap items-baseline justify-between gap-2 bg-background py-1 font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        <span>
          Over distance <span className="normal-case">(km)</span>
          {pauses.length > 0 && (
            <span className="ml-4 inline-flex items-center gap-1">
              <span className="inline-block w-4 border-t border-dashed border-current" /> {pauses.length}{" "}
              {pauses.length === 1 ? "pause" : "pauses"}
            </span>
          )}
        </span>
        <span data-testid="hover-position" className="text-sm font-medium tracking-normal normal-case">
          {point ? `${distance(point.distance_m)} · ${duration(point.elapsed_s)}` : ""}
        </span>
      </div>
      {charts.map((chart) => {
        const value = point?.[chart.metric];
        const shown = value === null || value === undefined ? "no data" : chart.format(value);
        const { pinned, marks, extremes, isolated, yDomain } = chart;
        return (
          <figure key={chart.metric}>
            <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span>
                <span className="font-semibold">
                  <MetricTerm term={chart.title} />
                  {chart.metric === "ground_contact_balance_percent" && ", left"}
                  {chart.unit && ` (${chart.unit})`}
                </span>
                {chart.smoothing && (
                  <span className="ml-2 text-sm text-muted-foreground">
                    <MetricTerm term={chart.smoothing}>{`${paceWindowS} s average`}</MetricTerm>
                  </span>
                )}
                {chart.reversed && <span className="ml-2 text-sm text-muted-foreground">↑ faster</span>}
              </span>
              <span data-testid={`${chart.metric}-readout`} className="font-semi-condensed font-medium">
                {point === undefined ? (
                  <span className="text-muted-foreground">
                    {chart.format(chart.bounds.low)} - {chart.format(chart.bounds.high)}
                    {extremes.length > 0 && ` · ${extremes.map(chart.format).join(" and ")} off scale`}
                  </span>
                ) : value === null || value === undefined ? (
                  "-"
                ) : (
                  chart.format(value)
                )}
              </span>
            </figcaption>
            <ChartContainer
              config={{ [chart.metric]: { label: chart.title, color: "var(--foreground)" } }}
              className="h-32 w-full scroll-mt-20"
              {...cursor.focus}
              aria-label={`${chart.title} over distance${chart.reversed ? ", faster is up" : ""}`}
              aria-valuetext={
                point &&
                `${withUnit("distance", distance(point.distance_m))} · ${duration(point.elapsed_s)}, ${chart.title} ${shown}`
              }
            >
              <LineChart
                data={pinned}
                margin={CHART_MARGIN}
                accessibilityLayer={false}
                onMouseMove={cursor.onMouseMove}
              >
                <CartesianGrid vertical={false} syncWithTicks />
                <XAxis
                  dataKey="distance_m"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  height={22}
                  {...tickProps(xTicks)}
                />
                <YAxis
                  domain={yDomain}
                  reversed={chart.reversed}
                  allowDataOverflow
                  width={VALUE_AXIS_WIDTH}
                  {...tickProps(chart.ticks(yDomain[0], yDomain[1], VALUE_TICKS))}
                />
                <ChartTooltip content={() => null} cursor={false} isAnimationActive={false} />
                {pauses.map((pause) => (
                  <ReferenceLine
                    key={pause.elapsed_s}
                    x={pause.distance_m}
                    shape={({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) => (
                      <line x1={x1} x2={x2} y1={y1} y2={y2} stroke="var(--muted-foreground)" strokeDasharray="4 3">
                        <title>{`Pause at ${withUnit("distance", distance(pause.distance_m))} for ${duration(pause.duration_s)}`}</title>
                      </line>
                    )}
                  />
                ))}
                {point && <ReferenceLine x={point.distance_m} stroke="var(--muted-foreground)" ifOverflow="hidden" />}
                <Line
                  dataKey={chart.metric}
                  type="linear"
                  dot={false}
                  activeDot={false}
                  stroke={`var(--color-${chart.metric})`}
                  strokeWidth={1.5}
                  isAnimationActive={false}
                  connectNulls={false}
                />
                {isolated.map((row) => (
                  <ReferenceDot
                    key={row.elapsed_s}
                    x={row.distance_m}
                    y={row[chart.metric] ?? undefined}
                    r={2.5}
                    stroke="none"
                    fill="var(--foreground)"
                  />
                ))}
                {marks.map((mark) => (
                  <ReferenceDot
                    key={`${mark.side}-${String(mark.distance_m)}`}
                    x={mark.distance_m}
                    y={mark.side === "below" ? yDomain[0] : yDomain[1]}
                    ifOverflow="visible"
                    fill={`var(--color-${chart.metric})`}
                    shape={(props: { cx?: number; cy?: number; fill?: string }) => (
                      <Arrow {...props} up={(mark.side === "below") === Boolean(chart.reversed)} />
                    )}
                  />
                ))}
              </LineChart>
            </ChartContainer>
          </figure>
        );
      })}
    </div>
  );
}
