"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { count, money, percent } from "@/components/results-ui";

type Stage = "NEW" | "QUALIFIED" | "IN_CRM" | "NEGOTIATING" | "WON" | "LOST";

interface Lead {
  id: string;
  igUserId: string;
  instagramAccountId: string;
  username: string | null;
  phone: string | null;
  stage: Stage;
  stageAt: string | null;
  dealValue: number | null;
  lostReason: string | null;
  crmSentAt: string | null;
  firstSeenAt: string;
  source: "ad" | "campaign" | "link" | "comment" | "direct";
  adName: string | null;
  campaign: string | null;
  adRef: string | null;
  sdrStatus: string | null;
  summary: string | null;
  answers: Array<{ question?: string; answer?: string }>;
  topic: string | null;
}

interface Data {
  days: number;
  leads: Lead[];
  funnel: { people: number; qualified: number; inCrm: number; negotiating: number; won: number; lost: number; revenue: number };
}

const STAGES: Array<[Stage, string]> = [
  ["NEW", "New"],
  ["QUALIFIED", "Qualified"],
  ["IN_CRM", "In the CRM"],
  ["NEGOTIATING", "Negotiating"],
  ["WON", "Client"],
  ["LOST", "Lost"],
];

const SOURCES: Record<Lead["source"], string> = {
  ad: "Ad",
  campaign: "Comment campaign",
  link: "ig.me link",
  comment: "Comment",
  direct: "Direct",
};

const STAGE_DOT: Record<Stage, string> = {
  NEW: "bg-border",
  QUALIFIED: "bg-ai",
  IN_CRM: "bg-accent",
  NEGOTIATING: "bg-warning",
  WON: "bg-success",
  LOST: "bg-error",
};

