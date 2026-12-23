import { useState, type PointerEvent } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMedia } from "@/hooks/use-preferences";
import { StepIcon } from "@/components/ui/step-icon";
import {
  type DashboardPreferences,
  RECENT_METRICS,
  WIDTHS,
  widths,
  WEEKLY_METRICS,
  metricKeys,
  widgetName,
  type Widget,
  type Width,
  type WeeklyMetric,
} from "@/lib/dashboard-preferences";

const fractions: Record<Width, string> = { 2: "1/3", 3: "1/2", 4: "2/3", 6: "Full" };

type Update = (patch: Partial<DashboardPreferences>) => void;

function MetricOptions<K extends string>({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: Record<K, string>;
  selected: K[];
  onChange: (keys: K[]) => void;
}) {
  const keys = Object.keys(options) as K[];
  return (
    <fieldset className="min-w-0">
      <legend className="font-medium">{label}</legend>
      <div className="mt-1 grid grid-cols-2 gap-x-3">
        {keys.map((key) => (
          <label key={key} className="flex min-h-8 cursor-pointer items-center gap-2 pointer-coarse:min-h-11">
            <input
              type="checkbox"
              className="size-4 shrink-0"
              checked={selected.includes(key)}
              onChange={(event) => {
                onChange(keys.filter((k) => (k === key ? event.target.checked : selected.includes(k))));
              }}
            />
            {options[key]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const tool =
  "grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent aria-disabled:cursor-default aria-disabled:text-muted-foreground/50 aria-disabled:hover:bg-transparent pointer-coarse:size-11";

function WidgetMetrics({
  dashboard,
  widget,
  update,
  replace,
}: {
  dashboard: DashboardPreferences;
  widget: Widget;
  update: Update;
  replace: (item: Widget) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = "Edit " + widgetName(widget) + " metrics";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={label} title={label} className={tool}>
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
          <circle cx="8.5" cy="7" r="2.5" />
          <circle cx="15.5" cy="17" r="2.5" />
        </svg>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={label}
        className="max-h-[var(--radix-popover-content-available-height)] w-[21rem] overflow-auto"
      >
        {widget.kind === "overview" && (
          <MetricOptions
            label="Weekly totals"
            options={WEEKLY_METRICS}
            selected={dashboard.totals}
            onChange={(totals) => {
              update({ totals });
            }}
          />
        )}
        {widget.kind === "recent" && (
          <MetricOptions
            label="Recent activity metrics"
            options={RECENT_METRICS}
            selected={dashboard.recent}
            onChange={(recent) => {
              update({ recent });
            }}
          />
        )}
        {"metric" in widget && (
          <label className="grid gap-2 font-medium">
            {widget.kind === "progress" ? "Progress metric" : "Weekly metric"}
            <select
              className="font-normal"
              value={widget.metric}
              onChange={(event) => {
                setOpen(false);
                replace({ ...widget, metric: event.target.value as WeeklyMetric });
              }}
            >
              {metricKeys.map((key) => (
                <option
                  key={key}
                  value={key}
                  disabled={dashboard.widgets.some(
                    (item) => item !== widget && "metric" in item && item.kind === widget.kind && item.metric === key,
                  )}
                >
                  {WEEKLY_METRICS[key]}
                </option>
              ))}
            </select>
          </label>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function WidgetControls({
  dashboard,
  widget,
  index,
  update,
  replace,
  move,
  remove,
  start,
}: {
  dashboard: DashboardPreferences;
  widget: Widget;
  index: number;
  update: Update;
  replace: (item: Widget) => void;
  move: (to: number) => void;
  remove: () => void;
  start: (event: PointerEvent<HTMLSpanElement>, action: "move" | "resize") => void;
}) {
  const name = widgetName(widget);
  const label = "Remove " + name;
  const compact = useMedia("(pointer: coarse), (max-width: 380px)");
  return (
    <>
      <div className="flex min-h-11 items-center gap-x-0.5 border-b bg-muted px-1 text-sm text-muted-foreground [&_button]:scroll-mt-40 sm:[&_button]:scroll-mt-24 [&_select]:scroll-mt-40 sm:[&_select]:scroll-mt-24">
        <span
          aria-hidden="true"
          title={`Drag ${name} to reorder`}
          className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center hover:text-primary active:cursor-grabbing pointer-coarse:w-11"
          onPointerDown={(event) => {
            start(event, "move");
          }}
        >
          <svg width="20" height="24" viewBox="0 0 20 24" fill="currentColor">
            {[6, 12, 18].map((y) => (
              <g key={y}>
                <circle cx="7" cy={y} r="1.5" />
                <circle cx="13" cy={y} r="1.5" />
              </g>
            ))}
          </svg>
        </span>
        <select
          aria-label={"Width of " + name}
          title="Widget width on wide screens"
          className="min-w-0 shrink px-1 text-foreground max-[360px]:px-0"
          value={widget.width}
          onChange={(event) => {
            replace({ ...widget, width: Number(event.target.value) as Width });
          }}
        >
          {widths.map((width) => (
            <option key={width} value={width}>
              {compact ? fractions[width] : WIDTHS[width]}
            </option>
          ))}
        </select>
        <div className="ml-auto flex">
          {([-1, 1] as const).map((step) => {
            const title = `Move ${name} ${step < 0 ? "up" : "down"}`;
            const to = index + step;
            return (
              <button
                type="button"
                key={step}
                aria-label={title}
                title={title}
                aria-disabled={to < 0 || to >= dashboard.widgets.length}
                className={tool}
                onClick={() => {
                  move(to);
                }}
              >
                <span className={step < 0 ? "-rotate-90" : "rotate-90"}>
                  <StepIcon />
                </span>
              </button>
            );
          })}
          <WidgetMetrics dashboard={dashboard} widget={widget} update={update} replace={replace} />
          <button type="button" aria-label={label} title={label} className={tool} onClick={remove}>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="m5 5 10 10M5 15 15 5" />
            </svg>
          </button>
        </div>
      </div>
      <span
        aria-hidden="true"
        title={"Resize " + name}
        onPointerDown={(event) => {
          start(event, "resize");
        }}
        className="absolute top-1/2 -right-2 z-10 hidden h-16 w-4 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full text-muted-foreground hover:text-primary lg:flex"
      >
        <svg
          width="10"
          height="34"
          viewBox="0 0 10 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <rect x="1" y="1" width="8" height="32" rx="4" className="fill-background" />
          <path d="M5 11v12" />
        </svg>
      </span>
    </>
  );
}
