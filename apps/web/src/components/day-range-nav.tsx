import { Link } from "@tanstack/react-router";

import { LOAD_RANGES, type LoadRange, rangeLabel } from "@/lib/day-ranges";

export function DayRangeNav({ range, to }: { range: LoadRange; to: "/load" | "/health" }) {
  return (
    <nav aria-label="Range" className="mb-6 flex flex-wrap gap-x-5 gap-y-1">
      {LOAD_RANGES.map((option) => (
        <Link
          key={option}
          to={to}
          search={{ days: option }}
          aria-current={option === range ? "page" : undefined}
          className="border-b-2 border-transparent py-1 font-medium whitespace-nowrap text-muted-foreground hover:border-rule/40 hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary"
        >
          {rangeLabel(option)}
        </Link>
      ))}
    </nav>
  );
}
