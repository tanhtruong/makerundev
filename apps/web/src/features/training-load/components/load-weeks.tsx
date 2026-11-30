import { ColumnUnit } from "@/components/column-label";
import { MetricTerm } from "@/components/metric-term";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionHeading } from "@/features/training-load/components/figures";
import { shownForm } from "@/features/training-load/utils/form";
import type { LoadWeek } from "@/lib/api/model/load-week.gen";
import { calendarDay, trainingLoad, trimp } from "@/lib/format";

const NUMBER = "text-right font-semi-condensed font-medium";
const OVER_TWO_ROWS = "align-bottom pb-3";

export function LoadWeeks({ weeks }: { weeks: LoadWeek[] }) {
  return (
    <section aria-labelledby="weeks-heading" className="mt-12 max-w-3xl">
      <SectionHeading id="weeks-heading">By week</SectionHeading>
      <Table aria-labelledby="weeks-heading">
        <TableHeader>
          <TableRow className="border-b-0 hover:bg-transparent">
            <TableHead rowSpan={2} scope="col" className={OVER_TWO_ROWS}>
              Week ending
            </TableHead>
            <TableHead rowSpan={2} scope="col" className={`${NUMBER} ${OVER_TWO_ROWS}`}>
              <MetricTerm term="TRIMP" />
            </TableHead>
            <TableHead colSpan={3} scope="colgroup" className="h-auto pt-2 text-center">
              <div className="border-b border-border pb-1">
                <ColumnUnit metric="training_load" />
              </div>
            </TableHead>
          </TableRow>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className={NUMBER}>
              <MetricTerm term="Fitness" />
            </TableHead>
            <TableHead scope="col" className={NUMBER}>
              <MetricTerm term="Fatigue" />
            </TableHead>
            <TableHead scope="col" className={NUMBER}>
              <MetricTerm term="Form" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {weeks.map((week) => (
            <TableRow key={week.week_ending}>
              <TableCell>{calendarDay(week.week_ending)}</TableCell>
              <TableCell className={NUMBER}>{trimp(week.trimp)}</TableCell>
              <TableCell className={NUMBER}>{trainingLoad(week.fitness)}</TableCell>
              <TableCell className={NUMBER}>{trainingLoad(week.fatigue)}</TableCell>
              <TableCell className={NUMBER}>{shownForm(week)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
