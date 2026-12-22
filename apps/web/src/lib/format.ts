import type { Sport } from "@/lib/api/model/sport.gen";

function fixed(value: number, digits: number, shift = 0, factor = 1n): string {
  const [mantissa = "", exponent = "0"] = String(Math.abs(value)).split("e");
  const [whole = "", fraction = ""] = mantissa.split(".");
  const significant = (BigInt(whole + fraction) * factor).toString();
  const keep = significant.length - fraction.length + Number(exponent) + shift + digits;
  let kept = 0n;
  if (keep >= significant.length) {
    kept = BigInt(significant.padEnd(keep, "0"));
  } else if (keep >= 0) {
    kept = BigInt(significant.slice(0, keep) || "0");
    const next = significant.charAt(keep);
    const beyondHalf = /[1-9]/.test(significant.slice(keep + 1));
    if (next > "5" || (next === "5" && (beyondHalf || kept % 2n === 1n))) {
      kept += 1n;
    }
  }
  const text = kept.toString().padStart(digits + 1, "0");
  const figure = digits ? `${text.slice(0, -digits)}.${text.slice(-digits)}` : text;
  return value < 0 && kept !== 0n ? `-${figure}` : figure;
}

function signedFixed(value: number, digits: number): string {
  const figure = fixed(value, digits);
  return Number(figure) > 0 ? `+${figure}` : figure;
}

export type Metric =
  | "distance"
  | "duration"
  | "swim_pace"
  | "pace"
  | "speed"
  | "hrv"
  | "health_score"
  | "vo2_max"
  | "weight"
  | "heart_rate"
  | "metres"
  | "trimp"
  | "training_load"
  | "form"
  | "decoupling"
  | "power"
  | "power_per_kg"
  | "ground_contact"
  | "vertical_oscillation"
  | "step_length"
  | "vertical_ratio"
  | "ground_contact_balance"
  | "respiration_rate"
  | "leg_spring_stiffness"
  | "humidity"
  | "temperature"
  | "cadence"
  | "cycling_cadence"
  | "training_effect"
  | "exercise_load"
  | "calories"
  | "vdot"
  | "zone_share"
  | "distance_name"
  | "zone_range"
  | "sport";

export const UNITS: Record<Metric, string | null> = {
  distance: "km",
  duration: null,
  swim_pace: "min/100 m",
  pace: "min/km",
  speed: "km/h",
  hrv: "ms",
  health_score: null,
  vo2_max: "mL/kg/min",
  weight: "kg",
  heart_rate: "bpm",
  metres: "m",
  trimp: null,
  training_load: "TRIMP/day",
  form: "TRIMP/day",
  decoupling: "%",
  power: "W",
  power_per_kg: "W/kg",
  ground_contact: "ms",
  vertical_oscillation: "cm",
  step_length: "m",
  vertical_ratio: "%",
  ground_contact_balance: "%",
  respiration_rate: "breaths/min",
  leg_spring_stiffness: "kN/m",
  humidity: "%",
  temperature: "°C",
  cadence: "steps/min",
  cycling_cadence: "rpm",
  training_effect: null,
  exercise_load: null,
  calories: "kcal",
  vdot: null,
  zone_share: "%",
  distance_name: null,
  zone_range: null,
  sport: null,
};

const SUFFIXES: Record<Metric, string> = {
  distance: " km",
  duration: "",
  swim_pace: " /100 m",
  pace: " /km",
  speed: " km/h",
  hrv: " ms",
  health_score: "",
  vo2_max: " mL/kg/min",
  weight: " kg",
  heart_rate: " bpm",
  metres: " m",
  trimp: "",
  training_load: "",
  form: "",
  decoupling: "%",
  power: " W",
  power_per_kg: " W/kg",
  ground_contact: " ms",
  vertical_oscillation: " cm",
  step_length: " m",
  vertical_ratio: "%",
  ground_contact_balance: "%",
  respiration_rate: " breaths/min",
  leg_spring_stiffness: " kN/m",
  humidity: "%",
  temperature: " °C",
  cadence: " steps/min",
  cycling_cadence: " rpm",
  training_effect: "",
  exercise_load: "",
  calories: " kcal",
  vdot: "",
  zone_share: "%",
  distance_name: "",
  zone_range: "",
  sport: "",
};

const MISSING = "-";

export function withUnit(metric: Metric, figure: string): string {
  return figure === MISSING ? MISSING : `${figure}${SUFFIXES[metric]}`;
}

function orMissing(value: number | null, show: (value: number) => string): string {
  return value === null ? MISSING : show(value);
}

export function distance(metres: number | null): string {
  return orMissing(metres, (value) => fixed(value, 2, -3));
}

export function duration(seconds: number | null): string {
  return orMissing(seconds, (value) => {
    const total = Number(fixed(value, 0));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const mm = String(minutes).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    return hours ? `${String(hours)}:${mm}:${ss}` : `${String(minutes)}:${ss}`;
  });
}

export function pace(secondsPerKm: number | null): string {
  return duration(secondsPerKm);
}

