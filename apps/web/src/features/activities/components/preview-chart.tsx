import { Fragment, useState } from "react";

import { MetricTerm } from "@/components/metric-term";
import { CHARTS } from "@/features/activities/utils/chart-metrics";
import { AXES, axisTicks, domain, offScale } from "@/features/activities/utils/plot";
import { useElementWidth } from "@/hooks/use-element-width";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { ChartAxis } from "@/lib/api/model/chart-axis.gen";
import { VALUE_TICKS } from "@/lib/ticks";

const LEFT = 44;
const TOP = 14;
const HEIGHT = 172;

export function PreviewChart({ activity, setAxis }: { activity: ActivityDetail; setAxis: (axis: ChartAxis) => void }) {
  const [measure, setMeasure] = useState("");
  const [ref, width] = useElementWidth();
  const { series, series_axis: axis, series_bounds: bounds } = activity;
  const { key, description } = AXES[axis];
  const options = CHARTS.filter(
    (item) => item.metric !== (activity.shows_speed ? "pace_s_per_km" : "speed_mps") && bounds[item.metric],
  );
  const chart = options.find((item) => item.metric === measure) ?? options[0];
  const first = series[0]?.[key];
  const last = series.at(-1)?.[key];
  if (!chart || first === undefined || last === undefined || last <= first) return null;
  const limits = bounds[chart.metric];
  if (!limits) return null;
  const axes = (Object.keys(AXES) as ChartAxis[]).filter((a) =>
    a === "distance" ? activity.distance_m > 0 : a === "time" ? activity.moving_s > 0 : true,
  );
  const title = (option: typeof chart) =>
    option.metric.startsWith("stryd_") ? `Stryd ${option.title.toLowerCase()}` : option.title;
  const [low, high] = domain(limits, chart.minSpan);
  const plotWidth = Math.max(1, width - LEFT - 24);
  const x = (value: number) => LEFT + ((value - first) * plotWidth) / (last - first);
  const y = (value: number) => TOP + ((chart.reversed ? value - low : high - value) * HEIGHT) / (high - low);
  const { pinned, isolated, marks, extremes } = offScale(series, chart.metric, [low, high]);
  const paths: { line: string; area: string }[] = [];
  let path = "";
  let start = 0;
  let end = 0;
  function close() {
    if (path) paths.push({ line: path, area: `${start},${TOP + HEIGHT} ${path} ${end},${TOP + HEIGHT}` });
    path = "";
  }
  for (const row of pinned) {
    const value = row[chart.metric];
    if (value === null) {
      close();
      continue;
    }
    end = x(row[key]);
    if (!path) start = end;
    path += ` ${end.toFixed(2)},${y(value).toFixed(2)}`;
  }
  close();
  const name = title(chart);
  return (
    <figure ref={ref} className="mt-[var(--section)]">
      <figcaption className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Chart metric"
            value={chart.metric}
            onChange={(event) => {
              setMeasure(event.target.value);
            }}
            className="[field-sizing:content] w-auto max-w-48 border-0 pl-0 text-lg font-semibold tracking-tight"
          >
            {options.map((item) => (
              <option key={item.metric} value={item.metric}>
                {title(item)}
              </option>
            ))}
          </select>
          <span className="text-sm text-muted-foreground">
            {chart.smoothing && (
              <>
                <MetricTerm term={chart.smoothing}>{activity.pace_window_s} s average</MetricTerm> ·{" "}
              </>
            )}
            <MetricTerm term={chart.title}>{chart.unit ?? chart.title}</MetricTerm>
            {extremes.map((value) => (
              <span key={value}> · {chart.format(value)} off scale</span>
            ))}
          </span>
        </div>
        {axes.length > 1 && (
          <select
            aria-label="Chart axis"
            value={axis}
            onChange={(event) => {
              setAxis(event.target.value as ChartAxis);
            }}
          >
            {axes.map((a) => (
              <option key={a} value={a}>
                {AXES[a].label}
              </option>
            ))}
          </select>
        )}
      </figcaption>
      <svg
        key={chart.metric + axis}
        role="img"
        aria-label={`${name} over ${description}, ${chart.format(limits.low)} to ${chart.format(limits.high)}`}
        width="100%"
        height={HEIGHT + TOP + 32}
        className="chart-trace fill-muted-foreground text-xs"
      >
        {chart.ticks(low, high, VALUE_TICKS).map((tick) => (
          <g key={tick.value}>
            <line x1={LEFT} x2={LEFT + plotWidth} y1={y(tick.value)} y2={y(tick.value)} stroke="var(--border)" />
            <text x={LEFT - 9} y={y(tick.value) + 4} textAnchor="end">
              {tick.label}
            </text>
          </g>
        ))}
        {axisTicks(series, key, plotWidth).map((tick) => (
          <text key={tick.value} x={x(tick.value)} y={TOP + HEIGHT + 23} textAnchor="middle">
            {tick.label}
          </text>
        ))}
        {paths.map(({ line, area }) => (
          <Fragment key={line}>
            <polygon points={area} fill="var(--primary)" fillOpacity=".12" />
            <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" />
          </Fragment>
        ))}
        {isolated.map((row) => (
          <circle
            key={row.elapsed_s}
            cx={x(row[key])}
            cy={y(Math.min(high, Math.max(low, row[chart.metric] ?? 0)))}
            r="3"
            fill="var(--primary)"
          />
        ))}
        {marks.map(({ row, side }) => (
          <path
            key={row.elapsed_s}
            transform={`translate(${x(row[key])} ${y(side === "below" ? low : high)}) scale(1 ${(side === "below") === Boolean(chart.reversed) ? 1 : -1})`}
            d="M-5 1L0 -6L5 1Z"
            fill="var(--primary)"
          />
        ))}
      </svg>
    </figure>
  );
}
