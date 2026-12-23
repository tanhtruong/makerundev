import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

import { widths, type Width } from "@/lib/dashboard-preferences";

type Drag = {
  from: number;
  to: number;
  action: "move" | "resize";
  width: Width;
  x: number;
  y: number;
};

function nearest(slots: DOMRect[], x: number, y: number, from: number) {
  let nearest = from;
  let best = Infinity;
  slots.forEach(({ left, right, top, bottom }, index) => {
    const distance = Math.hypot(Math.max(0, left - x, x - right), Math.max(0, top - y, y - bottom));
    if (distance < best) {
      nearest = index;
      best = distance;
    }
  });
  return nearest;
}

export function useWidgetDrag(
  grid: RefObject<HTMLDivElement | null>,
  capture: () => void,
  commit: (drag: Drag) => void,
) {
  const cancel = useRef<() => void>(undefined);
  const [drag, setDrag] = useState<Drag>();
  useEffect(
    () => () => {
      cancel.current?.();
    },
    [],
  );

  function start(event: PointerEvent<HTMLSpanElement>, from: number, action: Drag["action"], width: Width) {
    const container = grid.current;
    if (!container || !event.isPrimary || event.button !== 0 || cancel.current) return;
    const handle = event.currentTarget;
    const pointer = event.pointerId;
    const startX = event.clientX;
    const startY = window.scrollY;
    const slots = Array.from(container.children, (node) => node.getBoundingClientRect());
    const step = (container.clientWidth + parseFloat(getComputedStyle(container).columnGap)) / 6;
    let x = startX;
    let y = event.clientY;
    let frame = 0;
    let current: Drag = { from, to: from, action, width, x, y };
    handle.setPointerCapture(pointer);
    function preview() {
      if (action === "resize") {
        const goal = width + (x - startX) / step;
        const snapped = widths.reduce((a, b) => (Math.abs(a - goal) < Math.abs(b - goal) ? a : b));
        if (snapped !== current.width) capture();
        current = { ...current, width: snapped, x, y };
      } else {
        const to = nearest(slots, x, y + window.scrollY - startY, from);
        if (to !== current.to) capture();
        current = { ...current, to, x, y };
      }
      setDrag(current);
    }
    function scroll() {
      frame = 0;
      const speed = y < 92 ? -14 : y > window.innerHeight - 64 ? 14 : 0;
      if (!speed || action !== "move") return;
      const before = window.scrollY;
      window.scrollBy(0, speed);
      if (window.scrollY !== before) {
        preview();
        frame = requestAnimationFrame(scroll);
      }
    }
    function update(point: globalThis.PointerEvent) {
      if (point.pointerId !== pointer) return;
      x = point.clientX;
      y = point.clientY;
      preview();
      if (!frame) frame = requestAnimationFrame(scroll);
    }
    function stop() {
      if (current.to !== from || current.width !== width) capture();
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", update);
      handle.removeEventListener("pointerup", drop);
      handle.removeEventListener("lostpointercapture", stop);
      handle.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", escape);
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
      cancel.current = undefined;
      setDrag(undefined);
    }
    function escape(key: KeyboardEvent) {
      if (key.key === "Escape") stop();
    }
    function drop(point: globalThis.PointerEvent) {
      if (point.pointerId !== pointer) return;
      update(point);
      stop();
      if (action === "resize" ? current.width !== width : current.to !== from) commit(current);
    }
    cancel.current = stop;
    handle.addEventListener("pointermove", update);
    handle.addEventListener("pointerup", drop);
    handle.addEventListener("lostpointercapture", stop);
    handle.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", escape);
    setDrag(current);
  }
  return { drag, start };
}
