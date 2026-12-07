"use client";

/**
 * Dashboard Home Page
 *
 * Who is waiting, this month's figures as one mosaic, the last seven days,
 * the keywords that matched most, and the latest deliveries.
 */

import { useI18n } from "@/lib/i18n/provider";
import { Suspense, useEffect, useState } from "react";
import { InstagramConnectNotice } from "@/components/instagram-connect-notice";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import StatCard from "@/components/stat-card";
import StatusBadge from "@/components/status-badge";
import LeadsWaiting from "@/components/leads-waiting";
import Link from "next/link";

interface DashboardStats {
  userName: string | null;
  contactsCount: number;
  totalAutomations: number;
  activeAutomations: number;
  dmsSentToday: number;
  dmsSentWeek: number;
  dmsSentMonth: number;
  dmsSkippedMonth: number;
  dmsFailedMonth: number;
  totalDMs: number;
  clicksThisMonth: number;
  totalClicks: number;
  ctrThisMonth: number;
  instagramAccounts: AccountOption[];
  selectedInstagramAccountId: string | null;
  topKeywords: { keyword: string; count: number }[];
  dailyDMs: { date: string; count: number }[];
  recentLogs: Array<{
    id: string;
    commenterName: string | null;
    commentText: string;
    status: string;
    createdAt: string;
    automation: { name: string };
    instagramAccount?: { username: string };
  }>;
}

