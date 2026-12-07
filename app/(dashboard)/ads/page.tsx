"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { count, money, percent } from "@/components/results-ui";
import Select from "@/components/ui/select";
import StatCard from "@/components/stat-card";
import type { AdRow, AdsResults } from "@/lib/ads/results";

const primaryButtonClass = "btn btn-primary";
const quietButtonClass = "btn btn-secondary h-8 px-3 text-xs";

interface Recommendation {
  id: string;
  mode: "RECOMMEND" | "APPROVE" | "AUTO";
  name: string;
  level: string;
  kind: "NO_RESULTS" | "PAUSE" | "SCALE" | "REDUCE" | "FATIGUE" | "DUPLICATE";
  action: string | null;
  evidence: Record<string, number | string | null>;
  managerUrl: string;
}

interface Action {
  id: string;
  objectName: string | null;
  action: string;
  before: { status?: string; dailyBudget?: number };
  after: { status?: string; dailyBudget?: number; copyId?: string };
  actor: string;
  status: "DONE" | "FAILED" | "UNDONE";
  error: string | null;
  canUndo: boolean;
  createdAt: string;
}

type Data = AdsResults & {
  canManage: boolean;
  links: Array<{ id: string; name: string; mode: string; syncedAt: string | null; syncError: string | null }>;
  recommendations: Recommendation[];
  actions: Action[];
};

const KIND_STYLE: Record<Recommendation["kind"], { label: string; tone: string }> = {
  NO_RESULTS: { label: "Pause", tone: "text-error" },
  PAUSE: { label: "Pause", tone: "text-error" },
  REDUCE: { label: "Reduce budget", tone: "text-warning" },
  SCALE: { label: "Scale", tone: "text-success" },
  DUPLICATE: { label: "Copy to scale", tone: "text-success" },
  FATIGUE: { label: "Creative tired", tone: "text-warning" },
};

const ACTION_LABEL: Record<string, string> = {
  PAUSE: "Paused",
  RESUME: "Resumed",
  BUDGET_UP: "Raised budget",
  BUDGET_DOWN: "Lowered budget",
  SET_BUDGET: "Changed budget",
  DUPLICATE: "Copied ad set",
};

const AD_STATUS: Record<string, StaticMessageKey> = {
  ACTIVE: "Ad live",
  PAUSED: "Ad paused",
  ARCHIVED: "Archived",
  DELETED: "Deleted",
  IN_PROCESS: "Processing",
  PENDING_REVIEW: "In review",
  DISAPPROVED: "Rejected",
  WITH_ISSUES: "With issues",
  CAMPAIGN_PAUSED: "Campaign paused",
  ADSET_PAUSED: "Ad set paused",
  PENDING_BILLING_INFO: "Payment pending",
};

