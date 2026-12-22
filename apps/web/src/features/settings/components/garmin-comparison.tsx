import { useState } from "react";

import { MetricTerm } from "@/components/metric-term";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SettingsFormValues } from "@/features/settings/utils/settings-form";
import type { GarminSettingsPreview } from "@/lib/api/model/garmin-settings-preview.gen";
import type { SettingsView } from "@/lib/api/model/settings-view.gen";
import { calendarDay, heartRate, withUnit } from "@/lib/format";
import type { Term } from "@/lib/glossary";

type Reading = {
  key: string;
  label: string;
  term: Term;
  current: number | null;
  value: number | null;
  apply: (draft: Partial<SettingsFormValues>, value: string) => void;
};

function readings(view: SettingsView, preview: GarminSettingsPreview, values: SettingsFormValues): Reading[] {
  const saved = view.settings;
  const fields = {
    max_heart_rate_bpm: "Max heart rate",
    resting_heart_rate_bpm: "Resting heart rate",
    threshold_heart_rate_bpm: "Threshold heart rate",
    body_mass_kg: "Body mass",
  } as const;
  const rows: Reading[] = [];
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    rows.push({
      key,
      label: fields[key],
      term: fields[key],
      current: saved?.[key] ?? null,
      value: preview[key],
      apply: (draft, value) => {
        draft[key] = value;
      },
    });
  }
  preview.zone_floors_bpm.forEach((value, i) => {
    rows.push({
      key: `zone_floors_bpm.${i}`,
      label: `Zone ${i + 1}`,
      term: "Heart-rate zone",
      current: i === 0 ? (saved?.zone_floors_bpm?.[0] ?? null) : (view.zone_starts_bpm?.[i - 1] ?? null),
      value,
      apply: (draft, text) => {
        draft.zone_floors_bpm ??= [...values.zone_floors_bpm];
        draft.zone_floors_bpm[i] = text;
      },
    });
  });
  return rows;
}

function display(row: Reading, value: number | null) {
  if (value === null) return "-";
  return row.key === "body_mass_kg" ? withUnit("weight", String(value)) : withUnit("heart_rate", heartRate(value));
}

export function GarminComparison({
  view,
  preview,
  values,
  onApply,
  onCancel,
}: {
  view: SettingsView;
  preview: GarminSettingsPreview;
  values: SettingsFormValues;
  onApply: (next: Partial<SettingsFormValues>) => void;
  onCancel: () => void;
}) {
  const rows = readings(view, preview, values);
  const [selected, setSelected] = useState<string[]>([]);
  const sport = preview.sport;
  function apply() {
    const draft: Partial<SettingsFormValues> = {};
    for (const row of rows) {
      if (selected.includes(row.key) && row.value !== null) row.apply(draft, String(row.value));
    }
    onApply(draft);
  }
  return (
    <section aria-label="Import from Garmin" className="max-w-2xl">
      <h2 className="font-condensed text-2xl font-bold">Import from Garmin</h2>
      <p className="mt-2 max-w-[65ch]">Choose values to copy into the form. Review them there before saving.</p>
      <p className="mt-2 mb-4 text-sm text-muted-foreground">
        {sport ? `${sport[0]}${sport.slice(1).toLowerCase()} zones` : "No configured zones"}
        {preview.weight_date && ` · Weight from ${calendarDay(preview.weight_date)}`}
      </p>
      <Table aria-label="Saved and Garmin values">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-0">Setting</TableHead>
            <TableHead className="text-right">Saved</TableHead>
            <TableHead className="text-right">Garmin</TableHead>
            <TableHead className="w-12 pr-0 text-center">Use</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const checked = selected.includes(row.key);
            return (
              <TableRow key={row.key} className={checked ? "bg-accent" : undefined}>
                <th scope="row" className="pr-1 text-left text-sm font-medium sm:text-base">
                  <MetricTerm term={row.term}>{row.label}</MetricTerm>
                </th>
                <TableCell className="text-right font-semi-condensed text-[15px] font-medium text-muted-foreground">
                  {display(row, row.current)}
                </TableCell>
                <TableCell className="text-right font-semi-condensed text-[15px] font-medium">
                  {display(row, row.value)}
                </TableCell>
                <TableCell className="py-0 pr-0">
                  {row.value !== null && (
                    <label className="flex size-10 cursor-pointer items-center justify-center">
                      <input
                        aria-label={`Use ${row.label}`}
                        className="size-4 cursor-pointer accent-foreground"
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelected(checked ? selected.filter((key) => key !== row.key) : [...selected, row.key]);
                        }}
                      />
                    </label>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="mt-3 max-w-[65ch] text-sm text-muted-foreground">
        Zone starts you select stay fixed in bpm when your max or resting rate changes.
      </p>
      <div className="mt-5 flex gap-3">
        <Button type="button" disabled={!selected.length} onClick={apply}>
          Use selected values
        </Button>
        <Button type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