export default function DashboardPage() {
  const { t, label, locale } = useI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState("all");

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedAccountId !== "all") {
      params.set("instagramAccountId", selectedAccountId);
    }

    fetch(`/api/dashboard/stats${params.size ? `?${params}` : ""}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setStats(data.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedAccountId]);

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
  }

  if (loading) {
    return (
      <div className="space-y-8" aria-busy="true" aria-label={t("Loading")}>
        <div className="space-y-3">
          <div className="loading-block h-8 w-64 rounded-md bg-stone" />
          <div className="loading-block h-4 w-80 max-w-full rounded bg-stone" />
        </div>
        <div className="mosaic grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="min-h-[104px] px-5 py-4">
              <div className="loading-block h-3.5 w-24 rounded bg-stone" />
              <div className="loading-block mt-7 h-7 w-16 rounded bg-stone" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const maxDM = Math.max(...(stats?.dailyDMs.map((d) => d.count) ?? [1]), 1);
  const topCount = Math.max(stats?.topKeywords[0]?.count ?? 1, 1);
  const connectedCount = stats?.instagramAccounts.length ?? 0;
  const contacts = (stats?.contactsCount ?? 0).toLocaleString(locale);

  return (
    <div className="space-y-8 rise-children">
      {/* The result of a connection that has just finished. */}
      <Suspense fallback={null}>
        <InstagramConnectNotice />
      </Suspense>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="page-title text-foreground">
            {t("Hello, {name}!", { name: stats?.userName ?? t("there") })}
          </h2>
          <p className="mt-2 text-[15px] text-muted">
            {t(connectedCount === 1 ? "{count} connected account" : "{count} connected accounts", { count: connectedCount })}
            {", "}
            {t(stats?.contactsCount === 1 ? "{count} contact" : "{count} contacts", { count: contacts })}
            <Link href="/logs" className="ml-3 font-medium text-accent underline-offset-4 hover:underline">
              {t("See DM logs")}
            </Link>
          </p>
        </div>
        {stats && stats.instagramAccounts.length > 1 && (
          <AccountSelect
            accounts={stats.instagramAccounts}
            value={selectedAccountId}
            onChange={handleAccountChange}
          />
        )}
      </div>

      <LeadsWaiting accountId={selectedAccountId} />

      {/* This month's figures: one mosaic, one tile each. */}
      <section aria-label={t("This month")}>
        <div className="mosaic grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
          <StatCard label={t("Active Campaigns")} value={stats?.activeAutomations ?? 0} note={t("{count} in total", { count: stats?.totalAutomations ?? 0 })} />
          <StatCard label={t("DMs Sent")} value={stats?.dmsSentMonth ?? 0} note={t("This month")} />
          <StatCard label={t("Skipped DMs")} value={stats?.dmsSkippedMonth ?? 0} note={t("This month")} />
          <StatCard label={t("Failed DMs")} value={stats?.dmsFailedMonth ?? 0} note={t("This month")} tone="red" />
          <StatCard label={t("Clicks")} value={stats?.clicksThisMonth ?? 0} note={t("This month")} />
          <StatCard label={t("CTR")} value={`${(stats?.ctrThisMonth ?? 0).toLocaleString(locale, { maximumFractionDigits: 1 })}%`} note={t("Clicks per DM sent")} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 sm:gap-6">
        {/* Last seven days: grey bars (3:1 on the card), today in basalt. */}
        <section className="panel p-5 sm:p-6 lg:col-span-8">
          <div className="mb-6 flex items-baseline justify-between gap-3">
            <h2 className="panel-title">{t("DMs in the last 7 days")}</h2>
            <span className="figure-display text-2xl font-semibold text-foreground">
              {(stats?.dmsSentWeek ?? 0).toLocaleString(locale)}
            </span>
          </div>
          <div className="flex h-44 items-end gap-2 sm:gap-3">
            {stats?.dailyDMs.map((day, index) => {
              const today = index === (stats?.dailyDMs.length ?? 0) - 1;
              return (
                <div key={day.date} className="group flex h-full min-w-0 flex-1 flex-col items-center gap-2">
                  <span className={`figure text-xs ${today ? "font-semibold text-foreground" : "text-muted group-hover:text-foreground"}`}>{day.count}</span>
                  {/* A percentage height needs a parent with a definite height, so
                      the bar sits in a wrapper that fills the column's free space. */}
                  <div className="flex min-h-0 w-full flex-1 items-end">
                    <div
                      className={`grow-bar min-h-[4px] w-full rounded-t-[4px] ${
                        today ? "bg-foreground" : "bg-control group-hover:bg-muted"
                      }`}
                      style={{
                        height: `${Math.max((day.count / maxDM) * 100, 4)}%`,
                        animationDelay: `${index * 40}ms`,
                      }}
                    />
                  </div>
                  {/* Seven labels share a phone's width, so they must not wrap. */}
                  <span className={`w-full truncate text-center text-[11px] ${today ? "font-medium text-foreground" : "text-muted"}`}>
                    {label(day.date)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel p-5 sm:p-6 lg:col-span-4">
          <h2 className="panel-title mb-4">{t("Top Keywords")}</h2>
          {stats?.topKeywords.length === 0 ? (
            <p className="py-8 text-sm text-muted">{t("No keyword matches yet")}</p>
          ) : (
            <ol className="space-y-3.5">
              {stats?.topKeywords.map((keyword) => (
                <li key={keyword.keyword}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="keyword truncate text-[13px]">{keyword.keyword}</span>
                    <span className="figure text-sm text-muted">{keyword.count.toLocaleString(locale)}</span>
                  </div>
                  <div
                    aria-hidden
                    className="mt-2 h-1 rounded-full bg-foreground/70"
                    style={{ width: `${Math.max((keyword.count / topCount) * 100, 4)}%` }}
                  />
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="panel lg:col-span-12">
          <div className="flex items-baseline justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
            <h2 className="panel-title">{t("Recent Activity")}</h2>
            <Link href="/logs" className="text-sm font-medium text-accent underline-offset-4 hover:underline">
              {t("See DM logs")}
            </Link>
          </div>
          {stats?.recentLogs.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted">{t("No activity yet")}</p>
          ) : (
            <ul>
              {stats?.recentLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-center gap-3 border-b border-border px-5 py-3 last:border-0 sm:px-6"
                >
                  <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-stone text-xs font-semibold uppercase text-foreground">
                    {(log.commenterName ?? "?").charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,12rem)] sm:items-center sm:gap-4">
                    <p className="truncate text-sm font-medium text-foreground">
                      @{log.commenterName ?? "unknown"}
                    </p>
                    <p className="truncate text-xs text-muted sm:text-sm sm:text-foreground">
                      {log.commentText}
                    </p>
                    <p className="hidden min-w-0 text-sm sm:block">
                      <span className="block truncate text-foreground">{log.automation.name}</span>
                      {log.instagramAccount && (
                        <span className="block truncate text-xs text-muted">@{log.instagramAccount.username}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex w-[108px] shrink-0 justify-end">
                    <StatusBadge status={log.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
