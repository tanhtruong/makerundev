import { createFileRoute, redirect } from "@tanstack/react-router";

import { parseListSearch } from "@/features/activities/utils/list-search";
import { DashboardPage, type DashboardSearch } from "@/features/dashboard/components/dashboard-page";
import { day } from "@/lib/calendar";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): DashboardSearch => {
    const week = day(search.week);
    return {
      week: week && week >= "0002-01-01" ? week : undefined,
      scope: search.scope === "all" ? "all" : undefined,
    };
  },
  beforeLoad: ({ location }) => {
    const search = parseListSearch(location.search);
    if (Object.keys(search).some((key) => Object.hasOwn(location.search, key))) {
      return redirect({ to: "/activities", search, replace: true });
    }
  },
  component: Home,
});

function Home() {
  return <DashboardPage search={Route.useSearch()} />;
}
