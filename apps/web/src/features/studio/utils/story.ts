import { historyStories, type HistoryGraphic } from "@/features/studio/utils/history";
import type { StudioStory } from "@/lib/api/model/studio-story.gen";
import { distance, duration, metres, pace } from "@/lib/format";

export type View = "Carousel" | "Reel" | "Cover";
export type Art = "GPS watch" | "Runner" | "Pace chart" | "Timer" | "Training chart" | "My photo";
type Graphic = HistoryGraphic | "pace" | "splits" | "reps" | "distance" | "clocks" | "totals" | "kilometre" | "ends";
export interface Scene {
  label: string;
  value: string;
  description: string;
  graphic: Graphic;
  footer: string;
}
export interface Story {
  title: string;
  scope?: string;
  signature?: boolean;
  art: Art;
  headline: string;
  line: string;
  intro: string;
  slides: [Scene, Scene, Scene];
  caption: string;
}
export interface Draft extends Story {
  run: StudioStory;
  photo?: HTMLImageElement;
  mark: HTMLImageElement;
}

function card(label: string, value: string, description: string, graphic: Graphic, footer: string): Scene {
  return { label, value, description, graphic, footer };
}

export function stories(run: StudioStory) {
  const results: Story[] = [];
  const km = distance(run.distance_m) + " km",
    moving = duration(run.moving_s),
    elapsed = duration(run.elapsed_s);
  const speed = run.pace_s_per_km ? pace(run.pace_s_per_km) + " /km" : null;
  const avg = speed ? "Average pace   " + speed : km + " covered";
  const basic = km + " in " + moving + " of moving time." + (speed ? " I averaged " + speed + "." : "");
  const tags = "\n\n#RunningData";
  const intro = km + "   /   " + moving + " moving";
  const { reps, fastest_split: split, best_km_s: best } = run;
  const fastest = split ? run.split_times_s[split - 1] : undefined;
  const splitCard = fastest
    ? card(
        "Fastest full split",
        duration(fastest),
        "Kilometre " + String(split) + " by moving time",
        "splits",
        best ? "What about a rolling kilometre?" : "From start to finish",
      )
    : null;
  const bestCard = best
    ? card(
        "Best 1 km",
        duration(best),
        "Elapsed time, including any stops",
        fastest ? "kilometre" : "distance",
        "Find yours in Best efforts.",
      )
    : null;
  const elapsedCard = card("Elapsed time", elapsed, "From start to finish", "clocks", "How did your run go?");
  const movingCard = card(
    "Moving time",
    moving,
    avg,
    "pace",
    fastest ? "Which kilometre was quickest?" : "From start to finish",
  );
  if (reps) {
    const ds = reps.distances_m;
    const first = ds[0] ?? null,
      last = ds[ds.length - 1] ?? null;
    const length = duration(reps.duration_s);
    const title =
      String(ds.length) + " × " + (reps.duration_s % 60 === 0 ? String(reps.duration_s / 60) + " min" : length);
    const per = length + " per work interval";
    results.push({
      title: "Intervals",
      art: "Timer",
      headline: title + ".",
      line: "Did I fade?",
      intro: "Work intervals   /   " + km,
      slides: [
        card("First rep", metres(first) + " m", per, "reps", "How steady were the reps?"),
        card("Last rep", metres(last) + " m", per, "reps", "Compare the first and last."),
        card(
          "First vs last",
          metres(first) + " / " + metres(last),
          "Metres per work interval",
          "ends",
          "How did your intervals go?",
        ),
      ],
      caption:
        title +
        ". Could I hold my pace?\n\nI compared the work laps from my recording. The first rep covered " +
        metres(first) +
        " m and the last covered " +
        metres(last) +
        " m. Recovery laps are left out.\n\nHow do you judge a set of intervals?" +
        tags,
    });
  }
  if (run.connect_distance_m !== null && run.distance_gap_m !== null) {
    const connect = distance(run.connect_distance_m) + " km";
    const source = run.source_format === "fit" ? "Original FIT file" : "Recorded distance";
    const gap = metres(run.distance_gap_m) + " m";
    results.push({
      title: "Two distances",
      art: "GPS watch",
      headline: "One run.",
      line: run.distance_gap_m ? "Two distances." : "A match.",
      intro: "Garmin Connect and my recording",
      slides: [
        card(
          "Garmin Connect",
          connect,
          "Distance shown in Connect",
          reps ? "reps" : "pace",
          "Then I checked my recording.",
        ),
        card(source, km, "Distance from the recording", "distance", "How far apart are the totals?"),
        card("The gap", gap, "Between the two displayed distances", "totals", "Do your distances match?"),
      ],
      caption:
        "One run, two places to check the distance.\n\nGarmin Connect shows " +
        connect +
        ". I opened the recording and found " +
        km +
        ". The displayed totals differ by " +
        gap +
        ".\n\nWhich distance do you log?" +
        tags,
    });
  }
  results.push({
    title: "Run recap",
    art: "Runner",
    headline: km + ".",
    line: "How did it go?",
    intro: moving + " moving",
    slides: [
      movingCard,
      splitCard ?? elapsedCard,
      bestCard ??
        (splitCard ? elapsedCard : card("Distance", km, "From my recording", "distance", "How did your run go?")),
    ],
    caption:
      basic +
      (fastest
        ? "\n\nMy fastest full split was km " + String(split) + " in " + duration(fastest) + " of moving time."
        : "") +
      (best ? " My quickest rolling kilometre took " + duration(best) + " including any stops." : "") +
      "\n\nWhat do you check first after a run?" +
      tags,
  });
  if (splitCard && bestCard && fastest && best)
    results.push({
      title: "Fastest kilometre",
      art: "GPS watch",
      headline: "How fast was",
      line: "my best km?",
      intro,
      slides: [
        splitCard,
        { ...bestCard, graphic: "distance", footer: "How do they compare?" },
        card(
          "Two ways to time",
          "1 km",
          "Fixed splits and rolling efforts",
          "kilometre",
          "Compare yours in Best efforts.",
        ),
      ],
      caption:
        "How fast was my best kilometre on this " +
        km +
        " run?\n\nMy fastest full split was km " +
        String(split) +
        " in " +
        duration(fastest) +
        " of moving time. My best 1 km anywhere in the run took " +
        duration(best) +
        " elapsed.\n\nSplits start at kilometre markers. A best effort can start between them and includes any stops." +
        tags,
    });
  if (run.clock_gap_s > 0)
    results.push({
      title: "Two clocks",
      art: "Pace chart",
      headline: "One run.",
      line: "Two clocks.",
      intro,
      slides: [
        { ...movingCard, footer: "What about elapsed time?" },
        { ...elapsedCard, footer: "What’s the difference?" },
        card(
          "The difference",
          duration(run.clock_gap_s),
          "Stops and recording gaps can contribute.",
          "clocks",
          "Which clock do you check first?",
        ),
      ],
      caption:
        "Where did " +
        duration(run.clock_gap_s) +
        " go on my " +
        km +
        " run?\n\nI spent " +
        moving +
        " moving. From start to finish it took " +
        elapsed +
        ". Stops, slow movement and recording gaps can all contribute.\n\nWhich clock do you check first?" +
        tags,
    });
  const initial = results[0];
  if (!initial) throw new Error("Missing recap.");
  return { initial, options: [...results, ...historyStories(run)] };
}

export function descriptions(draft: Draft) {
  return [
    [draft.headline, draft.line, draft.intro].join(" "),
    ...draft.slides.map((s) => s.label + " " + s.value + ". " + s.description + "."),
  ]
    .map((s, i) => String(i + 1) + ". " + s + (draft.signature ? " Signed makerun.dev." : ""))
    .join("\n");
}
