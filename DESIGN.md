---
name: makerundev
description: Relay keeps a runner's activity log and measurements in reach on desktop and phone.
colors:
  primary: "light-dark(#503bbd, #b9afff)"
  shell: "#211c4f"
  shell-dark: "#28234d"
  shell-foreground: "#ffffff"
  lake: "light-dark(#006797, #73cafe)"
  lake-shell: "#102f49"
  pine: "light-dark(#066551, #63d8b7)"
  pine-shell: "#124537"
  clay: "light-dark(#ad3e1e, #ffa487)"
  clay-shell: "#572d24"
  background: "#ffffff"
  background-dark: "#171721"
  foreground: "#1d1b3c"
  foreground-dark: "#f4f3fc"
  muted-foreground: "#626179"
  muted-foreground-dark: "#b7b6cb"
  border: "#e3e3ed"
  border-dark: "#343444"
  rule: "#c9c9d9"
  rule-dark: "#515165"
  input: "#828298"
  input-dark: "#797990"
  muted: "color-mix(in srgb, var(--primary) 4%, var(--background))"
  accent: "color-mix(in srgb, var(--primary) 10%, var(--background))"
  selected: "color-mix(in srgb, var(--primary) 14%, var(--background))"
  series-fitness: "light-dark(#2a70c8, #67aaff)"
  series-fatigue: "light-dark(#087f61, #53c99b)"
typography:
  section:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.024em"
  figure:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "1.65rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  control:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4285714285714286
  secondary:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4285714285714286
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.35
rounded:
  md: "0.5rem"
  xl: "0.75rem"
spacing:
  cell: "0.68rem"
  row: "1.05rem"
  section: "2rem"
  cell-compact: "0.375rem"
  row-compact: "0.625rem"
  section-compact: "1.25rem"
  cell-roomy: "1rem"
  row-roomy: "1.4rem"
  section-roomy: "2.75rem"
  gutter-mobile: "1rem"
  gutter-desktop: "2.5rem"
components:
  navigation:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.shell-foreground}"
  import-link:
    backgroundColor: "rgb(255 255 255 / 95%)"
    textColor: "{colors.shell}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "0.5rem 0.75rem"
  button:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    height: "2.25rem"
    padding: "0 0.75rem"
  button-hover:
    backgroundColor: "{colors.accent}"
  button-disabled:
    textColor: "{colors.muted-foreground}"
  input:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "2.25rem"
    padding: "0 0.625rem"
  input-invalid:
    backgroundColor: "{colors.muted}"
  activity-row:
    textColor: "{colors.foreground}"
    padding: "1.05rem 0.75rem"
  activity-row-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
  view-switch:
    textColor: "{colors.muted-foreground}"
    typography: "{typography.control}"
    padding: "0.75rem 0"
  view-switch-active:
    textColor: "{colors.primary}"
  metric-term:
    textColor: "{colors.muted-foreground}"
    typography: "{typography.secondary}"
  popover:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    typography: "{typography.secondary}"
    width: "20rem"
    padding: "0.75rem 1rem"
  table-head:
    textColor: "{colors.muted-foreground}"
    typography: "{typography.label}"
    height: "2.5rem"
    padding: "0 0.625rem"
  table-cell:
    typography: "{typography.body}"
    padding: "0.68rem 0.625rem"
  table-row-hover:
    backgroundColor: "{colors.accent}"
  distance-bar:
    backgroundColor: "{colors.primary}"
    height: "0.5rem"
---

# Design System: makerundev

## Overview

**Creative North Star: "Relay"**

A runner can move from a date in the log to a single split without losing their place. A dot marks the selected activity. The same accent picks out the trace and the current table below it. A runner who wants to compare many sessions can switch to a table.

Keep the space around the measurements quiet. Separate groups with whitespace and fine rules. Give a number and its unit a common baseline, put the definition on the label, and let the runner choose which figures to keep in view.

**Key Characteristics:**

- A dark header over white or deep plum, with the current page underlined.
- A tinted selection with a visible marker and an accessible name.
- Tabular figures, explicit units and definitions beside the data.
- Browser preferences for theme, accent, spacing, transition speed, activity layout and preview metrics.

## Colors

Iris pairs violet with an indigo header. Light and dark themes change the contrast of each colour while keeping its role.

### Primary

**Iris** is the default. Use the primary colour for selected text, the activity marker, focus, active underlines and the preview trace. The header uses the darker shell colour with white type. Choosing **Lake**, **Pine** or **Clay** changes the primary and the header together. Use the live theme values for every surface, including charts and popovers.

### Secondary

**Fitness blue** and **Fatigue green** distinguish the two lines in Training load. Form follows the chosen primary. Health readings and the trend line also use Fitness blue. Keep essential data marks at least 3:1 against their ground. Pair the fitness and fatigue lines with both a legend and separate end labels.

### Neutral

