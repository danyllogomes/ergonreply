"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { count, money, percent } from "@/components/results-ui";
import Select from "@/components/ui/select";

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
        <div className="flex flex-wrap items-end gap-3">
          {accounts.length > 1 && <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} />}
          <Select
            aria-label={t("Period")}
            value={String(days)}
            onChange={(next) => setDays(Number(next))}
            options={[7, 30, 90, 365].map((value) => ({ value: String(value), label: t("Last {count} days", { count: value }) }))}
            className="min-w-44"
          />
        </div>
      </div>

      {/* The funnel as one mosaic; a tile filters the list by its stage. */}
      <div className="mosaic grid-cols-2 sm:grid-cols-4 xl:grid-cols-7">
        {steps.map(([label, value, id], index) => (
          <button
            key={label}
            type="button"
            onClick={() => setStage(stage === id ? "all" : id)}
            aria-pressed={stage === id && id !== "all"}
            className={`relative flex min-h-[104px] flex-col px-4 py-4 text-left ${stage === id && id !== "all" ? "!bg-stone" : "hover:!bg-surface-hover"}`}
          >
            {stage === id && id !== "all" && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-accent" />}
            <span className="text-[13px] font-medium text-muted">{label}</span>
            <span className="figure-display mt-auto block pt-3 text-[28px] font-semibold leading-none text-foreground">{data ? count(value ?? 0, locale) : "–"}</span>
            {/* Always present, so every figure in the row sits on the same line. */}
            <span className="mt-2 block h-4 text-xs text-muted">
              {index > 0 && index < 5 && funnel && funnel.people > 0 ? percent((value ?? 0) / funnel.people, locale) : ""}
            </span>
          </button>
        ))}
        <div className="col-span-2 flex min-h-[104px] flex-col px-4 py-4 sm:col-span-4 xl:col-span-1">
          <span className="text-[13px] font-medium text-muted">{t("Revenue")}</span>
          <span className="figure-display mt-auto block pt-3 text-[28px] font-semibold leading-none text-foreground">{data ? cash(funnel?.revenue ?? 0) : "–"}</span>
          <span aria-hidden className="mt-2 block h-4" />
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="panel-title">
            {t("Leads")}
            {data && <span className="ml-2 text-sm font-normal text-muted">{count(rows.length, locale)}</span>}
          </h2>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Select
              size="sm"
              aria-label={t("Source")}
              value={source}
              onChange={(next) => setSource(next as Lead["source"] | "all")}
              options={[
                { value: "all", label: t("All sources") },
                ...(Object.keys(SOURCES) as Lead["source"][]).map((id) => ({ value: id, label: t((SOURCES[id]) as StaticMessageKey) })),
              ]}
              className="min-w-40"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search by @username or phone")}
              aria-label={t("Search by @username or phone")}
              className="ui-field h-8 w-full px-3 text-[13px] sm:w-60"
            />
          </div>
        </div>
        {!data ? (
          <div className="space-y-2 p-5" aria-busy="true">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="loading-block h-11 rounded-md bg-stone" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted">{t("No lead in this period.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((lead) => (
              <li key={lead.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button type="button" onClick={() => setOpened(opened === lead.id ? null : lead.id)} className="min-w-0 flex-1 text-left">
                    <span className="flex items-center gap-2">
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
                  <Select
                    size="sm"
                    aria-label={t("Stage")}
                    value={lead.stage}
                    onChange={(next) => void change(lead, { stage: next as Stage })}
                    options={STAGES.map(([id, label]) => ({ value: id, label: t((label) as StaticMessageKey) }))}
                    className="w-36"
                  />
                  {lead.stage === "WON" && (
                    <input
                      inputMode="decimal"
                      defaultValue={lead.dealValue ?? ""}
                      placeholder={t("Sale value")}
                      aria-label={t("Sale value")}
                      className="ui-field h-8 w-32 px-2.5 text-[13px]"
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
                      className="ui-field h-8 w-44 px-2.5 text-[13px]"
                      onBlur={(event) => void change(lead, { lostReason: event.target.value.trim() || null })}
                    />
                  )}
                </div>
                {opened === lead.id && (
                  <div className="mt-3 grid gap-2 rounded-lg bg-stone/50 p-4 text-sm">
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
                        className="ui-field h-8 w-48 px-2.5 text-[13px]"
                        onBlur={(event) => event.target.value.trim() !== (lead.phone ?? "") && void change(lead, { phone: event.target.value.trim() || null })}
                      />
                    </label>
                    <Link href={`/inbox?account=${lead.instagramAccountId}&lead=${encodeURIComponent(lead.igUserId)}`} className="text-xs font-medium text-accent underline-offset-4 hover:underline">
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
