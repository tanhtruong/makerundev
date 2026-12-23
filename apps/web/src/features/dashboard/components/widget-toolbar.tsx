import { useState } from "react";

import { Appearance } from "@/components/layouts/customize";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePreferences } from "@/hooks/use-preferences";
import { catalog, metricKeys, WEEKLY_METRICS, widgetId, widgetName, type Widget } from "@/lib/dashboard-preferences";

function AddWidget({ onAdd }: { onAdd: (widget: Widget) => void }) {
  const {
    preferences: {
      dashboard: { widgets },
    },
  } = usePreferences();
  const [open, setOpen] = useState(false);
  const added = new Set(widgets.map(widgetId));
  function choice(widget: Widget) {
    const id = widgetId(widget);
    const present = added.has(id);
    const name = widgetName(widget);
    return (
      <button
        key={id}
        type="button"
        aria-label={present ? name + " already added" : "Add " + name}
        disabled={present}
        title={present ? "Already on dashboard" : "Add " + name}
        className="flex min-h-10 items-center justify-center gap-2 rounded-md font-medium text-primary hover:bg-accent disabled:text-muted-foreground disabled:hover:bg-transparent pointer-coarse:min-h-11"
        onClick={() => {
          setOpen(false);
          onAdd(widget);
        }}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={present ? "M4 10l4 4 8-9" : "M10 4v12M4 10h12"} />
        </svg>
        {!("metric" in widget) && name}
      </button>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id="add-widget" className="border-primary bg-primary text-background hover:bg-primary/90">
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <path d="M2 8h12M8 2v12" />
          </svg>
          Add widget
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Add widget"
        className="max-h-[var(--radix-popover-content-available-height)] w-[24rem] overflow-auto"
      >
        <p className="mb-2 text-base font-semibold">Add widget</p>
        <div className="grid gap-x-2 border-b pb-2 min-[410px]:grid-cols-2">
          {catalog.filter((item) => !("metric" in item)).map(choice)}
        </div>
        <div className="grid grid-cols-[1fr_4.25rem_5.25rem] items-center py-2 text-[13px] text-muted-foreground">
          <span>Weekly metric</span>
          <span className="text-center">Total</span>
          <span className="text-center">Progress</span>
        </div>
        {metricKeys.map((metric) => (
          <div key={metric} className="grid grid-cols-[1fr_4.25rem_5.25rem] items-center border-t">
            <span>{WEEKLY_METRICS[metric]}</span>
            {catalog.filter((item) => "metric" in item && item.metric === metric).map(choice)}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function WidgetToolbar({
  add,
  undo,
  reset,
  done,
}: {
  add: (widget: Widget) => void;
  undo?: () => void;
  reset: () => void;
  done: () => void;
}) {
  const { saved } = usePreferences();
  return (
    <section
      id="customize"
      aria-label="Customize"
      className="sticky top-0 z-30 mb-5 border-y border-rule bg-background py-2 text-sm"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <AddWidget onAdd={add} />
        <Button className="border-transparent px-2" onClick={undo} disabled={!undo}>
          Undo
        </Button>
        <p className="ml-2 hidden text-muted-foreground lg:block">Drag to reorder. Pull the right edge to resize.</p>
        <div className="ml-auto flex items-center gap-2 max-sm:order-last max-sm:ml-0 max-sm:w-full max-sm:justify-between">
          <Popover>
            <PopoverTrigger asChild>
              <Button className="border-transparent px-2">Appearance</Button>
            </PopoverTrigger>
            <PopoverContent
              aria-label="Appearance"
              className="grid max-h-[var(--radix-popover-content-available-height)] gap-3 overflow-auto"
            >
              <Appearance dashboard />
            </PopoverContent>
          </Popover>
          <Button className="border-transparent px-2" onClick={reset}>
            Restore defaults
          </Button>
        </div>
        <Button className="px-5 text-primary max-sm:ml-auto" onClick={done}>
          Done
        </Button>
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground lg:hidden">
        Widgets stack here. Widths apply on larger screens.
      </p>
      {!saved && <p role="status">Browser storage is unavailable. These choices last until you reload.</p>}
    </section>
  );
}
