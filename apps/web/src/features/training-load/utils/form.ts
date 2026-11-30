import { form } from "@/lib/format";

export function shownForm({ fitness, fatigue }: { fitness: number; fatigue: number }): string {
  return form(fitness, fatigue);
}
