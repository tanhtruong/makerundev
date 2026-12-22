import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";

import { MetricTerm } from "@/components/metric-term";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import type { useChartCursor } from "@/hooks/use-chart-cursor";
import { useElementWidth } from "@/hooks/use-element-width";
import type { HealthField } from "@/lib/api/model/health-field.gen";
import type { HealthSeries } from "@/lib/api/model/health-series.gen";
import type { HealthTrends } from "@/lib/api/model/health-trends.gen";
import {
  calendarDay,
  duration,
  healthScore,
  heartRate,
  hrv,
  vo2Max,
  weight,
  withUnit,
  UNITS,
  type Metric,
} from "@/lib/format";
import type { Term } from "@/lib/glossary";
import { clockTicks, monthTicks, tickProps, VALUE_AXIS_WIDTH, VALUE_TICKS, valueTicks } from "@/lib/ticks";

type Cursor = ReturnType<typeof useChartCursor>;
type Figure = { term: Term; metric: Metric; show: (value: number | null) => string };
const FIGURES = {
  sleep_s: { term: "Garmin sleep", metric: "duration", show: duration },
  hrv_ms: { term: "Garmin overnight HRV", metric: "hrv", show: hrv },
  resting_heart_rate_bpm: { term: "Garmin resting heart rate", metric: "heart_rate", show: heartRate },
  body_battery_high: { term: "Garmin Body Battery high", metric: "health_score", show: healthScore },
  body_battery_low: { term: "Garmin Body Battery low", metric: "health_score", show: healthScore },
  average_stress: { term: "Garmin average stress", metric: "health_score", show: healthScore },
  vo2_max_ml_per_kg_min: { term: "Garmin VO2 max", metric: "vo2_max", show: vo2Max },
  weight_kg: { term: "Garmin weight", metric: "weight", show: weight },
} satisfies Record<HealthField, Figure>;

const MARGIN = { top: 10, right: 64, bottom: 10, left: 0 };
const COLOR = "var(--series-fitness)";

export function HealthCharts({ data, cursor }: { data: HealthTrends; cursor: Cursor }) {
  const [measure, width] = useElementWidth();
  return (
    <div ref={measure} className="space-y-8">
      {data.series.map((line) => (
        <HealthChart key={line.field} dates={data.dates} line={line} width={width} cursor={cursor} />
      ))}
    </div>
  );
}

function HealthChart({
  line,
  dates,
  width,
  cursor,
}: {
  line: HealthSeries;
  dates: string[];
  width: number;
  cursor: Cursor;
}) {
  const { term, show, metric } = FIGURES[line.field];
  const { values, baseline } = line;
  const active = cursor.index === null ? undefined : dates[cursor.index];
  const index = cursor.index ?? dates.length - 1;
  const reading = values[index] ?? null;
  const rows = dates.map((day, i) => ({ time: Date.parse(day), reading: values[i] ?? null }));
  const first = dates[0],
    last = dates.at(-1);
  if (!first || !last) return null;
  const { low, high } = line.bounds;
  const start = Date.parse(first);
  const end = first === last ? start + 86_400_000 : Date.parse(last);
  const fraction = active ? (Date.parse(active) - start) / (end - start) : 0;
  const x = VALUE_AXIS_WIDTH + fraction * (width - VALUE_AXIS_WIDTH - MARGIN.right);
  const focusValue = reading === null ? "No reading" : withUnit(metric, show(reading));
  const ticks =
    line.field === "sleep_s"
      ? clockTicks(low, high, VALUE_TICKS).map(({ value }) => {
          const hours = Math.floor(value / 3600);
          const minutes = Math.floor((value % 3600) / 60);
          return { value, label: minutes ? `${hours}:${String(minutes).padStart(2, "0")}` : `${hours}h` };
        })
      : valueTicks(low, high, VALUE_TICKS);
  const dateTicks = monthTicks(first, last, Math.max(2, Math.floor((width - VALUE_AXIS_WIDTH - MARGIN.right) / 64)));
  return (
    <figure className="border-t border-rule pt-3">
      <figcaption className="mb-2 flex flex-col gap-y-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-x-4">
        <span className="font-semi-condensed text-xl font-semibold">
          <MetricTerm term={term} />
          {UNITS[metric] && <span className="ml-1 text-base font-normal text-muted-foreground">({UNITS[metric]})</span>}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-5 text-sm text-muted-foreground">
          <span>
            Today{" "}
            <strong className="ml-1 font-semi-condensed text-lg font-semibold text-foreground">
              {show(values.at(-1) ?? null)}
            </strong>
          </span>
          <span>
            <MetricTerm term="Recent baseline">Baseline</MetricTerm>{" "}
            <span className="ml-1 font-semi-condensed text-base font-medium text-foreground">{show(baseline)}</span>
          </span>
        </span>
      </figcaption>
      <div className="relative">
        <ChartContainer
          className="aspect-auto h-44 w-full"
          config={{ reading: { label: term, color: COLOR } }}
          {...cursor.focus}
          aria-label={`${term} by day`}
          aria-valuetext={active ? `${calendarDay(active)}, ${term} ${focusValue}` : undefined}
          onMouseLeave={cursor.onMouseLeave}
        >
          <LineChart data={rows} margin={MARGIN} accessibilityLayer={false} onMouseMove={cursor.onMouseMove}>
            <CartesianGrid vertical={false} syncWithTicks />
            <XAxis dataKey="time" type="number" domain={[start, end]} {...tickProps(dateTicks)} />
            <YAxis width={VALUE_AXIS_WIDTH} domain={[low, high]} allowDataOverflow {...tickProps(ticks)} />
            <ChartTooltip content={() => null} cursor={false} isAnimationActive={false} />
            <Line
              dataKey="reading"
              stroke={COLOR}
              strokeWidth={2}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              connectNulls={false}
            />
            {rows.map(({ time, reading: value }, i) =>
              value !== null && values[i - 1] == null && values[i + 1] == null ? (
                <ReferenceDot key={time} x={time} y={value} r={3} fill={COLOR} stroke="var(--background)" />
              ) : null,
            )}
            {active && <ReferenceLine x={Date.parse(active)} stroke="var(--rule)" />}
            {active && reading !== null && (
              <ReferenceDot
                x={Date.parse(active)}
                y={reading}
                r={4}
                fill={COLOR}
                stroke="var(--background)"
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ChartContainer>
        {active && (
          <div
            className="pointer-events-none absolute top-2 border border-rule bg-background px-2 py-1 text-sm whitespace-nowrap"
            style={fraction > 0.5 ? { right: width - x + 8 } : { left: x + 8 }}
          >
            <p className="font-semibold">{calendarDay(active)}</p>
            <p className="flex items-center gap-1.5 font-semi-condensed font-semibold">
              <span className="h-0.5 w-3" style={{ background: COLOR }} />
              {focusValue}
            </p>
          </div>
        )}
      </div>
    </figure>
  );
}
