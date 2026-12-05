"use client";

/**
 * Pick the days a report covers: a preset (last 7, 30, 90 days, this month...)
 * or any two dates.
 */

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";

export interface PeriodValue {
  from: string;
  to: string;
  /** The preset it came from, or "custom". */
  preset: PresetId | "custom";
}

type PresetId = "1" | "7" | "14" | "30" | "90" | "month" | "last-month" | "365";

const PRESETS: Array<{ id: PresetId; label: StaticMessageKey }> = [
  { id: "1", label: "Today" },
  { id: "7", label: "Last 7 days" },
  { id: "14", label: "Last 14 days" },
  { id: "30", label: "Last 30 days" },
  { id: "90", label: "Last 90 days" },
  { id: "month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "365", label: "Last 12 months" },
];

const DAY = 86_400_000;

/** Today in São Paulo, as YYYY-MM-DD. */
function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}
function shift(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function presetRange(id: PresetId): PeriodValue {
  const end = today();
  if (id === "month") return { from: `${end.slice(0, 8)}01`, to: end, preset: id };
  if (id === "last-month") {
    const lastDay = shift(`${end.slice(0, 8)}01`, -1);
    return { from: `${lastDay.slice(0, 8)}01`, to: lastDay, preset: id };
  }
  return { from: shift(end, -(Number(id) - 1)), to: end, preset: id };
}

/** The period a report covers. Every visit opens on today; the choice lasts while the page is open. */
export function usePeriod(): [PeriodValue, (next: PeriodValue) => void] {
  return useState<PeriodValue>(() => presetRange("1"));
}

export function periodQuery(period: PeriodValue): string {
  return `from=${period.from}&to=${period.to}`;
}

export function PeriodPicker({ value, onChange }: { value: PeriodValue; onChange: (next: PeriodValue) => void }) {
  const { t, locale } = useI18n();
  const [custom, setCustom] = useState(value.preset === "custom");
  const [draft, setDraft] = useState({ from: value.from, to: value.to });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow a period chosen elsewhere
    setDraft({ from: value.from, to: value.to });
    setCustom(value.preset === "custom");
  }, [value.from, value.to, value.preset]);

  const field = "border border-border bg-surface px-2 py-1.5 text-sm text-foreground";
  const label = (day: string) =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <div className="flex flex-col items-end gap-1.5">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Period")}</span>
        <select
          value={custom ? "custom" : value.preset}
          onChange={(event) => {
            const id = event.target.value;
            if (id === "custom") {
              setCustom(true);
              return;
            }
            setCustom(false);
            onChange(presetRange(id as PresetId));
          }}
          className={`${field} min-w-44`}
        >
          {PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {t(preset.label)}
            </option>
          ))}
          <option value="custom">{t("Custom dates…")}</option>
        </select>
      </label>
      {custom ? (
        <form
          className="flex flex-wrap items-end justify-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.from || !draft.to) return;
            const [from, to] = draft.from <= draft.to ? [draft.from, draft.to] : [draft.to, draft.from];
            onChange({ from, to, preset: "custom" });
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t("From")}</span>
            <input type="date" value={draft.from} max={today()} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t("To")}</span>
            <input type="date" value={draft.to} max={today()} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={field} />
          </label>
          <button type="submit" className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover">
            {t("Apply")}
          </button>
        </form>
      ) : (
        <span className="text-xs text-muted">
          {value.from === value.to ? label(value.from) : `${label(value.from)} – ${label(value.to)}`}
        </span>
      )}
    </div>
  );
}
