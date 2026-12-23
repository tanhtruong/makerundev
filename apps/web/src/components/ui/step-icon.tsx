export function StepIcon({ previous = false }: { previous?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className={previous ? "rotate-180" : ""}
    >
      <path d="m7 4 6 6-6 6" />
    </svg>
  );
}
