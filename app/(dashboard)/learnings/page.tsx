"use client";

import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { count, percent } from "@/components/results-ui";
import type { Learning } from "@/lib/leads/learnings";

interface Data {
  learnings: Learning[];
  people: number;
  qualified: number;
  won: number;
  days: number;
}

const CONFIDENCE: Record<Learning["confidence"], { label: string; tone: string; hint: string }> = {
  proven: { label: "Proven", tone: "border-success text-success", hint: "30 or more people on each side, and the same in both halves of the period." },
  signal: { label: "Signal", tone: "border-warning text-warning", hint: "10 or more people. Worth watching, not yet a rule." },
  weak: { label: "Too little data", tone: "border-border text-muted", hint: "Fewer than 10 people, or a small difference." },
};

const DAYPARTS: Record<string, string> = {
  night: "Night (0h–6h)",
  morning: "Morning (6h–12h)",
  afternoon: "Afternoon (12h–18h)",
  evening: "Evening (18h–24h)",
};

const SOURCE_NAMES: Record<string, string> = { ad: "Ads", campaign: "Comment campaigns", organic: "Organic" };

export default function LearningsPage() {
  const { t, locale } = useI18n();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState("all");
  const [days, setDays] = useState(90);
  const [data, setData] = useState<Data | null>(null);
  const [showWeak, setShowWeak] = useState(false);

  useEffect(() => {
    fetch("/api/instagram/accounts")
      .then((res) => res.json())
      .then((payload) => setAccounts(payload.data?.instagramAccounts ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    const params = new URLSearchParams({ days: String(days) });
    if (accountId !== "all") params.set("instagramAccountId", accountId);
    return fetch(`/api/learnings?${params}`)
      .then((res) => res.json())
      .then((payload) => payload.success && setData(payload.data))
      .catch(() => undefined);
  }, [accountId, days]);

  useEffect(() => {
    void load();
  }, [load]);

  function sentence(item: Learning): string {
    const label =
      item.dimension === "daypart"
        ? t((DAYPARTS[item.label] ?? item.label) as StaticMessageKey)
        : item.dimension === "source"
          ? t((SOURCE_NAMES[item.label] ?? item.label) as StaticMessageKey)
          : item.label;
    const values = {
      label,
      question: item.question ?? "",
      rate: percent(item.rate, locale),
      baseline: percent(item.baseline, locale),
    };
    const better = item.lift >= 0;
    if (item.measure === "won") {
      if (item.dimension === "answer")
        return better
          ? t("Who answers \"{label}\" to \"{question}\" closes {rate} of the time, against {baseline} of the others.", values)
          : t("Who answers \"{label}\" to \"{question}\" closes only {rate} of the time, against {baseline} of the others.", values);
      return better
        ? t("{label}: {rate} of the qualified leads become clients, against {baseline} of the others.", values)
        : t("{label}: only {rate} of the qualified leads become clients, against {baseline} of the others.", values);
    }
    if (item.dimension === "answer")
      return t("Who answers \"{label}\" to \"{question}\" qualifies {rate} of the time, against {baseline} of the others.", values);
    return better
      ? t("{label}: {rate} of the people become qualified leads, against {baseline} of the others.", values)
      : t("{label}: only {rate} of the people become qualified leads, against {baseline} of the others.", values);
  }

  const visible = (data?.learnings ?? []).filter((item) => showWeak || item.confidence !== "weak");
  const hidden = (data?.learnings.length ?? 0) - visible.length;

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          {t("What sets apart the leads who qualify and buy: where they came from, which ad, which topic, what they answered and when they wrote. Tessera only calls something proven with enough people, and when it holds in both halves of the period.")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 1 && <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} />}
          <select className="border border-border bg-surface px-2.5 py-1.5 text-sm" value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label={t("Period")}>
            {[30, 90, 180, 365].map((value) => (
              <option key={value} value={value}>
                {t("Last {count} days", { count: value })}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:max-w-xl">
        {[
          [t("People"), data?.people],
          [t("Qualified"), data?.qualified],
          [t("Clients"), data?.won],
        ].map(([label, value]) => (
          <div key={String(label)} className="panel p-4">
            <p className="text-xs font-medium text-muted">{label}</p>
            <p className="figure mt-2 text-2xl font-semibold tracking-tight">{data ? count(Number(value ?? 0), locale) : "–"}</p>
          </div>
        ))}
      </div>

      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold tracking-tight">{t("What works")}</h2>
          {hidden > 0 && (
            <button type="button" className="text-xs font-medium text-muted hover:text-foreground" onClick={() => setShowWeak(true)}>
              {t("Show {count} with too little data", { count: hidden })}
            </button>
          )}
        </div>
        {data && visible.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted">
            {t("Nothing stands out yet. As leads qualify and close, the differences show up here.")}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((item, index) => {
              const confidence = CONFIDENCE[item.confidence];
              return (
                <li key={`${item.dimension}:${item.question ?? ""}:${item.label}:${index}`} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{sentence(item)}</p>
                    <p className="mt-1 text-xs text-muted">
                      {t("{count} people in the group", { count: item.people })} ·{" "}
                      {item.lift >= 0 ? "+" : ""}
                      {percent(item.lift, locale)}
                    </p>
                  </div>
                  <span title={t((confidence.hint) as StaticMessageKey)} className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${confidence.tone}`}>
                    {t((confidence.label) as StaticMessageKey)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
