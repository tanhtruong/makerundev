import { useState } from "react";

import { StepIcon } from "@/components/ui/step-icon";
import { usePreferences } from "@/hooks/use-preferences";
import {
  type DashboardPreferences,
  RECENT_METRICS,
  SECTIONS,
  WEEKLY_METRICS,
  type WeeklyMetric,
} from "@/lib/dashboard-preferences";

type Update = (patch: Partial<DashboardPreferences>) => void;

export function DashboardControls({ panel }: { panel?: "Sections" | "Metrics" }) {
  const {
    preferences: { dashboard },
    change,
  } = usePreferences();
  const update: Update = (patch) => {
    change({ dashboard: { ...dashboard, ...patch } });
  };
  return (
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(19rem,1fr)_2fr] lg:border-t lg:pt-4 xl:gap-x-16">
      {panel !== "Metrics" && <SectionOrder dashboard={dashboard} update={update} />}
      {panel !== "Sections" && (
        <div className="grid content-start gap-3">
          <MetricOptions
            label="Weekly totals"
            options={WEEKLY_METRICS}
            selected={dashboard.totals}
            onChange={(totals) => {
              update({ totals });
            }}
          />
          <label className="flex flex-wrap items-center gap-x-5 gap-y-1 font-medium">
            Progress metric
            <select
              value={dashboard.progress}
              className="min-w-40 font-normal"
              onChange={(event) => {
                update({ progress: event.target.value as WeeklyMetric });
              }}
            >
              {Object.entries(WEEKLY_METRICS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <MetricOptions
            label="Recent activity metrics"
            options={RECENT_METRICS}
            selected={dashboard.recent}
            onChange={(recent) => {
              update({ recent });
            }}
          />
        </div>
      )}
    </div>
  );
}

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
      <div className="mt-1 flex flex-wrap gap-x-5 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-2">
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

type Drag = { from: number; to: number; start: number; offset: number; height: number; pointer: number };

function SectionOrder({ dashboard: { order, hidden }, update }: { dashboard: DashboardPreferences; update: Update }) {
  const [drag, setDrag] = useState<Drag>();
  const [notice, setNotice] = useState("");
  function move(from: number, to: number) {
    const section = order[from];
    if (!section || to < 0 || to >= order.length || from === to) return;
    const next = order.filter((key) => key !== section);
    next.splice(to, 0, section);
    update({ order: next });
    setNotice(`${SECTIONS[section]} moved to position ${to + 1} of ${order.length}.`);
  }

  function offset(index: number) {
    if (!drag) return 0;
    if (index === drag.from) return drag.offset;
    if (drag.from < index && index <= drag.to) return -drag.height;
    if (drag.from > index && index >= drag.to) return drag.height;
    return 0;
  }

  return (
    <div>
      <p className="font-medium">Dashboard sections</p>
      <p className="mt-1 text-muted-foreground">Drag or use the arrows to reorder.</p>
      <ol aria-label="Dashboard sections" className="mt-2 border-b border-rule">
        {order.map((key, index) => {
          const label = SECTIONS[key];
          const lifted = drag?.from === index;
          return (
            <li key={key}>
              <div
                className={`relative flex h-12 items-center border-t border-rule select-none ${lifted ? "z-10 cursor-grabbing bg-selected text-primary" : drag ? "transition-transform duration-150 ease-out" : ""}`}
                style={{ transform: `translateY(${offset(index)}px)` }}
              >
                <span
                  aria-hidden="true"
                  title={`Drag ${label} to reorder`}
                  className="flex h-full w-9 shrink-0 cursor-grab touch-none items-center text-muted-foreground hover:text-primary active:cursor-grabbing pointer-coarse:w-11"
                  onPointerDown={(event) => {
                    if (!event.isPrimary || event.button !== 0) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setDrag({
                      from: index,
                      to: index,
                      start: event.clientY,
                      offset: 0,
                      height:
                        event.currentTarget.closest("li")?.getBoundingClientRect().height ??
                        event.currentTarget.offsetHeight,
                      pointer: event.pointerId,
                    });
                  }}
                  onPointerMove={(event) => {
                    if (!drag || event.pointerId !== drag.pointer) return;
                    const delta = Math.min(
                      (order.length - 1 - index) * drag.height,
                      Math.max(-index * drag.height, event.clientY - drag.start),
                    );
                    setDrag({ ...drag, offset: delta, to: index + Math.round(delta / drag.height) });
                  }}
                  onPointerUp={(event) => {
                    if (!drag || event.pointerId !== drag.pointer) return;
                    move(drag.from, drag.to);
                    setDrag(undefined);
                  }}
                  onLostPointerCapture={() => {
                    setDrag(undefined);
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
                <label className="flex h-full flex-1 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0"
                    checked={!hidden.includes(key)}
                    onChange={(event) => {
                      update({
                        hidden: event.target.checked ? hidden.filter((section) => section !== key) : [...hidden, key],
                      });
                    }}
                  />
                  {label}
                </label>
                {([-1, 1] as const).map((step) => (
                  <button
                    type="button"
                    key={step}
                    aria-label={`Move ${label} ${step < 0 ? "up" : "down"}`}
                    aria-disabled={index + step < 0 || index + step >= order.length}
                    className="grid size-10 shrink-0 place-items-center rounded-md hover:bg-accent aria-disabled:cursor-default aria-disabled:text-muted-foreground/50 aria-disabled:hover:bg-transparent pointer-coarse:size-11"
                    onClick={() => {
                      move(index, index + step);
                    }}
                  >
                    <span className={step < 0 ? "-rotate-90" : "rotate-90"}>
                      <StepIcon />
                    </span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <span className="sr-only" role="status">
        {notice}
      </span>
    </div>
  );
}
