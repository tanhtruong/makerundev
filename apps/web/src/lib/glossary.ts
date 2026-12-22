export const TERMS = [
  "Garmin sleep",
  "Garmin overnight HRV",
  "Garmin resting heart rate",
  "Garmin Body Battery high",
  "Garmin Body Battery low",
  "Garmin average stress",
  "Garmin VO2 max",
  "Garmin weight",
  "Recent baseline",
  "Distance",
  "Moving time",
  "Pool length",
  "Swim time",
  "Swim pace",
  "Stroke count",
  "Elapsed time",
  "Pace",
  "Speed",
  "Pace chart",
  "Speed chart",
  "Grade-adjusted pace",
  "Average power",
  "Estimated power",
  "Average heart rate",
  "Aerobic decoupling",
  "Climb",
  "Descent",
  "Average cadence",
  "Maximum cadence",
  "Maximum power",
  "Average temperature",
  "Average vertical ratio",
  "Average ground contact balance",
  "Average respiration rate",
  "Temperature",
  "Heart rate",
  "Max heart rate",
  "Resting heart rate",
  "Threshold heart rate",
  "Body mass",
  "Heart-rate zone",
  "Elevation",
  "Power",
  "Cadence",
  "Vertical ratio",
  "Ground contact balance",
  "Respiration rate",
  "Form power",
  "Air power",
  "Leg spring stiffness",
  "Humidity",
  "Ground contact time",
  "Vertical oscillation",
  "Step length",
  "TRIMP",
  "Aerobic training effect",
  "Anaerobic training effect",
  "Exercise load",
  "Calories",
  "Workout",
  "Lap",
  "Elapsed pace",
  "Elapsed speed",
  "Best effort",
  "Time in zone",
  "Fitness",
  "Fatigue",
  "Form",
  "VDOT",
  "Critical speed",
  "D′",
] as const;

export type Term = (typeof TERMS)[number];

export const ESTIMATES: ReadonlySet<Term> = new Set<Term>([
  "Grade-adjusted pace",
  "VDOT",
  "Garmin VO2 max",
  "Critical speed",
  "D′",
  "Form power",
  "Leg spring stiffness",
]);

const ENTRY = /^\*\*([^*]+)\*\*(?: \([^)]*\))? - (.*)$/;

export function parseGlossary(markdown: string): Map<string, string> {
  const entries = new Map<string, string>();
  const lines = markdown.split("\n");
  let fenced = false;
  for (const [index, line] of lines.entries()) {
    if (line.startsWith("```")) fenced = !fenced;
    const match = fenced ? null : ENTRY.exec(line);
    if (!match?.[1] || match[2] === undefined) continue;
    const paragraph = [match[2]];
    for (const next of lines.slice(index + 1)) {
      if (next.trim() === "" || next.startsWith("```")) break;
      paragraph.push(next);
    }
    entries.set(match[1], paragraph.join(" "));
  }
  return entries;
}

export function definitions(markdown: string): Record<Term, string> {
  const entries = parseGlossary(markdown);
  const missing = TERMS.filter((term) => !entries.has(term));
  if (missing.length > 0) {
    throw new Error(`The glossary has no entry for ${missing.join(", ")}`);
  }
  return Object.fromEntries(TERMS.map((term) => [term, entries.get(term)])) as Record<Term, string>;
}

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "emphasis"; text: string }
  | { kind: "code"; text: string };

const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|\*([^*]+)\*|`([^`]+)`/g;

export function inlineMarkdown(text: string): Inline[] {
  const parts: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) parts.push({ kind: "text", text: text.slice(last, match.index) });
    const [whole, linkText, href, emphasis, code] = match;
    if (linkText !== undefined && href !== undefined) parts.push({ kind: "link", text: linkText, href });
    else if (emphasis !== undefined) parts.push({ kind: "emphasis", text: emphasis });
    else if (code !== undefined) parts.push({ kind: "code", text: code });
    last = match.index + whole.length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}
