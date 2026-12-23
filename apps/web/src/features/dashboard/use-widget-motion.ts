import { useLayoutEffect, useRef, type RefObject } from "react";

import { useMotion } from "@/hooks/use-motion";

function measure(grid: HTMLElement) {
  return new Map(
    Array.from(grid.children, (node) => {
      const { left, top, width } = node.getBoundingClientRect();
      return [node, { x: left + window.scrollX, y: top + window.scrollY, width }];
    }),
  );
}

function followFocus(control: Element, animation: Animation) {
  let scroll = window.scrollY;
  function follow() {
    if (control !== document.activeElement || window.scrollY !== scroll) return;
    control.scrollIntoView({ block: "nearest" });
    scroll = window.scrollY;
    if (animation.playState === "running") requestAnimationFrame(follow);
  }
  requestAnimationFrame(follow);
}

export function useWidgetMotion(grid: RefObject<HTMLDivElement | null>) {
  const motion = useMotion();
  const before = useRef<ReturnType<typeof measure>>(null);
  const animations = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous && motion) return;
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
    if (!motion || !grid.current || !previous) return;

    for (const [node, end] of measure(grid.current)) {
      const start = previous.get(node);
      if (!start) {
        animations.current.push(
          node.animate(
            [
              { opacity: 0.4, translate: "0 16px" },
              { opacity: 1, translate: "0 0" },
            ],
            motion,
          ),
        );
        continue;
      }
      const x = start.x - end.x;
      const y = start.y - end.y;
      const resized = start.width !== end.width;
      if (!x && !y && !resized) continue;
      const frames: PropertyIndexedKeyframes = { translate: [`${x}px ${y}px`, "0 0"] };
      if (resized) frames.width = [`${start.width}px`, `${end.width}px`];
      const animation = node.animate(frames, motion);
      animations.current.push(animation);
      const active = document.activeElement;
      if (y && active && node !== active && node.contains(active)) followFocus(active, animation);
    }
  });

  return () => {
    if (motion && grid.current) before.current ??= measure(grid.current);
  };
}
