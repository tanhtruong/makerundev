import type { Scene, Story } from "@/features/studio/utils/story";
import type { StudioRecap } from "@/lib/api/model/studio-recap.gen";
import type { StudioStory } from "@/lib/api/model/studio-story.gen";
import type { StudioTotals } from "@/lib/api/model/studio-totals.gen";
import { distance, distanceName, duration } from "@/lib/format";

type Reading = keyof StudioTotals;
export type HistoryGraphic =
  | { series: number[]; peak: number; step: string; format: (n: number) => string }
  | { pair: [string, string, number, number, (n: number) => string] };

const km = (n: number) => distance(n) + " km";
const runs = (n: number) => String(n) + (n === 1 ? " run" : " runs");
const format = { activities: runs, moving_s: duration, distance_m: km };

function recap(period: "Month" | "Year", data: StudioRecap): Story {
  const name = period.toLowerCase();
  const step = period === "Month" ? "day" : "month";
  function scene(key: Reading, label: string, footer: string): Scene {
    return {
      label,
      value: format[key](data[key]),
      description: label + " by " + step,
      graphic: { series: data.series.map((point) => point[key]), peak: data.peak[key], step, format: format[key] },
      footer,
    };
  }
  return {
    title: period + " recap",
    scope: "All runs logged in the selected run’s calendar " + name + ", including trail and treadmill.",
    art: "Training chart",
    headline: "My " + name + ".",
    line: km(data.distance_m),
    intro: runs(data.activities) + "   /   " + duration(data.moving_s) + " moving",
    slides: [
      scene("distance_m", "Distance", "How often did I run?"),
      scene("activities", "Runs", "And how much time on my feet?"),
      scene("moving_s", "Moving time", km(data.distance_m) + " across " + runs(data.activities)),
    ],
    caption: `One ${name} of running. I logged ${km(data.distance_m)} over ${runs(data.activities)} and spent ${duration(data.moving_s)} moving.`,
  };
}

function comparison(previous: StudioTotals, current: StudioTotals): Story {
  function pair(key: Reading, label: string, footer: string): Scene {
    return {
      label,
      value: format[key](current[key]),
      description: format[key](previous[key]) + " in the first block",
      graphic: { pair: ["First 28 days", "Next 28 days", previous[key], current[key], format[key]] },
      footer,
    };
  }
  return {
    title: "Training blocks",
    scope: "The 28 days ending on this run’s local date and the previous 28 days. Includes all logged runs.",
    art: "Training chart",
    headline: "Two blocks.",
    line: "28 days each.",
    intro: km(previous.distance_m) + "   /   " + km(current.distance_m),
    slides: [
      pair("distance_m", "Distance", "How many runs?"),
      pair("activities", "Runs", "How much time did that take?"),
      pair("moving_s", "Moving time", "Two blocks of running, side by side."),
    ],
    caption: `My back-to-back training blocks, 28 days each.\n\nI logged ${runs(previous.activities)}, ${km(previous.distance_m)} and ${duration(previous.moving_s)} moving in the first block.\nI logged ${runs(current.activities)}, ${km(current.distance_m)} and ${duration(current.moving_s)} moving in the second.`,
  };
}

export function historyStories(run: StudioStory) {
  const options = [recap("Month", run.month), recap("Year", run.year)];
  if (run.previous_block) options.push(comparison(run.previous_block, run.block));
  if (run.personal_best) {
    const { distance_m, elapsed_s, previous_s } = run.personal_best;
    const event = distanceName(distance_m);
    const previous = duration(previous_s);
    const best = duration(elapsed_s);
    options.push({
      title: "Personal best",
      scope: "The longest distance you improved against earlier road and trail runs. Excluded runs don’t count.",
      art: "Runner",
      headline: event + " best.",
      line: best,
      intro: "New personal best in my log",
      slides: [
        {
          label: "The run",
          value: km(run.distance_m),
          description: "Full distance of the recording",
          graphic: "distance",
          footer: "One stretch stood out.",
        },
        {
          label: "Moving time",
          value: duration(run.moving_s),
          description: "Across the whole run",
          graphic: "pace",
          footer: "My previous " + event + " best was " + previous + ".",
        },
        {
          label: "New " + event + " best",
          value: best,
          description: "Elapsed time, including any stops",
          graphic: { pair: ["Previous best", "This run", previous_s, elapsed_s, duration] },
          footer: "My fastest " + event + " up to this run.",
        },
      ],
      caption: `A new ${event} best in my running log. I went from ${previous} to ${best} during a ${km(run.distance_m)} run. Both times include stops.`,
    });
  }
  return options;
}