export function speed(metresPerSecond: number | null): string {
  return orMissing(metresPerSecond, (value) => fixed(value, 1, -1, 36n));
}

export function heartRate(bpm: number | null): string {
  return orMissing(bpm, (value) => fixed(value, 0));
}

export function metres(value: number | null): string {
  return orMissing(value, (shown) => fixed(shown, 0));
}

export function trimp(value: number | null): string {
  return orMissing(value, (shown) => fixed(shown, 0));
}

export function trainingLoad(value: number): string {
  return fixed(value, 0);
}

export function signed(value: number): string {
  return signedFixed(value, 0);
}

export function form(fitness: number, fatigue: number): string {
  return signed(Number(fixed(fitness, 0)) - Number(fixed(fatigue, 0)));
}

export function decoupling(percent: number | null): string {
  return orMissing(percent, (value) => signedFixed(value, 1));
}

export function power(watts: number | null): string {
  return orMissing(watts, (value) => fixed(value, 0));
}

export function powerPerKg(wattsPerKg: number | null): string {
  return orMissing(wattsPerKg, (value) => fixed(value, 2));
}

export function groundContact(milliseconds: number | null): string {
  return orMissing(milliseconds, (value) => fixed(value, 0));
}

export function verticalOscillation(millimetres: number | null): string {
  return orMissing(millimetres, (value) => fixed(value, 1, -1));
}

export function stepLength(value: number | null): string {
  return orMissing(value, (shown) => fixed(shown, 2));
}

function oneDecimal(value: number | null): string {
  return orMissing(value, (shown) => fixed(shown, 1));
}

export const verticalRatio = oneDecimal;
export const groundContactBalance = oneDecimal;
export const respirationRate = oneDecimal;
export const vdot = oneDecimal;
export const legSpringStiffness = oneDecimal;
export const humidity = wholeNumber;
export const temperature = oneDecimal;
export const trainingEffect = oneDecimal;

function wholeNumber(value: number | null): string {
  return orMissing(value, (shown) => fixed(shown, 0));
}

export const hrv = wholeNumber;
export const healthScore = wholeNumber;
export const vo2Max = oneDecimal;
export const weight = oneDecimal;
export const exerciseLoad = wholeNumber;
export const calories = wholeNumber;
export const cadence = wholeNumber;
export const cyclingCadence = wholeNumber;

export function zoneShare(share: number): string {
  return fixed(share, 0, 2);
}

const METRES_PER_MILE = 1609.344;
const NAMED_DISTANCES_M = new Map([
  [21097.5, "Half marathon"],
  [42195, "Marathon"],
]);

function sixSignificantDigits(value: number): string {
  return String(Number(value.toPrecision(6)));
}

export function distanceName(metres: number): string {
  const named = NAMED_DISTANCES_M.get(metres);
  if (named) {
    return named;
  }
  const miles = Number(fixed(metres / METRES_PER_MILE, 6));
  if (miles >= 1 && Number.isInteger(miles)) {
    return miles === 1 ? "1 mile" : `${sixSignificantDigits(miles)} miles`;
  }
  return metres < 1000 ? `${sixSignificantDigits(metres)} m` : `${sixSignificantDigits(metres / 1000)} km`;
}

export function activityCount(count: number): string {
  return `${count} ${count === 1 ? "activity" : "activities"}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "numeric", year: "numeric" };
const TIME: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
const days = new Map<string, Intl.DateTimeFormat>();
const times = new Map<string, Intl.DateTimeFormat>();

function inZone(formatters: Map<string, Intl.DateTimeFormat>, options: Intl.DateTimeFormatOptions, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function monthName(month: number): string {
  return MONTHS[month] ?? "";
}

function dayIn(date: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    inZone(days, DAY, timeZone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${Number(parts.day)} ${monthName(Number(parts.month) - 1)} ${parts.year}`;
}

export function localDay(iso: string, timeZone: string | null): string {
  return dayIn(new Date(iso), timeZone ?? "UTC");
}

export function localTime(iso: string, timeZone: string | null): string {
  const time = inZone(times, TIME, timeZone ?? "UTC").format(new Date(iso));
  return timeZone === null ? `${time} UTC` : time;
}

export function calendarDay(isoDate: string): string {
  return dayIn(new Date(`${isoDate}T00:00:00Z`), "UTC");
}

export function zoneRange(lowBpm: number | null, highBpm: number | null): string {
  if (lowBpm === null && highBpm !== null) {
    return `up to ${highBpm} bpm`;
  }
  if (highBpm === null && lowBpm !== null) {
    return `${lowBpm} bpm and up`;
  }
  return `${lowBpm ?? "-"}-${highBpm ?? "-"} bpm`;
}

const SPORTS: Record<Sport, string> = {
  running: "Run",
  trail_running: "Trail run",
  treadmill_running: "Treadmill",
  walking: "Walk",
  hiking: "Hike",
  cycling: "Ride",
  swimming: "Swim",
  other: "Other",
};

export function sport(value: Sport): string {
  return SPORTS[value];
}
