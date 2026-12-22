import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

import { useGetActivitySelection } from "@/lib/api/endpoints/activities/activities.gen";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";

const FROM = "/activities/$activityId";

export function useSelection(activity: ActivityDetail) {
  const navigate = useNavigate({ from: FROM });
  const { start_s, end_s, axis } = useSearch({ from: FROM });
  const active = start_s !== undefined && end_s !== undefined;
  const query = useGetActivitySelection(
    activity.id,
    { start_s: start_s ?? 0, end_s: end_s ?? 0, axis },
    { query: { enabled: active, retry: false, gcTime: 0 } },
  );
  const select = useCallback(
    (start?: number, end?: number) => {
      void navigate({ search: (previous) => ({ ...previous, start_s: start, end_s: end }), resetScroll: false });
    },
    [navigate],
  );
  const view = query.data;
  return { select, active, error: query.isError, view };
}
