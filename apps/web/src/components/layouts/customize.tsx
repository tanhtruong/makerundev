import { Button } from "@/components/ui/button";
import { DEFAULTS, METRICS, OPTIONS, SECTIONS, summaryKeys, usePreferences } from "@/hooks/use-preferences";
import { PAGE_WIDTH } from "@/components/layouts/page-width";

export function Customize({ path }: { path: string }) {
  const { preferences, change, saved } = usePreferences();
  const keys = Object.keys(OPTIONS) as (keyof typeof OPTIONS)[];
  const log = path === "/activities" || path === "/activities/";
  return (
    <section id="customize" aria-label="Customize" className="border-b bg-muted">
      <div className={`${PAGE_WIDTH} space-y-4 py-5 text-sm`}>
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
          <Button
            className="sm:ml-auto"
            onClick={() => {
              const { theme, spacing, accent, metrics, layout, progress, recent } = DEFAULTS;
              change({
                theme,
                spacing,
                accent,
                ...(log ? { metrics, layout } : path === "/" ? { progress, recent } : {}),
              });
            }}
          >
            Restore defaults
          </Button>
        </div>
        {path === "/" && (
          <div role="group" aria-label="Dashboard sections" className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span className="font-medium">Dashboard sections</span>
            {(["progress", "recent"] as const).map((key) => (
              <label key={key} className="flex min-h-10 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={preferences[key]}
                  onChange={(event) => {
                    change({ [key]: event.target.checked });
                  }}
                />
                {SECTIONS[key]}
              </label>
            ))}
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
