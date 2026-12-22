import type * as React from "react";
import { useId, useRef, useState } from "react";
import type { MouseHandlerDataParam } from "recharts";

const STEPS: Partial<Record<string, number>> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };

export function useChartCursor(count: number) {
  const group = useId();
  const keyboard = useRef(false);
  const [index, setIndex] = useState<number | null>(null);
  const last = count - 1;
  const page = Math.max(1, Math.ceil(count / 10));

  function target(key: string): number | null {
    if (key === "Home") return 0;
    if (key === "End") return last;
    const step = key === "PageUp" ? page : key === "PageDown" ? -page : STEPS[key];
    if (step === undefined) return null;
    return index === null ? 0 : Math.min(Math.max(index + step, 0), last);
  }

  const focus = {
    tabIndex: 0,
    role: "slider",
    "aria-valuemin": 0,
    "aria-valuemax": Math.max(last, 0),
    "aria-valuenow": index ?? 0,
    "data-cursor-group": group,
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      const next = last < 0 ? null : target(event.key);
      if (next === null) return;
      event.preventDefault();
      keyboard.current = true;
      setIndex(next);
    },
    onFocus: () => {
      keyboard.current = true;
      if (last >= 0) setIndex((current) => current ?? 0);
    },
    onBlur: (event: React.FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (!(next instanceof HTMLElement && next.dataset.cursorGroup === group)) setIndex(null);
    },
  };

  return {
    index,
    setIndex,
    focus,
    onMouseMove: (state: MouseHandlerDataParam) => {
      keyboard.current = false;
      const active = state.activeTooltipIndex;
      const hovered = active === null || active === undefined ? Number.NaN : Number(active);
      setIndex(Number.isInteger(hovered) ? Math.min(hovered, last) : null);
    },
    onMouseLeave: () => {
      if (!keyboard.current) setIndex(null);
    },
  };
}