**Ink** carries headings, figures and body text on white. **Night plum** takes pale text in dark mode. Use the quieter grey for times, units, secondary labels and ticks. Borders separate rows and mark grid lines. The stronger rule closes a table header or outlines a button. The strongest neutral edge identifies a field.

Three tints mix the current primary into the page background. Muted separates the activity list and expanded controls from the page. Accent marks hover. Selected stays on the current row when the pointer leaves.

**The Selection Rule.** Pair colour with a visible cue and programmatic state. Use a dot on the current activity and an underline on the current page or chosen view.

## Typography

Relay uses the device's sans serif text face with tabular digits. The lowercase makerundev wordmark is bold. Page and section headings are semibold with tight spacing. Keep labels in sentence case and preserve the case of abbreviations and units.

### Hierarchy

- **Page and preview titles** give long filenames room to wrap. Page headings grow from 1.875rem to 2rem at 640px. Preview titles scale between 1.5rem and 2rem with the viewport.
- **Section headings** identify a group of charts, figures or fields. A chart's metric selector reads like a smaller heading (1.125rem).
- **Figures** lead a summary. Training load uses the full figure size. Preview values scale from 1.2rem to 1.65rem with a smaller, regular unit beside them.
- **Body** covers table values and instructions. Keep explanatory copy to about 65ch. Use medium weight for the activity name and distance.
- **Control and secondary text** distinguish an action from its supporting detail by weight. Use **label** for column headings and summary terms. Chart ticks are smaller (0.75rem).

**The Tabular Figures Rule.** Align comparable numbers to the right under their headers. Keep digits the same width when a cursor moves or a value changes.

## Layout

Centre ordinary pages and the header contents in a 1400px frame. Use the mobile gutter until 640px, then the desktop gutter. Use the section spacing for page padding and the main gaps in a preview. Within a group, keep labels close to their values.

### Activities

At 900px and above, List on left and List on right place a sticky, independently scrolling list beside the preview. The frame expands to 1640px. The list takes 27.25% of the width, bounded by 310px and 410px. Its inside gutter is 20px. The preview has 32px side margins, growing to 56px at 1280px. Selecting another activity keeps the list in place. Changing pages returns it to the top.

Below 900px, or with Focus selected at any width, show one pane at a time in a frame up to 1080px. Keep All activities and Full activity above the standalone preview. Table uses the ordinary page frame and opens the full activity directly.

### Customize

Open a band beneath the header. Changes take effect immediately. Theme, accent and spacing apply across the app. Layout and preview metrics apply to Activities. Default to List on left, System, Iris and Default spacing. System follows changes to the device theme.

Use the cell, row and section values for vertical table padding, activity row padding and section spacing. Compact and Roomy change those three values together. Keep the text scale and touch targets intact.

Offer Distance, Moving time, Pace or speed, Avg HR, Climb and TRIMP in that order. The first five start on. Let the runner hide any or all of them. The preview fits as many columns as it can at a minimum of 7.25rem each, constrained by the available width. Omit the row when empty.

Keep these preferences in this browser. Provide Restore defaults and announce when storage is unavailable. Keep filters, sort, page and the selected activity in the URL so a runner can return to the same view.

## Elevation & Depth

The header, list and page meet edge to edge. Use a fine divider and a change of ground to distinguish them. Customize and Import expand in place. A popover sits above the page with a rule around it and a soft, two-part shadow. Chart readouts use a border on the page colour.

**The Popover Rule.** Reserve the shadow for floating menus and definitions. Keep rows, figures, charts and inline panels flat.

## Shapes

Table rows and section edges are square. Use the medium radius on fields, buttons and the selected activity, and the larger radius on popovers. A round dot marks selection. Fine rules (1px) separate data. An underline (2px) shows the active destination. Keep the marker's space in an unselected row so the name stays put.

## Components

### Navigation and actions

Keep the wordmark, main links, Customize and Import in one header from 1024px, with a minimum height of 4.25rem. Below that, put the links on a second line. Below 640px, shorten Training load to Load visually and retain the full accessible name. Give the sliders icon the name Customize. Group Garmin and Strava under Connections.

The current page has a white underline. Other links brighten on hover. Import is a pale button with dark lettering and an upload icon. Ordinary buttons have a thin rule, a page-coloured fill and a tinted hover. Disable unavailable actions with native disabled state and quieter text.

### Fields and filters

Give inputs a visible edge, a label and a solid page background. Show invalid input with a muted fill and a description linked to the field. Keep search available beside the Filters button. Show the filter count, tuck sort and criteria into the expanded panel, and offer Clear when filters apply. Underline chosen date and sport options and expose their pressed state.

Use a 2px primary focus outline with a 2px offset. Use white focus outlines in the header. On coarse pointers, give main controls and navigation a minimum height of 2.75rem and fields 1rem text. Row and button colours change over 150ms.

### Motion

