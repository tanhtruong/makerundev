import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";

import { isDemo } from "@/lib/demo";
import { useMedia, usePreferences } from "@/hooks/use-preferences";
import { useMotion } from "@/hooks/use-motion";
import { useGarminHealthStatus } from "@/lib/api/endpoints/garmin/garmin.gen";
import { getGetHealthTrendsQueryKey } from "@/lib/api/endpoints/health/health.gen";
import { getGetTrainingLoadQueryKey } from "@/lib/api/endpoints/training-load/training-load.gen";
import { PAGE_WIDTH } from "@/components/layouts/page-width";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Customize } from "@/components/layouts/customize";

const ITEM =
  "inline-flex min-h-11 items-center gap-1 pb-0.5 text-white/85 hover:text-white aria-[current=page]:text-white data-[state=open]:text-white";
const MENU = "block rounded-md px-3 py-2.5 font-medium hover:bg-accent aria-[current=page]:text-primary";
const ACTIVE = { includeSearch: false };

function CurrentPage({ path }: { path: string }) {
  const marker = useRef<HTMLSpanElement>(null);
  const motion = useMotion();
  useLayoutEffect(() => {
    const line = marker.current;
    const nav = line?.parentElement;
    if (!line || !nav) return;
    line.style.transition = motion && line.style.transform ? `transform ${motion.duration}ms ${motion.easing}` : "";
    const align = () => {
      const active = nav.querySelector<HTMLElement>(':scope > [aria-current="page"]');
      line.hidden = !active;
      if (!active) return;
      line.style.transform = `translateX(${active.offsetLeft}px) scaleX(${active.offsetWidth})`;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(nav);
    for (const item of nav.children) if (item !== line) observer.observe(item);
    return () => {
      observer.disconnect();
    };
  }, [path, motion]);
  return (
    <span
      ref={marker}
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-white"
    />
  );
}

export function AppHeader() {
  const { customizing, setCustomizing } = usePreferences();
  const [connections, setConnections] = useState(false);
  const path = useLocation({ select: (location) => location.pathname });
  const small = useMedia("(max-width: 639px)");
  const connected = path === "/garmin" || path === "/strava";
  const cache = useQueryClient();
  const health = useGarminHealthStatus({
    query: { enabled: !isDemo, refetchInterval: (query) => (query.state.data?.syncing ? 2000 : false) },
  });
  useEffect(() => {
    if (health.data?.requests) {
      void cache.invalidateQueries({ queryKey: getGetHealthTrendsQueryKey() });
      void cache.invalidateQueries({ queryKey: getGetTrainingLoadQueryKey() });
    }
  }, [health.data?.requests, health.data?.last_sync_at, cache]);
  return (
    <>
      <header className="bg-shell text-white">
        <div
          className={`${PAGE_WIDTH} flex flex-wrap items-center justify-between gap-x-4 pt-2 lg:min-h-[4.25rem] lg:gap-x-3 lg:pt-0 xl:gap-x-7`}
        >
          <Link to="/" className="text-xl leading-[2.25rem] font-bold tracking-tight sm:text-2xl">
            makerundev
            {isDemo && <span className="block text-xs font-medium tracking-normal text-white/85">Read-only demo</span>}
          </Link>
          <nav
            aria-label="Main"
            className="relative order-last flex w-full justify-between gap-x-1 self-stretch text-[13px] font-medium sm:justify-start sm:gap-x-4 sm:text-sm md:gap-x-6 md:text-[15px] lg:order-none lg:w-auto lg:gap-x-4 lg:text-sm xl:gap-x-6 xl:text-[15px]"
          >
            <Link
              to="/"
              className={ITEM}
              activeOptions={{ ...ACTIVE, exact: true }}
              activeProps={{ "aria-current": "page" }}
            >
              Dashboard
            </Link>
            <Link to="/activities" className={ITEM} activeOptions={ACTIVE} activeProps={{ "aria-current": "page" }}>
              Activities
            </Link>
            <Link to="/load" className={ITEM} activeOptions={ACTIVE} activeProps={{ "aria-current": "page" }}>
              <span aria-hidden="true" className="sm:hidden">
                Load
              </span>
              <span className="max-sm:sr-only">Training load</span>
            </Link>
            <Link to="/trends" className={ITEM} activeOptions={ACTIVE} activeProps={{ "aria-current": "page" }}>
              Trends
            </Link>
            {(!small || isDemo) && (
              <Link to="/studio" className={ITEM} activeOptions={ACTIVE} activeProps={{ "aria-current": "page" }}>
                Studio
              </Link>
            )}
            {!small && health.data?.available && (
              <Link to="/health" className={ITEM} activeOptions={ACTIVE} activeProps={{ "aria-current": "page" }}>
                Health
              </Link>
            )}
            {!isDemo && (
              <Popover open={connections} onOpenChange={setConnections}>
                <PopoverTrigger
                  className={ITEM}
                  aria-current={
                    connected || (small && (path === "/settings" || path === "/health" || path === "/studio"))
                      ? "page"
                      : undefined
                  }
                >
                  {small ? "More" : "Connections"}
                  <svg
                    aria-hidden="true"
                    className="hidden sm:block"
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="m3 6 5 5 5-5" />
                  </svg>
                </PopoverTrigger>
                <PopoverContent aria-label={small ? "More" : "Connections"} className="w-44 p-1.5">
                  {small && (
                    <>
                      <Link
                        to="/studio"
                        className={MENU}
                        onClick={() => {
                          setConnections(false);
                        }}
                      >
                        Studio
                      </Link>
                      {health.data?.available && (
                        <Link
                          to="/health"
                          className={MENU}
                          onClick={() => {
                            setConnections(false);
                          }}
                        >
                          Health
                        </Link>
                      )}
                      <Link
                        to="/settings"
                        className={MENU}
                        onClick={() => {
                          setConnections(false);
                        }}
                      >
                        Settings
                      </Link>
                      <span className="mt-1 block border-t px-3 pt-3 pb-1 text-xs text-muted-foreground">
                        Connections
                      </span>
                    </>
                  )}
                  {(["garmin", "strava"] as const).map((name) => (
                    <Link
                      className={MENU}
                      to={`/${name}`}
                      key={name}
                      onClick={() => {
                        setConnections(false);
                      }}
                    >
                      {name === "garmin" ? "Garmin" : "Strava"}
                    </Link>
                  ))}
                </PopoverContent>
              </Popover>
            )}
            {!small && !isDemo && (
              <Link to="/settings" className={ITEM} activeProps={{ "aria-current": "page" }}>
                Settings
              </Link>
            )}
            <CurrentPage path={path} />
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm font-medium sm:gap-4">
            <button
              type="button"
              className="flex items-center gap-2 rounded-md p-2 hover:bg-white/10 aria-expanded:bg-white/15"
              id="customize-toggle"
              aria-expanded={customizing}
              aria-controls="customize"
              onClick={() => {
                setCustomizing(!customizing);
              }}
            >
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
                <circle cx="8.5" cy="7" r="2.5" />
                <circle cx="15.5" cy="17" r="2.5" />
              </svg>
              <span className="max-sm:sr-only">Customize</span>
            </button>
            {isDemo ? (
              <a
                className="rounded-md bg-white/95 px-3 py-2 text-shell hover:bg-white focus-visible:outline-offset-2"
                href="https://makerun.dev/#install"
              >
                Install
              </a>
            ) : (
              <Link
                to="/activities"
                search={(previous) => ({ ...(path === "/activities" ? previous : {}), upload: 1 })}
                aria-label="Import files"
                className="flex items-center gap-2 rounded-md bg-white/95 px-3 py-2 text-shell hover:bg-white focus-visible:outline-offset-2"
              >
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 16V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4" />
                </svg>
                Import
              </Link>
            )}
          </div>
        </div>
      </header>
      {customizing && path !== "/" && <Customize path={path} />}
    </>
  );
}
