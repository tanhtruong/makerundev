import { createFileRoute } from "@tanstack/react-router";

import { StudioPage } from "@/features/studio/components/studio-page";

export const Route = createFileRoute("/studio")({
  validateSearch: (search: Record<string, unknown>): { run?: number } =>
    typeof search.run === "number" && Number.isSafeInteger(search.run) && search.run > 0 ? { run: search.run } : {},
  component: StudioRoute,
});

function StudioRoute() {
  return <StudioPage selected={Route.useSearch().run} />;
}