Place Transition speed at the top of Settings. Apply it immediately in this browser, independently of the athlete form. Normal uses the timings below. Fast halves the durations and Slow increases them by half. Off disables animation. Keep the saved choice when the device requests reduced motion and explain why animations are off.

Below the speed choices, show two miniature chart widgets and the effective duration of a dashboard move. Keep them still on entry. Swap them once on a speed change or Replay, using the same timing and easing as dashboard widgets. Keep the controls in place. With Off or reduced motion, swap instantly and show “Instant”.

Use a 480ms ease-out (`cubic-bezier(0.22, 0.82, 0.26, 1)`) for navigation, dashboard layout changes and activity switches. Keep the header still as its white underline travels to the active page. Bring the incoming page up 12px into place. Skip page motion on first render, week changes, filters and activity selection. Let widgets make room during a drag and follow the same path for keyboard moves and undo. Keep the dragged widget outlined and show its destination until release.

Keep the activity list in place as the selection tint moves between rows. Ease the incoming preview 12px into place from the direction of the selected row, or from the right in a single pane. Keep figures and controls available throughout. Bring chart lines to full strength from left to right over 760ms, preserving their shape and gaps. Grow comparable bars together from the same baseline over 680ms. Cursor movement leaves the series still.

With Off or reduced motion, show the final charts and preview immediately. Disable transitions, animation and smooth scrolling while retaining the underline, selection tint, outline, position label and focus feedback.

### Activity list and figures

Each row links the name and sport with the local date and time on the left, distance and moving time on the right. Allow two lines for the name. A selected row has a tinted ground, coloured name and distance, and a 6px dot beside the name. Announce preview title changes politely.

Place summary figures directly on the page. A dotted underline opens the glossary definition. Use a separate definition control beside a sortable heading. Mark an estimate with `est.` and name it as an estimate in the definition. Omit empty sensor groups and explain absent heart rate in the full summary.

### Tables and bars

Show the shared unit in the heading. Put units beside values in a mixed column, as in 5:45 /km and 29.5 km/h. Show moving time for splits and elapsed time for laps. Sort indicators follow the value shown, including the reversed direction when displaying speed in place of pace.

Below 768px the activity table folds sport and start under the name, moving time and climb under distance, and heart rate and TRIMP under the rate. Keep a header for each folded measure. Contain horizontal scrolling within wide tables.

In the preview, offer only available views of Splits, Laps and Best efforts. Underline the pressed choice. Wrap units beneath headings when space is tight. Show relative speed bars when the table container reaches 42rem.

**The True Length Rule.** In Table, scale each distance bar to the longest activity on that page. In the preview, scale each speed bar to the fastest row in the chosen view. Start at zero, add no minimum stub and keep the figure visible when a bar is hidden.

### Charts and routes

The preview pairs one metric with a distance, moving time or elapsed time axis where available. Keep the metric selected across axis changes. Give the SVG an accessible name with the metric, axis and range. Draw a 2px primary line over a 12% fill. Break both at gaps and show isolated readings as dots.

Use the API bounds and round ticks, with up to five on the value axis. Put faster values higher. Invert pace and format it as a clock. Keep speed ascending. Widen tight ranges around the midpoint to at least 60 s/km for pace or 5 km/h for speed. Label smoothing with its actual window. Pin off-scale values to the edge, draw one outward triangle per stretch at its extreme, and give the real extremes in the caption.

Interactive charts share a cursor within a group. Tab to a chart. Arrow keys move one point, Page Up and Page Down move by a tenth, and Home and End reach the limits. Give keyboard users the same readout as pointer users, including true off-scale values. Clear the cursor on leaving the group.

Draw a north-up route shape until the owner chooses a map source. Use a filled dot at the first point and a larger ring beneath it at the last point so both remain visible on a loop. Label Start and Finish. Keep the route shape available as the map fallback.

### Import and feedback

Show Import on request or when the log is empty. Keep the file input keyboard accessible and show its focus on Choose files. List results in submission order, state the outcome in words and link each available activity. Retain the files for retry after a failed request.

Use static placeholders for loading. Distinguish an empty log from a search with no matches. Offer to clear filters for the latter. Announce confirmations as status messages and failures as alerts with a recovery action.

## Do's and Don'ts

### Do:

- **Do** meet WCAG 2.2 AA for text contrast and keyboard use across themes, accents and spacing choices.
- **Do** use the shared metric definitions and precision, including metric units and the distinction between running pace, cycling speed and pool swim pace.
- **Do** show times in the athlete's configured time zone, falling back to UTC.
- **Do** explain a missing reading or show `-`, and retain gaps in a plot.

### Don't:

- **Don't** use colour alone for selection, series identity or an outcome.
- **Don't** turn missing measurements into zero or pass an estimate off as a measured value.
- **Don't** hide the numeric value behind a bar, a tooltip or a pointer-only interaction.
- **Don't** fetch external fonts or contact a tile provider before the owner opts in.
