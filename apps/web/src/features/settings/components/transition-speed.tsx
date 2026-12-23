import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useMotion } from "@/hooks/use-motion";
import { MOTION_SCALE, usePreferences } from "@/hooks/use-preferences";

export function TransitionSpeed() {
  const { preferences, change, saved } = usePreferences();
  const [swapped, setSwapped] = useState(false);
  function replay() {
    setSwapped((previous) => !previous);
  }
  const speeds = Object.keys(MOTION_SCALE) as (keyof typeof MOTION_SCALE)[];
  return (
    <div
      role="group"
      aria-labelledby="speed-label"
      aria-describedby="speed-note"
      className="mb-7 grid max-w-2xl items-center gap-3 border-b border-rule pb-6 sm:grid-cols-[1fr_19rem] sm:gap-x-6 sm:gap-y-5"
    >
      <div>
        <p id="speed-label" className="font-semibold">
          Transition speed
        </p>
        <p id="speed-note" className="mt-1 text-sm text-muted-foreground">
          <span className="motion-reduce:hidden">Applies immediately in this browser.</span>
          <span className="hidden motion-reduce:inline">Your device is set to reduce motion.</span>
        </p>
      </div>
      <div className="grid grid-cols-4 rounded-md border border-rule p-0.5">
        {speeds.map((speed) => (
          <label key={speed} className="relative">
            <input
              type="radio"
              name="transition-speed"
              value={speed}
              checked={preferences.speed === speed}
              onChange={() => {
                change({ speed });
                replay();
              }}
              className="peer absolute inset-0 size-full opacity-0"
            />
            <span className="flex min-h-9 items-center justify-center rounded-sm text-sm font-medium peer-checked:bg-primary peer-checked:text-background peer-hover:not-peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary forced-colors:peer-checked:underline pointer-coarse:min-h-11">
              {speed.charAt(0).toUpperCase() + speed.slice(1)}
            </span>
          </label>
        ))}
      </div>
      <WidgetPreview swapped={swapped} replay={replay} />
      {!saved && (
        <p role="status" className="text-sm sm:col-span-2">
          Browser storage is unavailable. This choice lasts until you reload.
        </p>
      )}
    </div>
  );
}

function WidgetPreview({ swapped, replay }: { swapped: boolean; replay: () => void }) {
  const motion = useMotion();
  return (
    <div className="flex items-center justify-between gap-3 text-sm sm:col-span-2">
      <div>
        <p className="font-medium">Preview</p>
        <p className="mt-0.5 text-muted-foreground" aria-live="polite">
          {motion ? `${motion.duration} ms` : "Instant"}
        </p>
      </div>
      <div aria-hidden="true" className="grid max-w-64 flex-1 grid-cols-2">
        <PreviewTile offset={swapped ? 100 : 0}>
          <svg viewBox="0 0 108 48" className="h-12 w-full rounded-md bg-selected text-primary">
            <path
              d="M18 37v-9m12 9V16m12 21V24m12 13V9m12 28V18m12 19V26m12 11V14"
              stroke="currentColor"
              strokeWidth="7"
            />
          </svg>
        </PreviewTile>
        <PreviewTile offset={swapped ? -100 : 0}>
          <svg viewBox="0 0 108 48" className="h-12 w-full rounded-md bg-muted text-muted-foreground">
            <path
              d="M12 34l14-10 12 4 16-14 14 8 13-9 13 3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="94" cy="16" r="3" fill="currentColor" />
          </svg>
        </PreviewTile>
      </div>
      <Button type="button" onClick={replay} aria-label="Replay transition">
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 3v5h5M3 8a7 7 0 1 1 .5 5" />
        </svg>
        Replay
      </Button>
    </div>
  );
}

function PreviewTile({ offset, children }: { offset: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useMotion();
  useLayoutEffect(() => {
    const tile = ref.current;
    if (!tile) return;
    const target = `translateX(${offset}%)`;
    const moved = tile.style.transform && tile.style.transform !== target;
    const start = getComputedStyle(tile).transform;
    for (const animation of tile.getAnimations()) animation.cancel();
    tile.style.transform = target;
    if (moved && motion) tile.animate({ transform: [start, target] }, motion);
  }, [motion, offset]);
  return (
    <div ref={ref} className="px-1 first:z-10">
      {children}
    </div>
  );
}
