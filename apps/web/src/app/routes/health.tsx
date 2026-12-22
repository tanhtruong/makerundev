import { createFileRoute } from "@tanstack/react-router";

import { HealthPage } from "@/features/health/components/health-page";
import { DEFAULT_RANGE, daySearch } from "@/lib/day-ranges";

export const Route = createFileRoute("/health")({
  validateSearch: daySearch,
  component: HealthRoute,
});

function HealthRoute() {
  const { days = DEFAULT_RANGE } = Route.useSearch();
  return <HealthPage range={days} />;
}
