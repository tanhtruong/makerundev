import { cn } from "cn";
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";

import { MetricTerm } from "@/components/metric-term";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { useChartCursor } from "@/hooks/use-chart-cursor";
import { useElementWidth } from "@/hooks/use-element-width";
import type { Bounds } from "@/lib/api/model/bounds.gen";
import type { SeriesBounds } from "@/lib/api/model/series-bounds.gen";
import type { SeriesRow } from "@/lib/api/model/series-row.gen";
import { distance, duration, heartRate, metres, pace, speed, UNITS, withUnit } from "@/lib/format";
import type { Term } from "@/lib/glossary";
import { clockTicks, speedTicks, type Tick, tickProps, VALUE_AXIS_WIDTH, VALUE_TICKS, valueTicks } from "@/lib/ticks";

type Metric = keyof SeriesBounds;

const DISTANCE_TICK_GAP = 48;
const CHART_MARGIN = { top: 8, right: 0, bottom: 8, left: 0 };

const CHARTS: {
  metric: Metric;
  title: string;
  unit: string | null;
  format: (value: number) => string;
  ticks: (low: number, high: number, most: number) => Tick[];
  minSpan?: number;
  reversed?: boolean;
  smoothing?: Term;
}[] = [
  {
    metric: "pace_s_per_km",
    title: "Pace",
    unit: UNITS.pace,
    format: (value) => withUnit("pace", pace(value)),
    ticks: clockTicks,
    minSpan: 60,
    reversed: true,
    smoothing: "Pace chart",
  },
  {
    metric: "speed_mps",
    title: "Speed",
    unit: UNITS.speed,
    format: (value) => withUnit("speed", speed(value)),
    ticks: speedTicks,
    minSpan: 5 / 3.6,
    smoothing: "Speed chart",
  },
  {
    metric: "heart_rate_bpm",
    title: "Heart rate",
    unit: UNITS.heart_rate,
    format: (value) => withUnit("heart_rate", heartRate(value)),
    ticks: valueTicks,
  },
  {
    metric: "altitude_m",
    title: "Elevation",
    unit: UNITS.metres,
    format: (value) => withUnit("metres", metres(value)),
    ticks: valueTicks,
  },
];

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
  const pinned = series.map((row) => {
    const value = row[metric];
    return value === null ? row : { ...row, [metric]: Math.min(Math.max(value, bottom), top) };
  });
  return { pinned, marks, extremes };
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
  bounds,
  paceWindowS,
  showsSpeed,
  className,
}: {
  series: SeriesRow[];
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
  const charts = CHARTS.flatMap((chart) => {
    const metricBounds = chart.metric === hidden ? null : bounds[chart.metric];
    return metricBounds ? [{ ...chart, bounds: metricBounds }] : [];
  });
  const last = charts.at(-1)?.metric;

  return (
    <div ref={measured} className={cn("flex flex-col gap-5", className)} onMouseLeave={cursor.onMouseLeave}>
      <div className="flex items-baseline justify-between font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        <span>
          Over distance <span className="normal-case">(km)</span>
        </span>
        <span data-testid="hover-position" className="text-sm font-medium tracking-normal normal-case">
          {point ? `${distance(point.distance_m)} · ${duration(point.elapsed_s)}` : ""}
        </span>
      </div>
      {charts.map((chart) => {
        const value = point?.[chart.metric];
        const shown = value === null || value === undefined ? "no data" : chart.format(value);
        const yDomain = domain(chart.bounds, chart.minSpan);
        const { pinned, marks, extremes } = offScale(series, chart.metric, yDomain);
        return (
          <figure key={chart.metric}>
            <figcaption className="flex items-baseline justify-between gap-4">
              <span>
                <span className="font-semibold">
                  {chart.title}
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
              className="h-32 w-full"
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
                  hide={chart.metric !== last}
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
