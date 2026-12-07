export function RouteCaption() {
  return (
    <>
      <figcaption className="mb-1 type-label">Route</figcaption>
      <ul aria-label="Legend" className="mb-2 flex gap-4 text-sm text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <svg viewBox="0 0 12 12" aria-hidden className="size-3">
            <circle cx={6} cy={6} r={3.5} fill="var(--foreground)" />
          </svg>
          Start
        </li>
        <li className="flex items-center gap-1.5">
          <svg viewBox="0 0 12 12" aria-hidden className="size-3">
            <circle cx={6} cy={6} r={5} fill="var(--background)" stroke="var(--foreground)" strokeWidth={1.5} />
          </svg>
          Finish
        </li>
      </ul>
    </>
  );
}
