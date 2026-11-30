import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { ColumnLabel } from "@/components/column-label";
import { MetricInfo } from "@/components/metric-term";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DEFAULT_SORT } from "@/features/activities/utils/list-search";
import { nextSort, type SortKey, sortParts } from "@/features/activities/utils/sorting";
import { sportLabel } from "@/features/activities/utils/sport-label";
import type { ListActivitiesSort } from "@/lib/api/model/list-activities-sort.gen";
import type { ActivitySummary } from "@/lib/api/model/activity-summary.gen";
import { distance, duration, heartRate, localDay, localTime, metres, pace, trimp } from "@/lib/format";
import type { Term } from "@/lib/glossary";

const FROM_MD = "hidden md:table-cell";
const FROM_SM = "hidden sm:table-cell";
const NUMBER = "text-right font-semi-condensed font-medium";
const START_LINE = "relative before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-rule";

export function ActivityTable({
  activities,
  timeZone,
  sort,
}: {
  activities: ActivitySummary[];
  timeZone: string;
  sort: ListActivitiesSort;
}) {
  const header = (key: SortKey, className: string, children: ReactNode, term?: Term, below?: ReactNode) => (
    <SortHeader sortKey={key} current={sort} className={className} term={term} below={below}>
      {children}
    </SortHeader>
  );
  const longest = Math.max(...activities.map((activity) => activity.distance_m));

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {header("start_time", FROM_SM, "Date")}
          <TableHead>Name</TableHead>
          <TableHead className={FROM_MD}>Sport</TableHead>
          {header(
            "distance_m",
            "w-[32%] text-right sm:min-w-40",
            <ColumnLabel label="Distance" metric="distance" />,
            "Distance",
          )}
          {header("moving_s", `${FROM_MD} ${NUMBER}`, "Moving", "Moving time")}
          {header(
            "pace_s_per_km",
            `${NUMBER} max-sm:w-px`,
            <ColumnLabel label="Pace" metric="pace" />,
            "Pace",
            <div className="font-normal whitespace-nowrap sm:hidden">
              <ColumnLabel label="HR" metric="heart_rate" breakable={false} />
            </div>,
          )}
          {header(
            "avg_heart_rate_bpm",
            `${FROM_SM} ${NUMBER}`,
            <ColumnLabel label="Avg HR" metric="heart_rate" />,
            "Average heart rate",
          )}
          {header("elevation_gain_m", `${FROM_MD} ${NUMBER}`, <ColumnLabel label="Climb" metric="metres" />, "Climb")}
          {header("trimp", `${FROM_MD} ${NUMBER}`, "TRIMP", "TRIMP")}
        </TableRow>
      </TableHeader>
      <TableBody>
        {activities.map((activity) => (
          <TableRow key={activity.id}>
            <TableCell className={FROM_SM}>
              <span className="font-semibold">{localDay(activity.start_time, timeZone)}</span>
              <span className="ml-2 text-muted-foreground">{localTime(activity.start_time, timeZone)}</span>
            </TableCell>
            <TableCell className="max-w-44 whitespace-normal sm:max-w-72 sm:truncate sm:whitespace-nowrap">
              <Link
                to="/activities/$activityId"
                params={{ activityId: activity.id }}
                className="line-clamp-2 after:absolute after:inset-0 after:z-10 hover:underline sm:line-clamp-none"
              >
                {activity.name ?? activity.filename}
              </Link>
              <div className="text-sm text-muted-foreground sm:hidden">
                {localDay(activity.start_time, timeZone)} {localTime(activity.start_time, timeZone)}
              </div>
            </TableCell>
            <TableCell className={FROM_MD}>{sportLabel(activity.sport)}</TableCell>
            <TableCell className={START_LINE}>
              <div className="flex flex-col-reverse gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <div className="h-2 w-full sm:min-w-6 sm:flex-1" aria-hidden>
                  <div
                    data-testid="lane"
                    className="h-full bg-lane"
                    style={{ width: `${longest > 0 ? (activity.distance_m / longest) * 100 : 0}%` }}
                  />
                </div>
                <span className={`${NUMBER} sm:w-20`}>{distance(activity.distance_m)}</span>
              </div>
            </TableCell>
            <TableCell className={`${FROM_MD} ${NUMBER}`}>{duration(activity.moving_s)}</TableCell>
            <TableCell className={NUMBER}>
              {pace(activity.pace_s_per_km)}
              {activity.avg_heart_rate_bpm !== null && (
                <div className="text-sm font-normal text-muted-foreground sm:hidden">
                  {heartRate(activity.avg_heart_rate_bpm)}
                </div>
              )}
            </TableCell>
            <TableCell className={`${FROM_SM} ${NUMBER}`}>{heartRate(activity.avg_heart_rate_bpm)}</TableCell>
            <TableCell className={`${FROM_MD} ${NUMBER}`}>{metres(activity.elevation_gain_m)}</TableCell>
            <TableCell className={`${FROM_MD} ${NUMBER}`}>{trimp(activity.trimp)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function SortHeader({
  sortKey,
  current,
  className,
  children,
  term,
  below,
}: {
  sortKey: SortKey;
  current: ListActivitiesSort;
  className: string;
  children: ReactNode;
  term?: Term;
  below?: ReactNode;
}) {
  const { key, direction } = sortParts(current);
  const sorted = key === sortKey;
  const next = nextSort(current, sortKey);
  const right = className.includes("text-right");
  const info = term && <MetricInfo term={term} />;
  const arrow = (
    <span
      aria-hidden
      className={`inline-block w-3 text-center ${right ? "mr-1" : "ml-1"} ${sorted ? "text-foreground" : "invisible"}`}
    >
      {direction === "asc" ? "↑" : "↓"}
    </span>
  );

  return (
    <TableHead
      aria-sort={sorted ? (direction === "asc" ? "ascending" : "descending") : undefined}
      className={className}
    >
      {right && info && (
        <>
          {arrow}
          {info}
        </>
      )}
      <Link
        to="/"
        search={(previous) => ({ ...previous, sort: next === DEFAULT_SORT ? undefined : next, page: undefined })}
        className={`hover:text-foreground hover:underline ${sorted ? "text-foreground" : ""}`}
      >
        {right && !info && arrow}
        {children}
        {!right && arrow}
      </Link>
      {!right && info}
      {below}
    </TableHead>
  );
}
