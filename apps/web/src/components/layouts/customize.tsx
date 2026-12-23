import { useState } from "react";

import { DashboardControls } from "@/components/layouts/dashboard-controls";
import { Button } from "@/components/ui/button";
import { DEFAULTS, METRICS, OPTIONS, summaryKeys, useMedia, usePreferences } from "@/hooks/use-preferences";
import { PAGE_WIDTH } from "@/components/layouts/page-width";

const PANELS = ["Sections", "Metrics", "Appearance"] as const;
export function Customize({ path, onDone }: { path: string; onDone: () => void }) {
  const [selection, setSelection] = useState<(typeof PANELS)[number]>("Sections");
  const compact = useMedia("(max-width: 1023px)") && path === "/";
  const panel = compact ? selection : undefined;
  const { preferences, change, saved } = usePreferences();
  const keys = Object.keys(OPTIONS) as (keyof typeof OPTIONS)[];
  const log = path === "/activities" || path === "/activities/";
  const reset = (
    <Button
      className={compact ? "" : "sm:ml-auto"}
      onClick={() => {
        const { theme, spacing, accent, metrics, layout, dashboard } = DEFAULTS;
        change({
          theme,
          spacing,
          accent,
          ...(log ? { metrics, layout } : path === "/" ? { dashboard } : {}),
        });
      }}
    >
      Restore defaults
    </Button>
  );
  return (
    <section id="customize" aria-label="Customize" className="border-b bg-muted">
      <div className={`${PAGE_WIDTH} space-y-4 py-5 text-sm ${compact ? "pt-2" : ""}`}>
        {compact && (
          <div
            role="group"
            aria-label="Dashboard options"
            className="flex justify-between gap-3 border-b sm:justify-start sm:gap-6"
          >
            {PANELS.map((name) => (
              <button
                type="button"
                className="min-h-11 border-b-2 border-transparent font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary"
                key={name}
                aria-pressed={name === panel}
                onClick={() => {
                  setSelection(name);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {(!compact || panel === "Appearance") && (
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            {keys
              .filter((key) => key !== "layout" || log)
              .map((key) => (
                <label key={key} className="grid gap-1.5 font-medium">
                  {key.charAt(0).toUpperCase() + key.slice(1)}
                  <select
                    className="min-w-32 font-normal normal-case"
                    value={preferences[key]}
                    onChange={(event) => {
                      change({ [key]: event.target.value });
                    }}
                  >
                    {Object.entries(OPTIONS[key]).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            {!compact && reset}
          </div>
        )}
        {path === "/" && panel !== "Appearance" && <DashboardControls panel={panel} />}
        {compact && (
          <div className="flex justify-between gap-3 border-t pt-4">
            {reset}
            <Button onClick={onDone} className="px-5 text-primary">
              Done
            </Button>
          </div>
        )}
        {log && (
          <div
            role="group"
            aria-label="Activity preview metrics"
            className="flex flex-wrap items-center gap-x-6 gap-y-1"
          >
            <span className="font-medium">Preview metrics</span>
            {summaryKeys.map((key) => (
              <label key={key} className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={preferences.metrics.includes(key)}
                  onChange={(event) => {
                    const metrics = summaryKeys.filter((k) =>
                      k === key ? event.target.checked : preferences.metrics.includes(k),
                    );
                    change({ metrics });
                  }}
                />{" "}
                {METRICS[key]}
              </label>
            ))}
          </div>
        )}
        {!saved && <p role="status">Browser storage is unavailable. These choices last until you reload.</p>}
      </div>
    </section>
  );
}
