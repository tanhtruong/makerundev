import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { WidgetControls } from "@/features/dashboard/components/widget-controls";
import { WidgetToolbar } from "@/features/dashboard/components/widget-toolbar";
import { useWidgetDrag } from "@/features/dashboard/use-widget-drag";
import { useWidgetMotion } from "@/features/dashboard/use-widget-motion";
import { usePreferences } from "@/hooks/use-preferences";
import {
  DASHBOARD_DEFAULTS,
  WIDTHS,
  widgetId,
  widgetName,
  type DashboardPreferences,
  type Widget,
} from "@/lib/dashboard-preferences";

const spans = { 2: "lg:col-span-2", 3: "lg:col-span-3", 4: "lg:col-span-4", 6: "lg:col-span-6" };

function reordered(widgets: Widget[], from: number, to: number) {
  const item = widgets[from];
  if (!item || from === to) return widgets;
  const next = widgets.slice();
  next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function WidgetBoard({
  navigation,
  render,
}: {
  navigation: ReactNode;
  render: (widget: Widget, preferences: DashboardPreferences, lead: boolean) => ReactNode;
}) {
  const {
    preferences: { dashboard },
    change,
    customizing: editing,
    setCustomizing,
  } = usePreferences();
  const { widgets } = dashboard;
  const [history, setHistory] = useState<DashboardPreferences[]>([]);
  const [notice, setNotice] = useState("");
  const focus = useRef<string>(null);
  const grid = useRef<HTMLDivElement>(null);
  const capture = useWidgetMotion(grid);
  useLayoutEffect(() => {
    if (!focus.current) {
      const active = document.activeElement;
      if (active && grid.current?.contains(active)) active.scrollIntoView({ block: "nearest" });
      return;
    }
    const node = document.getElementById(focus.current);
    focus.current = null;
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest" });
  }, [dashboard]);
  const { drag, start } = useWidgetDrag(grid, capture, ({ from, to, action, width }) => {
    const widget = widgets[from];
    if (!widget) return;
    if (action === "move") move(from, to);
    else replace(from, { ...widget, width });
  });

  function update(patch: Partial<DashboardPreferences>, message: string) {
    if (patch.widgets) capture();
    setHistory((items) => [...items.slice(-29), dashboard]);
    change({ dashboard: { ...dashboard, ...patch } });
    setNotice(message);
  }
  function move(from: number, to: number) {
    const widget = widgets[from];
    if (!widget || to < 0 || to >= widgets.length || from === to) return;
    const next = reordered(widgets, from, to);
    update({ widgets: next }, `${widgetName(widget)} moved to position ${to + 1} of ${widgets.length}.`);
  }
  function replace(index: number, item: Widget) {
    const previous = widgets[index];
    if (!previous) return;
    if (widgetId(item) !== widgetId(previous)) focus.current = "widget-" + widgetId(item);
    update({ widgets: widgets.map((widget, i) => (index === i ? item : widget)) }, widgetName(item) + " updated.");
  }
  function add(item: Widget) {
    if (widgets.some((widget) => widgetId(item) === widgetId(widget))) return;
    focus.current = "widget-" + widgetId(item);
    update({ widgets: [...widgets, item] }, widgetName(item) + " added.");
  }
  function remove(index: number) {
    const widget = widgets[index];
    if (!widget) return;
    const next = widgets.filter((_, i) => i !== index);
    const adjacent = next[index] ?? next[index - 1];
    focus.current = adjacent ? "widget-" + widgetId(adjacent) : "add-widget";
    update({ widgets: next }, widgetName(widget) + " removed.");
  }
  function undo() {
    const previous = history.at(-1);
    if (!previous) return;
    capture();
    change({ dashboard: previous });
    setHistory(history.slice(0, -1));
    setNotice("Last change undone.");
  }
  function done() {
    setCustomizing(false);
    setHistory([]);
    document.getElementById("customize-toggle")?.focus();
  }
  const preview = drag?.action === "move" ? reordered(widgets, drag.from, drag.to) : widgets;
  const first = widgets[0];
  const lead = !editing && first?.kind === "overview" && first.width >= 4;
  const moving = drag && widgets[drag.from];
  return (
    <>
      {editing && (
        <WidgetToolbar
          add={add}
          undo={history.length ? undo : undefined}
          reset={() => {
            update(DASHBOARD_DEFAULTS, "Default layout restored.");
          }}
          done={done}
        />
      )}
      {!lead && navigation}
      {!widgets.length && (
        <div className="flex flex-wrap items-center gap-4 py-6">
          <p>{editing ? "Choose Add widget to start your layout." : "Your dashboard has no widgets."}</p>
          {!editing && (
            <Button
              onClick={() => {
                setCustomizing(true);
              }}
            >
              Add widgets
            </Button>
          )}
          {!editing && (
            <Button
              onClick={() => {
                update(DASHBOARD_DEFAULTS, "Default layout restored.");
              }}
            >
              Restore dashboard
            </Button>
          )}
        </div>
      )}
      <div
        ref={grid}
        className={`grid grid-cols-1 lg:grid-cols-6 ${editing ? "gap-4 [--bar-duration:0ms]" : "gap-x-10 gap-y-[var(--section)] xl:gap-x-16"} ${drag ? "select-none" : ""}`}
      >
        {widgets.map((widget, index) => {
          const id = widgetId(widget);
          const active = drag?.from === index;
          const width = active && drag.action === "resize" ? drag.width : widget.width;
          const frame = editing
            ? `border bg-background focus-within:z-10 [&_button]:scroll-mb-4 ${active ? "z-20 border-primary ring-1 ring-primary" : "border-rule"}`
            : "border-t border-rule pt-5";
          return (
            <div
              key={id}
              id={"widget-" + id}
              style={drag?.action === "move" ? { order: preview.indexOf(widget) } : undefined}
              tabIndex={editing ? -1 : undefined}
              className={`relative min-w-0 scroll-mt-40 sm:scroll-mt-24 ${spans[width]} ${frame}`}
            >
              {editing && (
                <WidgetControls
                  dashboard={dashboard}
                  widget={widget}
                  index={index}
                  move={(to) => {
                    move(index, to);
                  }}
                  remove={() => {
                    remove(index);
                  }}
                  replace={(item) => {
                    replace(index, item);
                  }}
                  update={(patch) => {
                    update(patch, widgetName(widget) + " updated.");
                  }}
                  start={(event, action) => {
                    start(event, index, action, widget.width);
                  }}
                />
              )}
              <div className={editing ? "p-3 sm:p-4" : ""}>{render(widget, dashboard, lead && index === 0)}</div>
            </div>
          );
        })}
      </div>
      {drag && moving && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 max-w-[calc(100vw-2rem)] rounded-md bg-shell px-3 py-2 text-sm font-medium text-white"
          style={{
            left: `clamp(1rem,${drag.x + 14}px,100vw - 15rem)`,
            top: `clamp(1rem,${drag.y + 12}px,100vh - 4rem)`,
          }}
        >
          {drag.action === "resize"
            ? WIDTHS[drag.width]
            : `${widgetName(moving)} · ${drag.to + 1} of ${widgets.length}`}
        </div>
      )}
      <span role="status" className="sr-only">
        {notice}
      </span>
    </>
  );
}
