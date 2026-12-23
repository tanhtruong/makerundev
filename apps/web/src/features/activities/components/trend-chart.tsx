import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { StepIcon } from "@/components/ui/step-icon";
import { Button } from "@/components/ui/button";
import { useMedia } from "@/hooks/use-preferences";
import { MetricTerm } from "@/components/metric-term";
import { trendBounds, trendDates } from "@/features/activities/utils/trend-axis";
import { FIGURES } from "@/features/activities/utils/trend-figures";
import { useElementWidth } from "@/hooks/use-element-width";
import type { ActivityTrend } from "@/lib/api/model/activity-trend.gen";
import { localDay, localTime, withUnit, UNITS } from "@/lib/format";
import { clockTicks, speedTicks, valueTicks } from "@/lib/ticks";

const LEFT = 60;
const HEIGHT = 295;

export function TrendChart({
  trend,
  timeZone,
  initialActivity,
}: {
  initialActivity?: number;
  trend: ActivityTrend;
  timeZone: string | null;
}) {
  const inspect = useMedia("(max-width: 767px), (pointer: coarse)");
  const [measure, width] = useElementWidth();
  const [chosen, setChosen] = useState<number | null>(initialActivity ?? null);
  const { series, figure } = trend;
  const first = series[0];
  const last = series.at(-1);
  if (!first || !last) return null;
  const point = series.find((p) => p.activity_id === chosen) ?? last;
  const selected = series.indexOf(point);
  const { metric, format, label } = FIGURES[figure];
  const unit = UNITS[metric];
  const display = (v: number) => withUnit(metric, format(v));
  const start = Date.parse(first.start_time);
  const end = Date.parse(last.start_time);
  const min = series.reduce((low, p) => Math.min(low, p.value), first.value);
  const max = series.reduce((high, p) => Math.max(high, p.value), first.value);
  const [low, high] = trendBounds(min, max, metric);
  const step = Math.ceil(series.length / 10);
  const invert = metric === "pace" || figure.startsWith("best_");
  const plot = Math.max(1, width - LEFT - 14);
  const x = (value: number) => LEFT + (end === start ? 0.5 : (value - start) / (end - start)) * plot;
  const y = (value: number) => 12 + (HEIGHT * (invert ? value - low : high - value)) / (high - low);
  const factor = metric === "distance" ? 0.001 : metric === "vertical_oscillation" ? 0.1 : 1;
  const ticks =
    metric === "pace" || metric === "duration"
      ? clockTicks(low, high, 5)
      : metric === "speed"
        ? speedTicks(low, high, 5)
        : valueTicks(low * factor, high * factor, 5).map((t) => ({ ...t, value: t.value / factor }));
  const axis = trendDates(start, end, plot, timeZone);
  return (
    <section aria-label="Activity trend" ref={measure}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <h2 className="section-title">
          <MetricTerm term={FIGURES[figure].term}>{label}</MetricTerm>
          {unit ? ` (${unit})` : ""}{" "}
          {invert && <span className="font-sans text-sm font-normal text-muted-foreground">↑ faster</span>}
        </h2>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-foreground" />
            Activity <strong className="text-lg">{display(point.value)}</strong>
          </span>
          <span className="flex items-center gap-2">
            <span className="w-5 border-t-2 border-[var(--series-fitness)]" />
            {trend.window}-activity average <strong className="text-lg">{display(point.rolling_average)}</strong>
          </span>
        </div>
      </div>
      {inspect && (
        <div className="mt-3 flex items-center justify-between gap-2 border-y py-2">
          <Button
            className="size-11 p-0"
            aria-label="Previous activity"
            disabled={!selected}
            onClick={() => {
              setChosen(series[selected - 1]?.activity_id ?? null);
            }}
          >
            <StepIcon previous />
          </Button>
          <div className="relative min-w-0 text-center text-sm" aria-live="polite">
            <Link
              to="/activities/$activityId"
              params={{ activityId: point.activity_id }}
              search={(previous) => ({ ...previous, figure })}
              aria-label={`Open ${point.name}`}
              className="block truncate font-semibold text-primary underline after:absolute after:inset-x-0 after:-inset-y-1"
            >
              <span className="truncate">{point.name}</span>
            </Link>
            <span className="text-muted-foreground">
              {localDay(point.start_time, timeZone)} · {localTime(point.start_time, timeZone)}
            </span>
          </div>
          <Button
            className="size-11 p-0"
            aria-label="Next activity"
            disabled={selected === series.length - 1}
            onClick={() => {
              setChosen(series[selected + 1]?.activity_id ?? null);
            }}
          >
            <StepIcon />
          </Button>
        </div>
      )}
      <div
        className="relative my-3 h-[350px] text-sm"
        onPointerUp={(event) => {
          if (!inspect) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const px = event.clientX - rect.left;
          const py = event.clientY - rect.top;
          let best = Infinity;
          let id = point.activity_id;
          for (const p of series) {
            const delta = Math.hypot(x(Date.parse(p.start_time)) - px, y(p.value) - py);
            if (delta < best) {
              id = p.activity_id;
              best = delta;
            }
          }
          setChosen(id);
        }}
        onPointerLeave={() => {
          if (!inspect) setChosen(null);
        }}
        onBlur={(event) => {
          if (!inspect && !event.currentTarget.contains(event.relatedTarget)) setChosen(null);
        }}
      >
        <svg aria-hidden="true" width="100%" height="100%" className="chart-trace text-muted-foreground">
          {ticks.map((tick) => (
            <g key={tick.value}>
              <text y={y(tick.value) + 4} x={LEFT - 12} textAnchor="end" fill="currentColor">
                {tick.label}
              </text>
              <line
                x1={LEFT}
                x2={LEFT + plot}
                y1={y(tick.value)}
                y2={y(tick.value)}
                stroke={tick.value === 0 ? "var(--rule)" : "var(--border)"}
              />
            </g>
          ))}
          {axis.map((tick) => (
            <text
              key={tick.value}
              y={334}
              x={x(tick.value)}
              textAnchor={x(tick.value) > width - 56 ? "end" : x(tick.value) < 54 ? "start" : "middle"}
              fill="currentColor"
            >
              {tick.label}
            </text>
          ))}
          <line
            x1={x(Date.parse(point.start_time))}
            x2={x(Date.parse(point.start_time))}
            y1={12}
            y2={HEIGHT + 12}
            stroke="var(--muted-foreground)"
            strokeDasharray="3 4"
          />
          <polyline
            fill="none"
            stroke="var(--series-fitness)"
            strokeWidth={2}
            points={series.map((p) => `${x(Date.parse(p.start_time))},${y(p.rolling_average)}`).join(" ")}
          />
          <circle
            cx={x(Date.parse(point.start_time))}
            cy={y(point.rolling_average)}
            r={4}
            fill="var(--series-fitness)"
          />
          {inspect &&
            series.map((p) => (
              <circle
                key={p.activity_id}
                cx={x(Date.parse(p.start_time))}
                cy={y(p.value)}
                r={3}
                fill="var(--foreground)"
                opacity={0.65}
              />
            ))}
          {inspect && (
            <circle
              cx={x(Date.parse(point.start_time))}
              cy={y(point.value)}
              r={6}
              fill="var(--foreground)"
              stroke="var(--background)"
              strokeWidth={2}
            />
          )}
        </svg>
        {!inspect &&
          series.map((p, index) => {
            const active = p === point;
            const left = x(Date.parse(p.start_time));
            function gap(neighbour: typeof p | undefined) {
              if (!neighbour || Math.abs(y(neighbour.value) - y(p.value)) > 16) return 16;
              return Math.abs(x(Date.parse(neighbour.start_time)) - left);
            }
            const target = Math.max(2, Math.min(16, gap(series[index - 1]), gap(series[index + 1])));
            return (
              <Link
                key={p.activity_id}
                to="/activities/$activityId"
                params={{ activityId: p.activity_id }}
                search={(previous) => ({ ...previous, figure })}
                aria-label={`${p.name}, ${localDay(p.start_time, timeZone)}, ${display(p.value)}`}
                onFocus={() => {
                  setChosen(p.activity_id);
                }}
                onPointerEnter={() => {
                  setChosen(p.activity_id);
                }}
                tabIndex={active ? 0 : -1}
                onKeyDown={(event) => {
                  const positions: Partial<Record<string, number>> = {
                    ArrowLeft: index - 1,
                    ArrowDown: index - 1,
                    ArrowRight: index + 1,
                    ArrowUp: index + 1,
                    Home: 0,
                    End: series.length - 1,
                    PageDown: index - step,
                    PageUp: index + step,
                  };
                  const move = positions[event.key];
                  if (move === undefined) return;
                  event.preventDefault();
                  const next = Math.max(0, Math.min(series.length - 1, move));
                  event.currentTarget.parentElement?.querySelectorAll("a")[next]?.focus();
                }}
                style={{ left, top: y(p.value), width: target }}
                className="absolute flex h-4 -translate-1/2 items-center justify-center rounded-full focus-visible:z-10"
              >
                <span
                  className={
                    active
                      ? "pointer-events-none size-3 shrink-0 rounded-full border-2 border-background bg-foreground ring-1 ring-foreground"
                      : "pointer-events-none size-1.5 shrink-0 rounded-full bg-foreground/65"
                  }
                />
              </Link>
            );
          })}
      </div>
      {!inspect && (
        <div className="flex flex-wrap justify-between gap-2 border-t border-rule py-3">
          <Link
            to="/activities/$activityId"
            params={{ activityId: point.activity_id }}
            search={(previous) => ({ ...previous, figure })}
            className="font-semibold wrap-anywhere underline underline-offset-4"
          >
            {point.name}
          </Link>
          <span>
            {localDay(point.start_time, timeZone)} · {localTime(point.start_time, timeZone)}
          </span>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {inspect
          ? "Tap the chart or use the arrows to select a reading. Open the activity by its name."
          : "Use the left and right arrows to move between activities. Select a point to open it."}{" "}
        The line averages up to {trend.window} readings, including the selected activity.
      </p>
    </section>
  );
}
