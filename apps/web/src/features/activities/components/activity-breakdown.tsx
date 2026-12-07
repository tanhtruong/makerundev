import type { ReactNode } from "react";

import { ColumnLabel } from "@/components/column-label";
import { MetricTerm } from "@/components/metric-term";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import type { Zone } from "@/lib/api/model/zone.gen";
import { distance, distanceName, duration, type Metric, pace, speed, zoneRange, zoneShare } from "@/lib/format";
import type { Term } from "@/lib/glossary";

const NUMBER = "text-right font-semi-condensed font-medium";

export function ActivityBreakdown({ activity }: { activity: ActivityDetail }) {
  const { splits, laps, zones, best_efforts: efforts, shows_speed: showsSpeed } = activity;
  const needsSettings = zones.length === 0 && !activity.settings_set && activity.avg_heart_rate_bpm !== null;
  if (splits.length === 0 && laps.length === 0 && zones.length === 0 && efforts.length === 0 && !needsSettings) {
    return null;
  }

  return (
    <div className="mt-10 flex flex-wrap items-start gap-10">
      {splits.length > 0 && (
        <Section title="Splits">
          <Table>
            <TableHeader>
              <HeaderRow
                columns={[
                  { label: "Split" },
                  { label: "Distance", metric: "distance", term: "Distance" },
                  { label: "Moving time", term: "Moving time" },
                  showsSpeed
                    ? { label: "Moving speed", metric: "speed", term: "Speed" }
                    : { label: "Moving pace", metric: "pace", term: "Pace" },
                ]}
              />
            </TableHeader>
            <TableBody>
              {splits.map((split, index) => (
                <TableRow key={index}>
                  <TableCell className={NUMBER}>{index + 1}</TableCell>
                  <TableCell className={NUMBER}>{distance(split.distance_m)}</TableCell>
                  <TableCell className={NUMBER}>{duration(split.moving_s)}</TableCell>
                  <TableCell className={NUMBER}>
                    {showsSpeed ? speed(split.speed_mps) : pace(split.pace_s_per_km)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
      {laps.length > 0 && (
        <Section title="Laps">
          <Table>
            <TableHeader>
              <HeaderRow
                columns={[
                  { label: "Lap" },
                  { label: "Distance", metric: "distance", term: "Lap" },
                  { label: "Elapsed time", term: "Lap" },
                  showsSpeed
                    ? { label: "Elapsed speed", metric: "speed", term: "Elapsed speed" }
                    : { label: "Elapsed pace", metric: "pace", term: "Elapsed pace" },
                ]}
              />
            </TableHeader>
            <TableBody>
              {laps.map((lap) => (
                <TableRow key={lap.number}>
                  <TableCell className={NUMBER}>{lap.number}</TableCell>
                  <TableCell className={NUMBER}>{distance(lap.distance_m)}</TableCell>
                  <TableCell className={NUMBER}>{duration(lap.elapsed_s)}</TableCell>
                  <TableCell className={NUMBER}>
                    {showsSpeed ? speed(lap.speed_mps) : pace(lap.pace_s_per_km)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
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
                  <div data-testid="zone-bar" className="h-2 bg-foreground" style={{ width: `${zone.share * 100}%` }} />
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
      <h2 className="mb-2 font-condensed text-2xl leading-tight font-bold">{title}</h2>
      {children}
    </section>
  );
}
