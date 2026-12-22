import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useMemo, useState, useEffect } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";

import { MetricTerm } from "@/components/metric-term";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { useSelection } from "@/features/activities/hooks/use-selection";
import { ChartSelection } from "@/features/activities/components/chart-selection";
import { CHARTS, type Metric } from "@/features/activities/utils/chart-metrics";
import { useChartCursor } from "@/hooks/use-chart-cursor";
import { useElementWidth } from "@/hooks/use-element-width";
import type { Bounds } from "@/lib/api/model/bounds.gen";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { ChartAxis } from "@/lib/api/model/chart-axis.gen";
import type { SeriesRow } from "@/lib/api/model/series-row.gen";
import { distance, duration, withUnit } from "@/lib/format";
import { clockTicks, type Tick, tickProps, VALUE_AXIS_WIDTH, VALUE_TICKS, valueTicks } from "@/lib/ticks";

const AXES = {
  distance: { key: "distance_m", label: "Distance (km)", description: "distance" },
  time: { key: "moving_s", label: "Moving time", description: "moving time" },
  elapsed: { key: "elapsed_s", label: "Elapsed time", description: "elapsed time" },
} as const;
const OPTIONS: ChartAxis[] = ["distance", "time", "elapsed"];
type Coordinate = (typeof AXES)[ChartAxis]["key"];

function AxisNav({ activity }: { activity: ActivityDetail }) {
  const options = OPTIONS.filter((axis) =>
    axis === "distance" ? activity.distance_m > 0 : axis === "time" ? activity.moving_s > 0 : true,
  );
  if (options.length === 1) return <span>Elapsed time</span>;
  return (
    <nav
      aria-label="Chart axis"
      className="flex basis-full flex-wrap gap-x-4 text-sm font-medium tracking-normal normal-case sm:basis-auto"
    >
      {options.map((axis) => (
        <Link
          key={axis}
          from="/activities/$activityId"
          to="."
          resetScroll={false}
          search={(previous) => ({ ...previous, axis: axis === "distance" ? undefined : axis })}
          activeOptions={{ exact: true }}
          aria-current={activity.series_axis === axis ? "page" : undefined}
          className="border-b-2 border-transparent py-1 whitespace-nowrap hover:border-rule/40 hover:text-foreground aria-[current=page]:border-rule aria-[current=page]:text-foreground"
        >
          {AXES[axis].label}
        </Link>
      ))}
    </nav>
  );
}

const CHART_MARGIN = { top: 8, right: 0, bottom: 8, left: 0 };

