import { useEffect, useRef } from "react";

import { MetricTerm } from "@/components/metric-term";
import { Button } from "@/components/ui/button";
import { rangeColumns } from "@/features/activities/utils/range-figures";
import type { useSelection } from "@/features/activities/hooks/use-selection";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import { duration, withUnit } from "@/lib/format";

export function ChartSelection({
  activity,
  selection,
}: {
  activity: ActivityDetail;
  selection: ReturnType<typeof useSelection>;
}) {
  const ref = useRef<HTMLElement>(null);
  const clear = useRef<HTMLButtonElement>(null);
  const { select, view, error } = selection;
  const first = view?.series[0];
  const last = view?.series.at(-1);
  useEffect(() => {
    if (view || error) {
      clear.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ block: "start" });
    }
  }, [view, error]);
  return (
    <section ref={ref} aria-label="Selection" className="mb-5 scroll-mt-4 border-y border-rule py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semi-condensed text-lg font-semibold">
          Selection
          {first && last && (
            <span className="ml-3 text-base font-medium text-muted-foreground">
              {duration(first.elapsed_s)} - {duration(last.elapsed_s)}
            </span>
          )}
        </h2>
        <Button
          ref={clear}
          onClick={() => {
            select();
          }}
        >
          Clear selection
        </Button>
      </div>
      {error ? (
        <p role="alert">This range could not be loaded. Clear it to select another range.</p>
      ) : !view ? (
        <p role="status">Loading selection…</p>
      ) : (
        <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-4">
          {rangeColumns(activity.shows_speed).map(({ field, term, label, metric, format }) => {
            const value = view.figures[field];
            if (value === null) return null;
            return (
              <div key={field} className="row-span-2 grid grid-rows-subgrid gap-1">
                <dt className="font-semi-condensed text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">
                  <MetricTerm term={term}>{label}</MetricTerm>
                </dt>
                <dd className="font-semi-condensed text-xl font-semibold">{withUnit(metric, format(value))}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}
