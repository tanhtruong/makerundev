import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";

import { useGarminHealthStatus } from "@/lib/api/endpoints/garmin/garmin.gen";
import { getGetHealthTrendsQueryKey } from "@/lib/api/endpoints/health/health.gen";
import { getGetTrainingLoadQueryKey } from "@/lib/api/endpoints/training-load/training-load.gen";
import { PAGE_WIDTH } from "@/components/layouts/page-width";

const FOCUS = "focus-visible:outline-tartan-foreground";
const ITEM = `relative border-b-2 border-transparent py-1 font-medium max-md:font-semibold whitespace-nowrap hover:border-tartan-foreground/60 data-[status=active]:border-tartan-foreground before:absolute before:inset-x-0 before:-top-1.5 before:-bottom-2 ${FOCUS}`;

export function AppHeader() {
  const cache = useQueryClient();
  const health = useGarminHealthStatus({
    query: { refetchInterval: (query) => (query.state.data?.syncing ? 2000 : false) },
  });
  useEffect(() => {
    if (health.data?.requests) {
      void cache.invalidateQueries({ queryKey: getGetHealthTrendsQueryKey() });
      void cache.invalidateQueries({ queryKey: getGetTrainingLoadQueryKey() });
    }
  }, [health.data?.requests, health.data?.last_sync_at, cache]);
  return (
    <header className="bg-tartan text-tartan-foreground">
      <div
        className={`${PAGE_WIDTH} flex flex-col gap-x-4 gap-y-1 py-2.5 sm:h-14 sm:flex-row sm:items-center sm:py-0 md:gap-x-8`}
      >
        <Link to="/" className={`shrink-0 font-condensed text-xl font-bold tracking-wide ${FOCUS}`}>
          makerundev
        </Link>
        <nav
          aria-label="Main"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semi-condensed text-sm sm:gap-x-3 md:gap-x-5 md:font-sans md:text-base lg:gap-x-6"
        >
          <Link
            to="/"
            className={ITEM}
            activeOptions={{ exact: true, includeSearch: false }}
            activeProps={{ "aria-current": "page" }}
          >
            Activities
          </Link>
          <Link
            to="/load"
            className={ITEM}
            activeOptions={{ includeSearch: false }}
            activeProps={{ "aria-current": "page" }}
          >
            <span aria-hidden="true" className="sm:hidden">
              Load
            </span>
            <span className="max-sm:sr-only">Training load</span>
          </Link>
          <Link
            to="/trends"
            className={ITEM}
            activeOptions={{ includeSearch: false }}
            activeProps={{ "aria-current": "page" }}
          >
            Trends
          </Link>
          {health.data?.available && (
            <Link
              to="/health"
              className={ITEM}
              activeOptions={{ includeSearch: false }}
              activeProps={{ "aria-current": "page" }}
            >
              Health
            </Link>
          )}
          <Link to="/strava" className={ITEM} activeProps={{ "aria-current": "page" }}>
            Strava
          </Link>
          <Link to="/garmin" className={ITEM} activeProps={{ "aria-current": "page" }}>
            Garmin
          </Link>
          <Link to="/settings" className={ITEM} activeProps={{ "aria-current": "page" }}>
            Settings
          </Link>
        </nav>
      </div>
      <div className="h-[3px] bg-tartan-foreground" />
      <div className="h-1.5 bg-tartan" />
    </header>
  );
}