function axisTicks(series: SeriesRow[], key: Coordinate, plotWidth: number): Tick[] {
  const first = series[0]?.[key];
  const last = series.at(-1)?.[key];
  if (first === undefined || last === undefined) {
    return [];
  }
  const most = Math.max(2, Math.floor(plotWidth / (key === "distance_m" ? 48 : 68)));
  if (key !== "distance_m") return clockTicks(first, last, most);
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

type Mark = { row: SeriesRow; side: Side; value: number };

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

export function ActivityCharts({ activity, className }: { activity: ActivityDetail; className?: string | undefined }) {
  const selection = useSelection(activity);
  const { view, active } = selection;
  const plotted = view
    ? { ...activity, ...view, distance_m: view.figures.distance_m, moving_s: view.figures.moving_s }
    : activity;
  return (
    <div className={cn("min-w-0", className)}>
      {active && <ChartSelection activity={activity} selection={selection} />}
      <Plots
        key={`${activity.id}-${view?.series[0]?.elapsed_s}-${view?.series.at(-1)?.elapsed_s}-${plotted.series_axis}`}
        activity={plotted}
        selection={selection}
      />
    </div>
  );
}

function Plots({ activity, selection }: { activity: ActivityDetail; selection: ReturnType<typeof useSelection> }) {
  const {
    series,
    series_bounds: bounds,
    pace_window_s: paceWindowS,
    shows_speed: showsSpeed,
    pause_markers: pauses,
  } = activity;
  const { key, description } = AXES[activity.series_axis];
  const cursor = useChartCursor(series.length);
  const [anchor, setAnchor] = useState<{ row: SeriesRow; keyboard: boolean } | null>(null);
  const { select, active } = selection;
  function finish(end: SeriesRow | undefined) {
    setAnchor(null);
    if (!anchor || !end || anchor.row.elapsed_s === end.elapsed_s) return;
    const start = anchor.row.elapsed_s;
    select(Math.min(start, end.elapsed_s), Math.max(start, end.elapsed_s));
  }
  useEffect(() => {
    if (!anchor && !active) return;
    function clear(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (anchor) setAnchor(null);
      else select();
    }
    window.addEventListener("keydown", clear);
    return () => {
      window.removeEventListener("keydown", clear);
    };
  }, [active, anchor, select]);

  const [measured, width] = useElementWidth();
  const xTicks = axisTicks(series, key, width - VALUE_AXIS_WIDTH);
  const point = cursor.index === null ? undefined : series[cursor.index];
  const time = point ? duration(key === "moving_s" ? point.moving_s : point.elapsed_s) : "";
  const position = (units: boolean) =>
    point && activity.distance_m > 0
      ? `${units ? withUnit("distance", distance(point.distance_m)) : distance(point.distance_m)} · ${time}`
      : time;
  const hidden: Metric = showsSpeed ? "pace_s_per_km" : "speed_mps";
  const charts = useMemo(
    () =>
      CHARTS.flatMap((chart) => {
        const metricBounds = chart.metric === hidden ? null : bounds[chart.metric];
        if (!metricBounds) return [];
        const yDomain = domain(metricBounds, chart.minSpan);
        const label = chart.metric.startsWith("stryd_") ? `Stryd ${chart.title.toLowerCase()}` : chart.title;
        return [{ ...chart, label, bounds: metricBounds, yDomain, ...offScale(series, chart.metric, yDomain) }];
      }),
    [bounds, hidden, series],
  );
  function nearest(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientX - rect.left - VALUE_AXIS_WIDTH) / (rect.width - VALUE_AXIS_WIDTH);
    const first = series[0]?.[key] ?? 0;
    const last = series.at(-1)?.[key] ?? first;
    if (fraction <= 0) return 0;
    if (fraction >= 1) return series.length - 1;
    const target = first + (last - first) * fraction;
    let lo = 0;
    let hi = series.length - 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if ((series[mid]?.[key] ?? first) < target) lo = mid + 1;
      else hi = mid;
    }
    const a = series[lo - 1];
    const b = series[lo];
    return a && b && target - a[key] < b[key] - target ? lo - 1 : lo;
  }
  if (!charts.length) return null;

  return (
    <div
      ref={measured}
      className="flex flex-col gap-4"
      onMouseLeave={() => {
        if (!anchor?.keyboard) cursor.onMouseLeave();
      }}
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {anchor?.keyboard
          ? `Start at ${duration(anchor.row.elapsed_s)}. Move to the end and press Enter. Escape cancels.`
          : "Drag across a chart to zoom, or use the arrow keys and press Enter at each end."}
      </p>
      <div className="sticky top-0 z-10 flex flex-wrap items-baseline justify-between gap-2 bg-background py-1 font-semi-condensed text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        <AxisNav activity={activity} />
        {pauses.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-4 border-t border-dashed border-current" /> {pauses.length}{" "}
            {pauses.length === 1 ? "pause" : "pauses"}
          </span>
        )}
        <span data-testid="hover-position" className="min-h-5 text-sm font-medium tracking-normal normal-case">
          {position(false)}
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
                  <MetricTerm term={chart.title}>{chart.label}</MetricTerm>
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
              config={{ [chart.metric]: { label: chart.label, color: "var(--foreground)" } }}
              className="h-32 w-full cursor-crosshair touch-pan-y scroll-mt-24 select-none"
              {...cursor.focus}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                const index = nearest(event);
                const row = series[index];
                if (!row) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                cursor.setIndex(index);
                setAnchor({ row, keyboard: false });
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) cursor.setIndex(nearest(event));
              }}
              onPointerUp={(event) => {
                if (anchor && !anchor.keyboard && event.currentTarget.hasPointerCapture(event.pointerId))
                  finish(series[nearest(event)]);
              }}
              onPointerCancel={() => {
                setAnchor(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && point) {
                  event.preventDefault();
                  if (anchor) finish(point);
                  else setAnchor({ row: point, keyboard: true });
                } else cursor.focus.onKeyDown(event);
              }}

              aria-label={`${chart.label} over ${description}${chart.reversed ? ", faster is up" : ""}`}
              aria-valuetext={point && `${position(true)}, ${chart.label} ${shown}`}
            >
              <LineChart
                data={pinned}
                margin={CHART_MARGIN}
                accessibilityLayer={false}
                onMouseMove={anchor ? undefined : cursor.onMouseMove}
              >
                <CartesianGrid vertical={false} syncWithTicks />
                <XAxis dataKey={key} type="number" domain={["dataMin", "dataMax"]} height={22} {...tickProps(xTicks)} />
                <YAxis
                  domain={yDomain}
                  reversed={chart.reversed}
                  allowDataOverflow
                  width={VALUE_AXIS_WIDTH}
                  {...tickProps(chart.ticks(yDomain[0], yDomain[1], VALUE_TICKS))}
                />
                {anchor && point && (
                  <ReferenceArea
                    x1={anchor.row[key]}
                    x2={point[key]}
                    fill="var(--foreground)"
                    fillOpacity={0.12}
                    stroke="var(--muted-foreground)"
                  />
                )}
                <ChartTooltip content={() => null} cursor={false} isAnimationActive={false} />
                {pauses.map((pause) => (
                  <ReferenceLine
                    key={pause.elapsed_s}
                    x={pause[key]}
                    shape={({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) => (
                      <line x1={x1} x2={x2} y1={y1} y2={y2} stroke="var(--muted-foreground)" strokeDasharray="4 3">
                        <title>{`Pause at ${key === "distance_m" ? withUnit("distance", distance(pause.distance_m)) : duration(pause[key])} for ${duration(pause.duration_s)}`}</title>
                      </line>
                    )}
                  />
                ))}
                {point && <ReferenceLine x={point[key]} stroke="var(--muted-foreground)" ifOverflow="hidden" />}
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
                    x={row[key]}
                    y={row[chart.metric] ?? undefined}
                    r={2.5}
                    stroke="none"
                    fill="var(--foreground)"
                  />
                ))}
                {marks.map((mark) => (
                  <ReferenceDot
                    key={`${mark.side}-${String(mark.row.elapsed_s)}`}
                    x={mark.row[key]}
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
