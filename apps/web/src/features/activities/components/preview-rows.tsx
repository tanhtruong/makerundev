import { useState } from "react";

import { MetricTerm } from "@/components/metric-term";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActivityDetail } from "@/lib/api/model/activity-detail.gen";
import { distance, distanceName, duration, heartRate, metres, pace, speed, UNITS } from "@/lib/format";

const TABS = { splits: "Splits", laps: "Laps", best_efforts: "Best efforts" };

export function PreviewRows({ activity }: { activity: ActivityDetail }) {
  const [choice, setChoice] = useState<keyof typeof TABS>("splits");
  const tabs = (Object.keys(TABS) as (keyof typeof TABS)[]).filter((key) => activity[key].length);
  const tab = activity[choice].length ? choice : tabs[0];
  if (!tab) return null;
  const splits = tab === "splits";
  const cycling = activity.shows_speed;
  const rows = activity[tab];
  const largest = Math.max(0, ...rows.map((row) => row.speed_mps ?? 0));
  const showHeart = rows.some((row) => "range" in row && row.range?.figures.avg_heart_rate_bpm != null);
  const showClimb = rows.some((row) => "range" in row && row.range?.figures.elevation_gain_m != null);
  const rate = cycling ? "Speed" : "Pace";
  return (
    <div className="mt-[calc(var(--section)*0.55)]">
      <div className="flex flex-wrap gap-x-6 border-b text-sm font-medium">
        {tabs.map((key) => (
          <button
            key={key}
            aria-pressed={tab === key}
            className="border-b-2 border-transparent py-3 text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary"
            onClick={() => {
              setChoice(key);
            }}
          >
            {TABS[key]}
          </button>
        ))}
      </div>
      <section aria-label={TABS[tab]} className="@container">
        <Table className="@max-xl:text-sm [&_td]:text-right [&_th]:text-right @max-xl:[&_th]:py-2 @max-xl:[&_th]:text-xs @max-xl:[&_tr>*]:px-1 [&_tr>:first-child]:text-left">
          <TableHeader>
            <TableRow>
              {tab !== "best_efforts" && <TableHead>{splits ? "Split" : "Lap"}</TableHead>}
              <TableHead>
                <MetricTerm term="Distance" /> {tab !== "best_efforts" && <span className="@max-xl:block">(km)</span>}
              </TableHead>
              <TableHead>
                <MetricTerm term={splits ? "Moving time" : "Elapsed time"}>
                  {splits ? "Moving" : "Elapsed"}
                  <span className="@max-xl:block"> time</span>
                </MetricTerm>
              </TableHead>
              <TableHead>
                <MetricTerm term={splits ? rate : cycling ? "Elapsed speed" : "Elapsed pace"}>{rate}</MetricTerm>{" "}
                <span className="@max-xl:block">({cycling ? UNITS.speed : UNITS.pace})</span>
              </TableHead>
              <TableHead className="hidden w-1/4 @2xl:table-cell">
                <span className="sr-only">Relative speed</span>
              </TableHead>
              {showHeart && (
                <TableHead>
                  <MetricTerm term="Average heart rate">Avg HR</MetricTerm> <span className="@max-xl:block">(bpm)</span>
                </TableHead>
              )}
              {showClimb && (
                <TableHead>
                  <MetricTerm term="Climb" /> <span className="@max-xl:block">(m)</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody key={tab}>
            {rows.map((row, index) => {
              const figures = "range" in row ? row.range?.figures : null;
              return (
                <TableRow key={index}>
                  {tab !== "best_efforts" && <TableCell>{"number" in row ? row.number : index + 1}</TableCell>}
                  <TableCell>
                    {tab === "best_efforts" && row.distance_m !== null
                      ? distanceName(row.distance_m)
                      : distance(row.distance_m)}
                  </TableCell>
                  <TableCell>{duration("moving_s" in row ? row.moving_s : row.elapsed_s)}</TableCell>
                  <TableCell>{cycling ? speed(row.speed_mps) : pace(row.pace_s_per_km)}</TableCell>
                  <TableCell className="hidden @2xl:table-cell">
                    <div
                      className="chart-bar h-1.5 rounded-r-sm bg-primary/60"
                      style={{ width: largest > 0 ? `${(100 * (row.speed_mps ?? 0)) / largest}%` : 0 }}
                    />
                  </TableCell>
                  {showHeart && <TableCell>{heartRate(figures?.avg_heart_rate_bpm ?? null)}</TableCell>}
                  {showClimb && <TableCell>{metres(figures?.elevation_gain_m ?? null)}</TableCell>}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
