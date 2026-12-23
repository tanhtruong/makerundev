import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { ColumnLabel } from "@/components/column-label";
import { MetricTerm } from "@/components/metric-term";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { INTENSITY, TRIGGER } from "@/features/activities/utils/lap-labels";
import { rangeColumns } from "@/features/activities/utils/range-figures";
import type { Lap } from "@/lib/api/model/lap.gen";
import type { Split } from "@/lib/api/model/split.gen";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { Zone } from "@/lib/api/model/zone.gen";
import { distance, distanceName, duration, type Metric, pace, speed, zoneRange, zoneShare } from "@/lib/format";
import type { Term } from "@/lib/glossary";

const NUMBER = "text-right font-medium";

export function ActivityBreakdown({ activity }: { activity: ActivityDetail }) {
  const { splits, laps, zones, best_efforts: efforts, shows_speed: showsSpeed } = activity;
  const needsSettings = zones.length === 0 && !activity.settings_set && activity.avg_heart_rate_bpm !== null;
  if (splits.length === 0 && laps.length === 0 && zones.length === 0 && efforts.length === 0 && !needsSettings) {
    return null;
  }

  return (
    <div className="mt-[var(--section)] flex flex-wrap items-start gap-10">
      {splits.length > 0 && <BreakdownTable rows={splits} kind="Split" showsSpeed={showsSpeed} />}
      {laps.length > 0 && <BreakdownTable rows={laps} kind="Lap" showsSpeed={showsSpeed} />}
      {zones.length > 0 && <Zones zones={zones} />}
      {needsSettings && (
        <Section title="Time in zones" wide>
          <p className="max-w-[65ch] text-muted-foreground">
            Set your max and resting heart rate in{" "}
            <a href="/settings" className="text-foreground underline">
              Settings
            </a>{" "}
            to see time in zones and TRIMP.
          </p>
        </Section>
      )}
      {efforts.length > 0 && (
        <Section title="Best efforts">
          <Table>
            <TableHeader>
              <HeaderRow
                columns={[
                  { label: "Distance" },
                  { label: "Elapsed time", term: "Best effort" },
                  showsSpeed
                    ? { label: "Elapsed speed", metric: "speed", term: "Elapsed speed" }
                    : { label: "Elapsed pace", metric: "pace", term: "Elapsed pace" },
                ]}
                first="left"
              />
            </TableHeader>
            <TableBody>
              {efforts.map((effort) => (
                <TableRow key={effort.distance_m}>
                  <TableCell>{distanceName(effort.distance_m)}</TableCell>
                  <TableCell className={NUMBER}>{duration(effort.elapsed_s)}</TableCell>
                  <TableCell className={NUMBER}>
                    {showsSpeed ? speed(effort.speed_mps) : pace(effort.pace_s_per_km)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </div>
  );
}

const TOTALS = new Set(["distance_m", "elapsed_s", "moving_s", "speed_mps", "pace_s_per_km"]);

function BreakdownTable({
  rows,
  kind,
  showsSpeed,
}: {
  rows: Lap[] | Split[];
  kind: "Lap" | "Split";
  showsSpeed: boolean;
}) {
  const split = kind === "Split";
  const basis = split ? "Moving" : "Elapsed";
  const primary: {
    label: string;
    term?: Term;
    metric?: Metric;
    cellClass?: (row: Lap | Split) => string;
    value: (row: Lap | Split) => string | null;
  }[] = [
    {
      label: "Intensity",
      cellClass: (row) =>
        "intensity" in row && row.intensity === "active" ? "text-right font-semibold" : "text-right",
      value: (row) => ("intensity" in row && row.intensity ? INTENSITY[row.intensity] : null),
    },
    {
      label: "Trigger",
      cellClass: () => "text-right",
      value: (row) => ("trigger" in row && row.trigger ? TRIGGER[row.trigger] : null),
    },
    {
      label: "Distance",
      metric: "distance",
      term: split ? "Distance" : "Lap",
      value: (row) => (row.distance_m === null ? null : distance(row.distance_m)),
    },
    {
      label: `${basis} time`,
      term: split ? "Moving time" : "Lap",
      value: (row) =>
        "moving_s" in row ? duration(row.moving_s) : row.elapsed_s === null ? null : duration(row.elapsed_s),
    },
    showsSpeed
      ? {
          label: `${basis} speed`,
          metric: "speed",
          term: split ? "Speed" : "Elapsed speed",
          value: (row) => (row.speed_mps === null ? null : speed(row.speed_mps)),
        }
      : {
          label: `${basis} pace`,
          metric: "pace",
          term: split ? "Pace" : "Elapsed pace",
          value: (row) => (row.pace_s_per_km === null ? null : pace(row.pace_s_per_km)),
        },
  ];
  const columns = primary
    .concat(
      rangeColumns(showsSpeed)
        .filter(({ field }) => !TOTALS.has(field))
        .map((column) => ({
          ...column,
          value: (row: Lap | Split) => {
            const value = row.range?.figures[column.field];
            return value === undefined || value === null ? null : column.format(value);
          },
        })),
    )
    .filter((column) => rows.some((row) => column.value(row) !== null));
  const canSelect = rows.some((row) => row.range !== null);
  return (
    <section aria-label={`${kind}s`} className="w-full min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="section-title">{kind}s</h2>
        {canSelect && <p className="text-sm text-muted-foreground">Select a row to zoom the charts.</p>}
      </div>
      <Table className="[&_th_span.tracking-normal]:block [&_thead_th]:py-2 [&_thead_th]:align-bottom [&_tr>:first-child]:sticky [&_tr>:first-child]:left-0 [&_tr>:first-child]:z-10 [&_tr>:first-child]:bg-background">
        <TableHeader>
          <HeaderRow columns={[{ label: kind }, ...columns]} />
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => {
            const number = "number" in row ? row.number : index + 1;
            const range = row.range;
            return (
              <TableRow
                key={number}
                className={range ? "cursor-pointer focus-within:bg-accent" : undefined}
                onClick={(event) => {
                  if (range && event.target instanceof Element && !event.target.closest("a"))
                    event.currentTarget.querySelector("a")?.click();
                }}
              >
                <TableCell className={NUMBER}>
                  {range ? (
                    <Link
                      from="/activities/$activityId"
                      to="."
                      resetScroll={false}
                      search={(previous) => ({ ...previous, start_s: range.start_s, end_s: range.end_s })}
                      aria-label={`Select ${kind.toLowerCase()} ${number}`}
                      className="underline underline-offset-4"
                    >
                      {number}
                    </Link>
                  ) : (
                    number
                  )}
                </TableCell>
                {columns.map(({ label, value, cellClass }) => (
                  <TableCell key={label} className={cellClass?.(row) ?? NUMBER}>
                    {value(row) ?? "-"}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

function Zones({ zones }: { zones: Zone[] }) {
  return (
    <Section title="Time in zones" wide>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Zone</TableHead>
            <TableHead className="w-full">
              <span className="sr-only">Share</span>
            </TableHead>
            <TableHead className="text-right">
              <MetricTerm term="Time in zone">Time</MetricTerm>
            </TableHead>
            <TableHead className="text-right">
              <ColumnLabel label={<MetricTerm term="Time in zone">Share</MetricTerm>} metric="zone_share" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {zones.map((zone) => (
            <TableRow key={zone.name}>
              <TableCell>
                <div className="font-medium">{zone.name}</div>
                <div className="text-sm text-muted-foreground">{zoneRange(zone.low_bpm, zone.high_bpm)}</div>
              </TableCell>
              <TableCell aria-hidden>
                {zone.share > 0 && (
                  <div
                    data-testid="zone-bar"
                    className="chart-bar h-2 bg-foreground"
                    style={{ width: `${zone.share * 100}%` }}
                  />
                )}
              </TableCell>
              <TableCell className={NUMBER}>{duration(zone.elapsed_s)}</TableCell>
              <TableCell className={NUMBER}>{zoneShare(zone.share)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

function HeaderRow({
  columns,
  first = "right",
}: {
  columns: { label: string; metric?: Metric; term?: Term }[];
  first?: "left" | "right";
}) {
  return (
    <TableRow className="hover:bg-transparent">
      {columns.map(({ label, metric, term }, index) => {
        const text = term ? <MetricTerm term={term}>{label}</MetricTerm> : label;
        return (
          <TableHead key={label} className={index === 0 && first === "left" ? undefined : "text-right"}>
            {metric ? <ColumnLabel label={text} metric={metric} /> : text}
          </TableHead>
        );
      })}
    </TableRow>
  );
}

function Section({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className={wide ? "min-w-0 flex-[2_1_24rem]" : "max-w-md min-w-0 flex-[1_1_auto]"}>
      <h2 className="mb-2 section-title">{title}</h2>
      {children}
    </section>
  );
}
