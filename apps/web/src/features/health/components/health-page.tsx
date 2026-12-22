import { keepPreviousData } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { DayRangeNav } from "@/components/day-range-nav";
import { HealthCharts } from "@/components/health-charts";
import { Page, PageHeading } from "@/components/layouts/page";
import { LoadError } from "@/components/load-error";
import { useChartCursor } from "@/hooks/use-chart-cursor";
import { useGetHealthTrends } from "@/lib/api/endpoints/health/health.gen";
import type { HealthTrends } from "@/lib/api/model/health-trends.gen";
import { apiDays, type LoadRange } from "@/lib/day-ranges";

export function HealthPage({ range }: { range: LoadRange }) {
  const query = useGetHealthTrends({ days: apiDays(range) }, { query: { placeholderData: keepPreviousData } });
  return (
    <Page>
      <PageHeading>Health</PageHeading>
      {query.isPending ? (
        <div className="space-y-3 border-t border-rule pt-3" aria-busy="true" aria-label="Loading health">
          {Array.from({ length: 8 }, (_, row) => (
            <div key={row} className="h-8 bg-muted" />
          ))}
        </div>
      ) : query.isError ? (
        <LoadError
          onRetry={() => {
            void query.refetch();
          }}
        >
          Daily readings could not be loaded.
        </LoadError>
      ) : !query.data.dates.length ? (
        <p className="border-y border-border py-6">
          No daily readings yet.{" "}
          <Link className="underline" to="/garmin">
            Sync health on the Garmin page
          </Link>{" "}
          to import your history.
        </p>
      ) : (
        <>
          <DayRangeNav range={range} to="/health" />
          <section
            aria-label="Health trends"
            aria-busy={query.isPlaceholderData}
            className="transition-opacity duration-150 aria-busy:opacity-60"
          >
            {query.data.series.length ? (
              <Charts key={query.data.dates[0]} data={query.data} />
            ) : (
              <p className="border-y border-border py-6">
                No readings in this range.{" "}
                <Link className="underline" to="/health" search={{ days: "all" }}>
                  See all days
                </Link>
              </p>
            )}
          </section>
        </>
      )}
    </Page>
  );
}

function Charts({ data }: { data: HealthTrends }) {
  const cursor = useChartCursor(data.dates.length);
  return <HealthCharts data={data} cursor={cursor} />;
}
