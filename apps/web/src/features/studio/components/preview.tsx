import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { render, seconds } from "@/features/studio/utils/render";
import type { Draft, View } from "@/features/studio/utils/story";

export function Preview({ draft }: { draft: Draft }) {
  const screen = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>("Carousel");
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState(0);
  const [play, setPlay] = useState(false);
  const touch = useRef(0);
  useEffect(() => {
    if (!play) return;
    let last = performance.now();
    let id = 0;
    function tick(now: number) {
      const delta = (now - last) / 1000;
      last = now;
      setPosition((old) => (old + delta) % seconds);
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
    };
  }, [play]);
  const page = view === "Carousel" ? index : 0;
  useEffect(() => {
    if (screen.current) render(screen.current, draft, view, view === "Reel" ? position : page);
  }, [draft, page, position, view]);
  const figure = draft.slides[page - 1];
  const alt = figure ? [figure.label, figure.value, figure.description].join(". ") : draft.headline + " " + draft.line;
  return (
    <section aria-label="Post preview" className="flex min-w-0 flex-col items-center gap-4">
      <div role="group" aria-label="Preview format" className="flex gap-5">
        {(["Carousel", "Reel", "Cover"] as const).map((item) => (
          <button
            type="button"
            className="min-h-10 border-b-2 border-transparent px-1 text-sm font-medium hover:text-primary aria-pressed:border-primary aria-pressed:text-primary"
            key={item}
            aria-pressed={view === item}
            onClick={() => {
              setPlay(false);
              setView(item);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      <canvas
        ref={screen}
        role="img"
        aria-label={alt}
        className={view === "Carousel" ? "w-full max-w-[min(100%,46vh)] touch-pan-y" : "w-full max-w-[min(100%,33vh)]"}
        onTouchStart={(e) => {
          touch.current = e.touches[0]?.clientX ?? 0;
        }}
        onTouchEnd={(e) => {
          const delta = touch.current - (e.changedTouches[0]?.clientX ?? 0);
          if (view === "Carousel" && Math.abs(delta) > 45) setIndex((index + 4 + Math.sign(delta)) % 4);
        }}
      />
      {view === "Carousel" ? (
        <div className="flex items-center justify-center gap-4">
          <Button
            aria-label="Previous slide"
            onClick={() => {
              setIndex((index + 3) % 4);
            }}
          >
            <Chevron back />
          </Button>
          <span aria-live="polite" className="text-sm">
            {index + 1} of 4
          </span>
          <Button
            aria-label="Next slide"
            onClick={() => {
              setIndex((index + 1) % 4);
            }}
          >
            <Chevron />
          </Button>
        </div>
      ) : view === "Reel" ? (
        <div className="flex w-full max-w-sm items-center gap-3">
          <Button
            onClick={() => {
              setPlay(!play);
            }}
          >
            {play ? "Pause" : "Play"}
          </Button>
          <input
            type="range"
            min="0"
            max={seconds}
            step="0.01"
            value={position}
            aria-label="Reel time in seconds"
            className="min-w-0 flex-1"
            onChange={(event) => {
              setPlay(false);
              setPosition(event.target.valueAsNumber);
            }}
          />
          <span className="text-sm">
            {Math.floor(position)} / {seconds} s
          </span>
        </div>
      ) : (
        <span className="text-sm text-muted-foreground">1080 × 1920 PNG</span>
      )}
    </section>
  );
}

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className={back ? "rotate-180" : ""}
    >
      <path d="M1 8h13M8 2l6 6-6 6" />
    </svg>
  );
}
