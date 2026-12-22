import { createFileRoute } from "@tanstack/react-router";

import { TrainingLoad } from "@/features/training-load/components/training-load";
import { DEFAULT_RANGE, daySearch } from "@/lib/day-ranges";

export const Route = createFileRoute("/load")({
  validateSearch: daySearch,
  component: TrainingLoadPage,
});

function TrainingLoadPage() {
  const { days = DEFAULT_RANGE } = Route.useSearch();
  return <TrainingLoad range={days} />;
}
