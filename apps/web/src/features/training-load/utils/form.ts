import { roundHalfEven, signed } from "@/lib/format";

export function shownForm({ fitness, fatigue }: { fitness: number; fatigue: number }): string {
  return signed(roundHalfEven(fitness) - roundHalfEven(fatigue));
}