export default function LeadsPage() {
  const { t, locale } = useI18n();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState("all");
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Data | null>(null);
  const [stage, setStage] = useState<Stage | "all">("all");
  const [source, setSource] = useState<Lead["source"] | "all">("all");
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  const [currency, setCurrency] = useState("BRL");

  useEffect(() => {
    fetch("/api/instagram/accounts")
      .then((res) => res.json())
      .then((payload) => setAccounts(payload.data?.instagramAccounts ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (accountId === "all") return;
    fetch(`/api/business?instagramAccountId=${accountId}`)
      .then((res) => res.json())
      .then((payload) => payload.success && setCurrency(payload.data.currency))
      .catch(() => undefined);
  }, [accountId]);

  const load = useCallback(() => {
    const params = new URLSearchParams({ days: String(days) });
    if (accountId !== "all") params.set("instagramAccountId", accountId);
    return fetch(`/api/leads?${params}`)
      .then((res) => res.json())
      .then((payload) => payload.success && setData(payload.data))
      .catch(() => undefined);
  }, [accountId, days]);

  useEffect(() => {
    void load();
  }, [load]);

  async function change(lead: Lead, changes: Partial<Pick<Lead, "stage" | "dealValue" | "lostReason" | "phone">>) {
    setData((current) => current && { ...current, leads: current.leads.map((item) => (item.id === lead.id ? { ...item, ...changes } : item)) });
    await fetch("/api/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: lead.id, ...changes }),
    });
  }

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^@/, "");
    return (data?.leads ?? []).filter(
      (lead) =>
        (stage === "all" || lead.stage === stage) &&
        (source === "all" || lead.source === source) &&
        (!needle || (lead.username ?? "").toLowerCase().includes(needle) || (lead.phone ?? "").includes(needle)),
    );
  }, [data, stage, source, query]);

  const funnel = data?.funnel;
  const cash = (value: number | null) => money(value, currency, locale);
  const steps: Array<[string, number | undefined, Stage | "all"]> = [
    [t("People"), funnel?.people, "all"],
    [t("Qualified"), funnel?.qualified, "QUALIFIED"],
    [t("In the CRM"), funnel?.inCrm, "IN_CRM"],
    [t("Negotiating"), funnel?.negotiating, "NEGOTIATING"],
    [t("Clients"), funnel?.won, "WON"],
    [t("Lost"), funnel?.lost, "LOST"],
  ];

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted">{t("Each lead from the first message to the sale. The SDR and the CRM move them; you can too.")}</p>
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 1 && <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} />}
          <select className="border border-border bg-surface px-2.5 py-1.5 text-sm" value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label={t("Period")}>
            {[7, 30, 90, 365].map((value) => (
              <option key={value} value={value}>
                {t("Last {count} days", { count: value })}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rise-children grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {steps.map(([label, value, id], index) => (
          <button
            key={label}
            type="button"
            onClick={() => setStage(stage === id ? "all" : id)}
            aria-pressed={stage === id && id !== "all"}
            className={`panel p-4 text-left ${stage === id && id !== "all" ? "!border-foreground" : "hover:border-border-hover"}`}
          >
            <span className="text-xs font-medium text-muted">{label}</span>
            <span className="figure mt-2 block text-2xl font-semibold tracking-tight">{data ? count(value ?? 0, locale) : "–"}</span>
            {index > 0 && index < 5 && funnel && funnel.people > 0 && (
              <span className="mt-1 block text-xs text-muted">{percent((value ?? 0) / funnel.people, locale)}</span>
            )}
          </button>
        ))}
        <div className="panel p-4">
          <span className="text-xs font-medium text-muted">{t("Revenue")}</span>
          <span className="figure mt-2 block text-2xl font-semibold tracking-tight">{data ? cash(funnel?.revenue ?? 0) : "–"}</span>
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold tracking-tight">
            {t("Leads")}
            {data && <span className="ml-2 text-sm font-normal text-muted">{count(rows.length, locale)}</span>}
          </h2>
          <div className="flex flex-wrap gap-2">
            <select className="border border-border bg-surface px-2.5 py-1.5 text-sm" value={source} onChange={(event) => setSource(event.target.value as Lead["source"] | "all")} aria-label={t("Source")}>
              <option value="all">{t("All sources")}</option>
              {(Object.keys(SOURCES) as Lead["source"][]).map((id) => (
                <option key={id} value={id}>
                  {t((SOURCES[id]) as StaticMessageKey)}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search by @username or phone")}
              className="w-full max-w-56 border border-border bg-surface px-3 py-1.5 text-sm"
            />
          </div>
        </div>
        {data && rows.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted">{t("No lead in this period.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((lead) => (
              <li key={lead.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button type="button" onClick={() => setOpened(opened === lead.id ? null : lead.id)} className="min-w-0 flex-1 text-left">
                    <span className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${STAGE_DOT[lead.stage]}`} />
                      <span className="truncate font-medium">{lead.username ? `@${lead.username}` : lead.igUserId}</span>
                      {lead.phone && <span className="truncate text-xs text-muted">{lead.phone}</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {t((SOURCES[lead.source]) as StaticMessageKey)}
                      {lead.adName ? `: ${lead.adName}` : lead.campaign ? `: ${lead.campaign}` : lead.adRef ? `: ${lead.adRef}` : ""}
                      {" · "}
                      {new Date(lead.firstSeenAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                      {lead.crmSentAt ? ` · ${t("sent to the CRM")}` : ""}
                    </span>
                  </button>
                  <select
                    className="border border-border bg-surface px-2 py-1 text-sm"
                    value={lead.stage}
                    onChange={(event) => void change(lead, { stage: event.target.value as Stage })}
                    aria-label={t("Stage")}
                  >
                    {STAGES.map(([id, label]) => (
                      <option key={id} value={id}>
                        {t((label) as StaticMessageKey)}
                      </option>
                    ))}
                  </select>
                  {lead.stage === "WON" && (
                    <input
                      inputMode="decimal"
                      defaultValue={lead.dealValue ?? ""}
                      placeholder={t("Sale value")}
                      aria-label={t("Sale value")}
                      className="w-32 border border-border bg-surface px-2 py-1 text-sm"
                      onBlur={(event) => {
                        const value = event.target.value.trim() ? Number(event.target.value.replace(/\./g, "").replace(",", ".")) : null;
                        if (value === null || Number.isFinite(value)) void change(lead, { dealValue: value });
                      }}
                    />
                  )}
                  {lead.stage === "LOST" && (
                    <input
                      defaultValue={lead.lostReason ?? ""}
                      placeholder={t("Why it was lost")}
                      aria-label={t("Why it was lost")}
                      className="w-44 border border-border bg-surface px-2 py-1 text-sm"
                      onBlur={(event) => void change(lead, { lostReason: event.target.value.trim() || null })}
                    />
                  )}
                </div>
                {opened === lead.id && (
                  <div className="mt-3 grid gap-2 rounded-lg border border-border p-3 text-sm">
                    {lead.summary && <p>{lead.summary}</p>}
                    {lead.topic && <p className="text-xs text-muted">{t("Topic: {topic}", { topic: lead.topic })}</p>}
                    {lead.answers.length > 0 && (
                      <ul className="grid gap-1 text-xs">
                        {lead.answers.map((item, index) => (
                          <li key={index}>
                            <span className="text-muted">{item.question}</span> {item.answer}
                          </li>
                        ))}
                      </ul>
                    )}
                    <label className="flex items-center gap-2 text-xs text-muted">
                      WhatsApp
                      <input
                        defaultValue={lead.phone ?? ""}
                        className="w-48 border border-border bg-surface px-2 py-1 text-sm text-foreground"
                        onBlur={(event) => event.target.value.trim() !== (lead.phone ?? "") && void change(lead, { phone: event.target.value.trim() || null })}
                      />
                    </label>
                    <Link href={`/inbox?account=${lead.instagramAccountId}&lead=${encodeURIComponent(lead.igUserId)}`} className="text-xs font-medium text-accent hover:underline">
                      {t("Open the conversation")}
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