export default function AdsPage() {
  const { t, locale } = useI18n();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState("all");
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/instagram/accounts")
      .then((res) => res.json())
      .then((payload) => setAccounts(payload.data?.instagramAccounts ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    const query = new URLSearchParams({ days: String(days) });
    if (accountId !== "all") query.set("instagramAccountId", accountId);
    return fetch(`/api/ads/results?${query}`)
      .then((res) => res.json())
      .then((payload) => payload.success && setData(payload.data))
      .catch(() => undefined);
  }, [accountId, days]);

  useEffect(() => {
    void load();
  }, [load]);

  async function post(url: string, body: unknown, label: string) {
    setBusy(label);
    setProblem(null);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = await res.json().catch(() => ({}));
    if (!payload.success) setProblem(t((payload.error ?? "Could not save") as StaticMessageKey));
    await load();
    setBusy(null);
  }

  const currency = data?.targets.currency ?? data?.currency ?? "BRL";
  const cash = (value: number | null | undefined, digits = 0) => money(value, currency, locale, digits);
  // Meta sends its delivery status in English capitals; show it in the reader's
  // language and fall back to the raw value for any status not listed here.
  const adStatus = (status: string) => {
    const key = AD_STATUS[status.toUpperCase()];
    return key ? t(key) : status.toLowerCase();
  };
  const resultWord = (label: unknown, plural = false) =>
    label === "qualified" ? (plural ? t("qualified leads") : t("qualified lead")) : plural ? t("conversations") : t("conversation");

  function reason(item: Recommendation): string {
    const e = item.evidence;
    const values = {
      spend: cash(Number(e.spend)),
      cost: cash(Number(e.costPerResult)),
      benchmark: cash(Number(e.benchmark)),
      budget: cash(Number(e.budget)),
      newBudget: cash(Number(e.newBudget)),
      results: String(e.results ?? 0),
      days: String(e.days ?? 7),
      frequency: String(e.frequency ?? "–"),
      ctrEarly: String(e.ctrEarly ?? "–"),
      ctrLate: String(e.ctrLate ?? "–"),
      result: resultWord(e.resultLabel),
      resultsWord: resultWord(e.resultLabel, true),
    };
    switch (item.kind) {
      case "NO_RESULTS":
        return t("Spent {spend} in {days} days without a single {result}.", values);
      case "PAUSE":
        return t("Each {result} costs {cost}, at least twice the reference of {benchmark}.", values);
      case "SCALE":
        return t("Each {result} costs {cost}, well below the reference of {benchmark}, with {results} {resultsWord} in {days} days. Raise the daily budget from {budget} to {newBudget}.", values);
      case "REDUCE":
        return t("Each {result} costs {cost}, 50% above the reference of {benchmark}. Lower the daily budget from {budget} to {newBudget}.", values);
      case "FATIGUE":
        return t("Frequency {frequency} and the click rate fell from {ctrEarly}% to {ctrLate}%: the same people keep seeing it. Time for a new creative.", values);
      case "DUPLICATE":
        return t("The budget was already raised and each {result} still costs {cost}. Copy the ad set to reach new people.", values);
    }
  }

  function describeAction(action: Action): string {
    const label = t((ACTION_LABEL[action.action] ?? action.action) as StaticMessageKey);
    if (action.after.dailyBudget) return `${label}: ${cash(action.before.dailyBudget)} → ${cash(action.after.dailyBudget)}`;
    return label;
  }

  const totals = data?.totals;
  const noLinks = data && data.links.length === 0;

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted">{t("What each ad cost and what the people it brought became.")}</p>
        <div className="flex flex-wrap items-end gap-3">
          {accounts.length > 1 && <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} />}
          <Select
            aria-label={t("Period")}
            value={String(days)}
            onChange={(next) => setDays(Number(next))}
            options={[7, 14, 30, 90].map((value) => ({ value: String(value), label: t("Last {count} days", { count: value }) }))}
            className="min-w-44"
          />
        </div>
      </div>

      {noLinks && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-[3px] border-l-accent px-5 py-4">
          <p className="min-w-0 text-sm">
            {t("No ad account connected: here are the conversations, leads and clients by the ad they came from. Spend and cost appear once the ad account is connected.")}
          </p>
          <Link href="/settings?tab=integrations" className={`${primaryButtonClass} shrink-0`}>
            {t("Connect ad account")}
          </Link>
        </div>
      )}
      {data?.links.some((link) => link.syncError) && (
        <p className="text-sm text-error">
          {t("Tessera could not read an ad account. See Settings → Integrations.")}
        </p>
      )}
      {problem && (
        <p className="text-sm text-error" role="alert">
          {problem}
        </p>
      )}

      <div className="mosaic grid-cols-2 sm:grid-cols-4">
        {[
          [t("Spend"), cash(totals?.spend)],
          [t("Conversations"), count(totals ? Math.max(totals.conversations, totals.people) : null, locale)],
          [t("Qualified leads"), count(totals?.qualified, locale)],
          [t("Clients"), count(totals?.won, locale)],
          [t("Revenue"), cash(totals?.revenue)],
          [t("Cost per qualified lead"), cash(totals?.costPerQualified, 2)],
          [t("Cost per client"), cash(totals?.costPerClient)],
          [t("Return on ad spend"), totals?.roas ? `${totals.roas.toLocaleString(locale, { maximumFractionDigits: 1 })}×` : "–"],
        ].map(([label, value]) => (
          <StatCard key={label} label={label} value={data ? value : "–"} />
        ))}
      </div>

      {data && (
        <p className="text-sm text-muted">
          {data.targets.breakEvenPerClient
            ? t("A client can cost up to {client} in ads.", { client: cash(data.targets.breakEvenPerClient) }) +
              (data.targets.targetPerQualified
                ? ` ${t("With {rate} of qualified leads closing, a qualified lead can cost up to {lead}.", {
                    rate: percent(data.targets.closeRate, locale),
                    lead: cash(data.targets.targetPerQualified, 2),
                  })}`
                : ` ${t("Once 10 qualified leads have a result, Tessera also works out what a lead can cost.")}`)
            : t("Fill in the ticket and the margin in Settings → Business so the ads are judged by what a client is worth.")}
        </p>
      )}

      {/* The ads table needs the full width for its ten columns; the side panels sit below it. */}
      <div className="grid items-start gap-6">
        <div className="panel min-w-0 overflow-hidden">
          <div className="border-b border-border px-5 py-4">
            <h2 className="panel-title">{t("Ads")}</h2>
          </div>
          {!data ? (
            <div className="space-y-2 p-5" aria-busy="true">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="loading-block h-11 rounded-md bg-stone" />
              ))}
            </div>
          ) : data.ads.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted">
              {t("No ad brought anyone in this period yet. People who click an ad that opens Direct, or comment on an ad, show up here.")}
            </p>
          ) : (
            <>
            {/* Below xl the ten columns do not fit: each ad becomes a block with
                the same figures, so nothing hides behind a horizontal scroll. */}
            <ul className="divide-y divide-border xl:hidden">
              {(data?.ads ?? []).map((ad: AdRow) => (
                <li key={ad.id} className="px-5 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {ad.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Meta's thumbnail links expire
                      <img src={ad.thumbnailUrl} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />
                    ) : (
                      <span className="h-9 w-9 shrink-0 rounded-md bg-stone" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{ad.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {[ad.campaignName, ad.status ? adStatus(ad.status) : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
                    {([
                      [t("Spend"), data?.hasSpend ? cash(ad.spend) : "–"],
                      [t("Conversations"), count(Math.max(ad.conversations, ad.people), locale)],
                      [t("Qualified"), count(ad.qualified, locale)],
                      [t("Clients"), count(ad.won, locale)],
                      [t("Revenue"), cash(ad.revenue || null)],
                      [t("Per qualified"), cash(ad.costPerQualified, 2)],
                      [t("Per client"), cash(ad.costPerClient)],
                      ["CTR", percent(ad.ctr, locale, 2)],
                      [t("Frequency"), ad.frequency ? ad.frequency.toLocaleString(locale, { maximumFractionDigits: 1 }) : "–"],
                    ] as const).map(([name, value]) => (
                      <div key={name} className="min-w-0">
                        <dt className="truncate text-xs text-muted">{name}</dt>
                        <dd className="figure font-medium">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <div className="hidden xl:block">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr className="border-b border-border [&>th]:py-3">
                    <th className="px-5 py-2 font-medium">{t("Ad")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Spend")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Conversations")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Qualified")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Clients")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Revenue")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Per qualified")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Per client")}</th>
                    <th className="px-3 py-2 text-right font-medium">CTR</th>
                    <th className="px-5 py-2 text-right font-medium">{t("Frequency")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.ads ?? []).map((ad: AdRow) => (
                    <tr key={ad.id} className="border-b border-border last:border-0">
                      <td className="max-w-[280px] px-5 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {ad.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- Meta's thumbnail links expire
                            <img src={ad.thumbnailUrl} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />
                          ) : (
                            <span className="h-9 w-9 shrink-0 rounded-md bg-stone" />
                          )}
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{ad.name}</span>
                            <span className="block truncate text-xs text-muted">
                              {[ad.campaignName, ad.status ? adStatus(ad.status) : null].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="figure px-3 py-3 text-right">{data?.hasSpend ? cash(ad.spend) : "–"}</td>
                      <td className="figure px-3 py-3 text-right">{count(Math.max(ad.conversations, ad.people), locale)}</td>
                      <td className="figure px-3 py-3 text-right">{count(ad.qualified, locale)}</td>
                      <td className="figure px-3 py-3 text-right">{count(ad.won, locale)}</td>
                      <td className="figure px-3 py-3 text-right">{cash(ad.revenue || null)}</td>
                      <td className="figure px-3 py-3 text-right">{cash(ad.costPerQualified, 2)}</td>
                      <td className="figure px-3 py-3 text-right">{cash(ad.costPerClient)}</td>
                      <td className="figure px-3 py-3 text-right">{percent(ad.ctr, locale, 2)}</td>
                      <td className="figure px-5 py-3 text-right">{ad.frequency ? ad.frequency.toLocaleString(locale, { maximumFractionDigits: 1 }) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="panel p-5">
            <h2 className="panel-title">{t("Recommendations")}</h2>
            <p className="mt-1 text-xs text-muted">{t("From the last 7 days. Only your team sees them; the client's link shows the results.")}</p>
            {data && data.recommendations.length === 0 && (
              <p className="mt-4 text-sm text-muted">
                {noLinks ? t("Connect the ad account to get recommendations.") : t("Nothing to change right now.")}
              </p>
            )}
            <ul className="mt-4 space-y-4">
              {(data?.recommendations ?? []).map((item) => {
                const style = KIND_STYLE[item.kind];
                const canApply = data?.canManage && item.action && item.mode !== "RECOMMEND";
                return (
                  <li key={item.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
                    <p className={`text-xs font-semibold ${style.tone}`}>{t((style.label) as StaticMessageKey)}</p>
                    <p className="mt-1 truncate text-sm font-medium">{item.name}</p>
                    <p className="mt-1 text-sm text-muted">{reason(item)}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {canApply && (
                        <button
                          type="button"
                          className={`${primaryButtonClass} h-8 px-3 text-xs`}
                          disabled={busy !== null}
                          onClick={() => confirm(t("Apply this change in Meta now?")) && void post("/api/ads/recommendations", { id: item.id, decision: "apply" }, item.id)}
                        >
                          {busy === item.id ? t("Applying...") : t("Apply")}
                        </button>
                      )}
                      <a href={item.managerUrl} target="_blank" rel="noreferrer" className={quietButtonClass}>
                        {t("Open in Ads Manager")}
                      </a>
                      {data?.canManage && (
                        <button type="button" className={quietButtonClass} disabled={busy !== null} onClick={() => void post("/api/ads/recommendations", { id: item.id, decision: "dismiss" }, `dismiss:${item.id}`)}>
                          {t("Dismiss")}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {data && data.sources.some((source) => source.people > 0) && (
            <section className="panel p-5">
              <h2 className="panel-title">{t("Where the leads came from")}</h2>
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-1 font-medium">{t("Source")}</th>
                    <th className="py-1 text-right font-medium">{t("People")}</th>
                    <th className="py-1 text-right font-medium">{t("Qualified")}</th>
                    <th className="py-1 text-right font-medium">{t("Clients")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.map((source) => (
                    <tr key={source.source} className="border-t border-border">
                      <td className="py-2">{t(source.source === "ad" ? "Ads" : source.source === "campaign" ? "Comment campaigns" : "Organic")}</td>
                      <td className="figure py-2 text-right">{count(source.people, locale)}</td>
                      <td className="figure py-2 text-right">
                        {count(source.qualified, locale)} <span className="text-xs text-muted">{source.people ? percent(source.qualified / source.people, locale) : ""}</span>
                      </td>
                      <td className="figure py-2 text-right">{count(source.won, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {data && data.actions.length > 0 && (
            <section className="panel p-5">
              <h2 className="panel-title">{t("Changes made by Tessera")}</h2>
              <ul className="mt-3 space-y-3 text-sm">
                {data.actions.map((action) => (
                  <li key={action.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{action.objectName ?? "–"}</p>
                      <p className="text-xs text-muted">
                        {describeAction(action)} · {action.actor.startsWith("auto") ? t("automatic") : t("by a person")} ·{" "}
                        {new Date(action.createdAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        {action.status === "UNDONE" && ` · ${t("undone")}`}
                        {action.status === "FAILED" && ` · ${t("Meta refused: {reason}", { reason: action.error ?? "" })}`}
                      </p>
                    </div>
                    {action.canUndo && data.canManage && (
                      <button type="button" className={quietButtonClass} disabled={busy !== null} onClick={() => void post("/api/ads/actions", { id: action.id }, `undo:${action.id}`)}>
                        {t("Undo")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
