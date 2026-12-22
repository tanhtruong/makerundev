import { calendarDay, duration, monthName } from "@/lib/format";

export type Tick = { value: number; label: string };

type Step = { size: number; decimals: number };

const EPSILON = 1e-9;
const CLOCK_STEPS_S = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
const MONTH_STEPS = [1, 3, 6, 12, 24, 60, 120, 240, 600];

function multiples(low: number, high: number, step: number): { first: number; count: number } {
  const first = Math.ceil(low / step - EPSILON);
  const last = Math.floor(high / step + EPSILON);
  return { first, count: Math.max(0, last - first + 1) };
}

function onSteps(low: number, high: number, most: number, steps: Iterable<Step>, label: (value: number) => string) {
  for (const step of steps) {
    const { first, count } = multiples(low, high, step.size);
    if (count <= most) {
      return Array.from({ length: count }, (_, index): Tick => {
        const value = Number(((first + index) * step.size).toFixed(step.decimals)) + 0;
        return { value, label: step.decimals ? value.toFixed(step.decimals) : label(value) };
      });
    }
  }
  return [];
}

function* decimalSteps(span: number, most: number): Generator<Step> {
  for (let exponent = Math.floor(Math.log10(span / most)) - 1; ; exponent++) {
    for (const multiple of [1, 2, 5]) {
      yield { size: multiple * 10 ** exponent, decimals: Math.max(0, -exponent) };
    }
  }
}

export function valueTicks(low: number, high: number, most: number): Tick[] {
  if (!(high > low)) {
    return [];
  }
  return onSteps(low, high, most, decimalSteps(high - low, most), String);
}

const KM_PER_HOUR_PER_MPS = 3.6;

export function speedTicks(lowMps: number, highMps: number, most: number): Tick[] {
  return valueTicks(lowMps * KM_PER_HOUR_PER_MPS, highMps * KM_PER_HOUR_PER_MPS, most).map((tick) => ({
    ...tick,
    value: tick.value / KM_PER_HOUR_PER_MPS,
  }));
}

export function clockTicks(lowSeconds: number, highSeconds: number, most: number): Tick[] {
  const steps = CLOCK_STEPS_S.map((size) => ({ size, decimals: 0 }));
  const ticks = onSteps(lowSeconds, highSeconds, most, steps, duration);
  if (ticks.length || highSeconds - lowSeconds < 3600) return ticks;
  return valueTicks(lowSeconds / 3600, highSeconds / 3600, most).map(({ value }) => ({
    value: value * 3600,
    label: duration(value * 3600),
  }));
}

function monthIndex(isoDate: string): { index: number; day: number } {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return { index: year * 12 + month - 1, day };
}

function monthLabel(index: number, step: number, first: boolean): string {
  const year = Math.floor(index / 12);
  const month = index % 12;
  if (step >= 12) {
    return String(year);
  }
  const name = monthName(month);
  return first || month === 0 ? `${name} ${year}` : name;
}

export function monthTicks(firstDate: string, lastDate: string, most: number): Tick[] {
  const start = monthIndex(firstDate);
  const end = monthIndex(lastDate).index;
  const from = start.day === 1 ? start.index : start.index + 1;
  if (from > end) {
    return [{ value: Date.parse(`${firstDate}T00:00:00Z`), label: calendarDay(firstDate) }];
  }
  const step = MONTH_STEPS.find((size) => multiples(from, end, size).count <= most) ?? MONTH_STEPS.at(-1) ?? 1;
  const { first, count } = multiples(from, end, step);
  return Array.from({ length: count }, (_, position) => {
    const index = (first + position) * step;
    return {
      value: Date.UTC(Math.floor(index / 12), index % 12, 1),
      label: monthLabel(index, step, position === 0),
    };
  });
}

export const VALUE_AXIS_WIDTH = 40;
export const VALUE_TICKS = 5;

export function tickProps(ticks: Tick[]) {
  const labels = new Map(ticks.map((tick) => [tick.value, tick.label]));
  return {
    ticks: ticks.map((tick) => tick.value),
    tickFormatter: (value: number) => labels.get(value) ?? "",
    interval: 0,
    tickLine: false,
    axisLine: false,
  } as const;
}
