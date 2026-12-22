import { createFileRoute, notFound } from "@tanstack/react-router";

import { ActivityDetail } from "@/features/activities/components/activity-detail";
import { RouteMap } from "@/features/map/components/route-map";
import type { ChartAxis } from "@/lib/api/model/chart-axis.gen";

type ActivitySearch = { axis?: ChartAxis; start_s?: number; end_s?: number };

function range(search: Record<string, unknown>) {
  const { start_s, end_s } = search;
  return typeof start_s === "number" &&
    typeof end_s === "number" &&
    Number.isFinite(end_s) &&
    start_s >= 0 &&
    end_s > start_s
    ? { start_s, end_s }
    : {};
}

export const Route = createFileRoute("/activities/$activityId")({
  validateSearch: (search: Record<string, unknown>): ActivitySearch => ({
    ...range(search),
    axis: search.axis === "time" || search.axis === "elapsed" ? search.axis : undefined,
  }),
  params: {
    parse: ({ activityId }) => {
      if (!/^[1-9]\d{0,15}$/.test(activityId)) {
        throw notFound();
      }
      return { activityId: Number(activityId) };
    },
    stringify: ({ activityId }) => ({ activityId: String(activityId) }),
  },
  component: ActivityPage,
});

function ActivityPage() {
  const { activityId } = Route.useParams();
  return (
    <ActivityDetail
      activityId={activityId}
      axis={Route.useSearch().axis}
      route={(points, shape) => <RouteMap points={points} fallback={shape} />}
    />
  );
}
