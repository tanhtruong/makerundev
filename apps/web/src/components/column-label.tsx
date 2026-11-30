import type { ReactNode } from "react";

import { type Metric, UNITS } from "@/lib/format";

export function ColumnUnit({ metric }: { metric: Metric }) {
  const unit = UNITS[metric];
  return unit && <span className="tracking-normal whitespace-nowrap normal-case">({unit})</span>;
}

export function ColumnLabel({
  label,
  metric,
  breakable = true,
}: {
  label: ReactNode;
  metric: Metric;
  breakable?: boolean;
}) {
  if (!UNITS[metric]) {
    return label;
  }
  return (
    <span className={breakable ? "max-sm:whitespace-normal" : undefined}>
      <span className="whitespace-nowrap">{label}</span> <ColumnUnit metric={metric} />
    </span>
  );
}
