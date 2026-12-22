import { useState } from "react";

import { MetricTerm } from "@/components/metric-term";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PoolSwim } from "@/lib/api/model/pool-swim.gen";
import { distanceName, duration, UNITS } from "@/lib/format";

const PREVIEW = 10;

function strokeName(stroke: string | null) {
  return stroke ? stroke.charAt(0).toUpperCase() + stroke.slice(1).replaceAll("_", " ") : "-";
}

export function PoolLengths({ swim }: { swim: PoolSwim }) {
  const [expanded, setExpanded] = useState(false);
  const lengths = expanded ? swim.lengths : swim.lengths.slice(0, PREVIEW);
  let number = 0;
  return (
    <section aria-label="Pool lengths" className="mt-10 max-w-3xl">
      <h2 className="mb-2 font-condensed text-2xl leading-tight font-bold">
        Pool lengths
        <span className="ml-3 font-sans text-base font-normal text-muted-foreground">
          {swim.active_lengths}
          {swim.pool_length_m !== null && <> × {distanceName(swim.pool_length_m)}</>}
        </span>
      </h2>
      <Table className="max-sm:[&_td]:px-1 max-sm:[&_th]:px-1">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>
              <MetricTerm term="Pool length">Length</MetricTerm>
            </TableHead>
            <TableHead>Stroke</TableHead>
            <TableHead className="text-right">
              <MetricTerm term="Swim time">Time</MetricTerm>
            </TableHead>
            <TableHead className="text-right">
              <MetricTerm term="Swim pace">Pace</MetricTerm>{" "}
              <span className="block normal-case sm:inline">({UNITS.swim_pace})</span>
            </TableHead>
            <TableHead className="text-right">
              <MetricTerm term="Stroke count">Strokes</MetricTerm>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="font-semi-condensed font-medium">
          {lengths.map((length, index) => (
            <TableRow key={index} className={length.is_rest ? "bg-muted text-muted-foreground" : undefined}>
              <TableCell>{length.is_rest ? "-" : ++number}</TableCell>
              <TableCell>{length.is_rest ? "Rest" : strokeName(length.stroke)}</TableCell>
              <TableCell className="text-right">{duration(length.duration_s)}</TableCell>
              <TableCell className="text-right">{duration(length.pace_s_per_100m)}</TableCell>
              <TableCell className="text-right">{length.stroke_count ?? "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {swim.lengths.length > PREVIEW && (
        <Button
          className="mt-3"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          {expanded ? "Show fewer lengths" : "Show all lengths"}
        </Button>
      )}
    </section>
  );
}
