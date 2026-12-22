import { Fragment } from "react";

import { MetricTerm } from "@/components/metric-term";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { LapIntensity } from "@/lib/api/model/lap-intensity.gen";
import type { WorkoutPlan } from "@/lib/api/model/workout-plan.gen";
import type { PlannedStep } from "@/lib/api/model/planned-step.gen";
import type { TargetRanges } from "@/lib/api/model/target-ranges.gen";
import { cadence, cyclingCadence, distance, duration, heartRate, pace, power, speed, withUnit } from "@/lib/format";

const INTENSITY: Record<LapIntensity, string> = {
  warmup: "Warm up",
  active: "Work",
  rest: "Rest",
  recovery: "Recovery",
  cooldown: "Cool down",
  other: "Other",
};

function targetRange(target: TargetRanges | null, showsSpeed: boolean): string {
  if (!target) return "-";
  const {
    speed_mps: s,
    pace_s_per_km: p,
    heart_rate_bpm: hr,
    power_w: watts,
    cadence_spm: steps,
    cadence_rpm: rpm,
  } = target;
  if (s && showsSpeed) return withUnit("speed", [speed(s.low), speed(s.high)].join("-"));
  if (p) return withUnit("pace", [pace(p.low), pace(p.high)].join("-"));
  if (hr) return withUnit("heart_rate", [heartRate(hr.low), heartRate(hr.high)].join("-"));
  if (watts) return withUnit("power", [power(watts.low), power(watts.high)].join("-"));
  if (steps) return withUnit("cadence", [cadence(steps.low), cadence(steps.high)].join("-"));
  if (rpm) return withUnit("cycling_cadence", [cyclingCadence(rpm.low), cyclingCadence(rpm.high)].join("-"));
  return "-";
}

function endCondition(step: PlannedStep): string {
  if (step.distance_m !== null) return withUnit("distance", distance(step.distance_m));
  if (step.duration_s !== null) return duration(step.duration_s);
  return step.open_end ? "Lap button" : "-";
}

function Steps({ steps, showsSpeed, depth = 0 }: { steps: PlannedStep[]; showsSpeed: boolean; depth?: number }) {
  return steps.map((step, index) => {
    const indent = { paddingInlineStart: 10 + depth * 16 };
    if (step.repeat_count !== null) {
      return (
        <Fragment key={index}>
          <TableRow className="bg-muted">
            <TableCell colSpan={3} className="font-semibold" style={indent}>
              Repeat {step.repeat_count} {step.repeat_count === 1 ? "time" : "times"}
            </TableCell>
          </TableRow>
          <Steps steps={step.steps} showsSpeed={showsSpeed} depth={depth + 1} />
        </Fragment>
      );
    }
    return (
      <TableRow key={index}>
        <TableCell style={indent}>{step.intensity ? INTENSITY[step.intensity] : "-"}</TableCell>
        <TableCell className="text-right font-semi-condensed font-medium">{endCondition(step)}</TableCell>
        <TableCell className="text-right font-semi-condensed font-medium">
          {targetRange(step.target, showsSpeed)}
        </TableCell>
      </TableRow>
    );
  });
}

export function WorkoutTable({ workout, showsSpeed }: { workout: WorkoutPlan; showsSpeed: boolean }) {
  return (
    <section aria-label="Workout" className="mt-10 max-w-3xl">
      <h2 className="mb-2 font-condensed text-2xl leading-tight font-bold wrap-anywhere">
        Workout
        {workout.name && (
          <span className="ml-3 font-sans text-base font-normal text-muted-foreground">{workout.name}</span>
        )}
      </h2>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Step</TableHead>
            <TableHead className="text-right">
              <MetricTerm term="Workout">Duration</MetricTerm>
            </TableHead>
            <TableHead className="text-right">
              <MetricTerm term="Workout">Target</MetricTerm>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <Steps steps={workout.steps} showsSpeed={showsSpeed} />
        </TableBody>
      </Table>
    </section>
  );
}
