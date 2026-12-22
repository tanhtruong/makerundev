import { createFileRoute } from "@tanstack/react-router";

import { ActivityTrends } from "@/features/activities/components/activity-trends";
import { parseListSearch, type ListSearch } from "@/features/activities/utils/list-search";
import { parseFigure } from "@/features/activities/utils/trend-figures";
import type { ActivityTrendFigure } from "@/lib/api/model/activity-trend-figure.gen";

export const Route = createFileRoute("/trends")({
  validateSearch: (search: Record<string, unknown>): ListSearch & { figure?: ActivityTrendFigure } => ({
    ...parseListSearch(search),
    figure: parseFigure(search.figure),
  }),
  component: TrendsPage,
});

function TrendsPage() {
  const { figure = "distance_m", ...search } = Route.useSearch();
  return <ActivityTrends figure={figure} search={search} />;
}
