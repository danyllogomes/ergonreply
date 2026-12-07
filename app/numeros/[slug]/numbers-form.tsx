"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { inputClass, money, primaryButtonClass } from "@/components/results-ui";

type Values = { averageTicket: number | null; marginPct: number | null; maxCostPerClient: number | null };

const asInput = (value: number | null) => (value === null ? "" : String(value));
const asNumber = (value: string) => {
  if (!value.trim()) return null;
  const number = Number(value.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(number) ? number : null;
};

export function NumbersForm({ slug, currency, initial }: { slug: string; currency: string; initial: Values }) {
  const { t, locale } = useI18n();
  const [form, setForm] = useState({
    averageTicket: asInput(initial.averageTicket),
    marginPct: asInput(initial.marginPct),
    maxCostPerClient: asInput(initial.maxCostPerClient),
  });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setState("saving");
    const res = await fetch(`/api/public/numbers/${encodeURIComponent(slug)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        averageTicket: asNumber(form.averageTicket),
        marginPct: asNumber(form.marginPct),
        maxCostPerClient: asNumber(form.maxCostPerClient),
      }),
    }).catch(() => null);
    setState(res?.ok ? "saved" : "failed");
  }

  const ticket = asNumber(form.averageTicket);
  const margin = asNumber(form.marginPct);
  const ceiling = asNumber(form.maxCostPerClient) ?? (ticket && margin ? (ticket * margin) / 100 : null);

  return (
    <form onSubmit={save} className="panel mt-8 grid gap-4 p-5 sm:p-6">
      <label className="grid gap-1 text-sm font-medium">
        {t("Average ticket ({currency})", { currency })}
        <span className="text-xs font-normal text-muted">{t("What a client pays, on average, in a sale.")}</span>
        <input inputMode="decimal" className={inputClass} value={form.averageTicket} onChange={(event) => setForm({ ...form, averageTicket: event.target.value })} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("Margin (%)")}
        <span className="text-xs font-normal text-muted">{t("How much of the ticket is left after the cost of the product or service.")}</span>
        <input inputMode="decimal" className={inputClass} value={form.marginPct} onChange={(event) => setForm({ ...form, marginPct: event.target.value })} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("Most you accept paying in ads per client (optional) ({currency})", { currency })}
        <span className="text-xs font-normal text-muted">{t("Leave empty to use the margin.")}</span>
        <input inputMode="decimal" className={inputClass} value={form.maxCostPerClient} onChange={(event) => setForm({ ...form, maxCostPerClient: event.target.value })} />
      </label>
      {ceiling !== null && (
        <p className="text-sm">{t("One client can cost up to {value} in ads and still pay off.", { value: money(ceiling, currency, locale) })}</p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" className={primaryButtonClass} disabled={state === "saving"}>
          {state === "saving" ? t("Saving...") : t("Save")}
        </button>
        {state === "saved" && <span className="text-sm text-success">{t("Saved. Thank you!")}</span>}
        {state === "failed" && <span className="text-sm text-error">{t("Could not save. Try again.")}</span>}
      </div>
    </form>
  );
}
