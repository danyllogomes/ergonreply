"use client";

/**
 * Dashboard Home Page
 *
 * Overview cards, 7-day chart, and recent activity feed.
 */

import { useI18n } from "@/lib/i18n/provider";
import { Suspense, useEffect, useState } from "react";
import { InstagramConnectNotice } from "@/components/instagram-connect-notice";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import StatCard from "@/components/stat-card";
import StatusBadge from "@/components/status-badge";
import LeadsWaiting from "@/components/leads-waiting";
import {
  AlertIcon,
  CursorIcon,
  MegaphoneIcon,
  PercentIcon,
  SendIcon,
  SkipIcon,
} from "@/components/icons";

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
  const { t, label } = useI18n();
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
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="panel rounded p-5 h-32">
              <div className="w-10 h-10 rounded bg-surface-hover" />
              <div className="mt-4 h-6 w-16 bg-surface-hover rounded" />
              <div className="mt-2 h-4 w-24 bg-surface-hover/60 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const maxDM = Math.max(...(stats?.dailyDMs.map((d) => d.count) ?? [1]), 1);

  const connectedCount = stats?.instagramAccounts.length ?? 0;

  return (
    <div className="space-y-8 rise-children">
      {/* The result of a connection that has just finished. */}
      <Suspense fallback={null}>
        <InstagramConnectNotice />
      </Suspense>
      {/* Greeting header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {t("Hello, {name}!", { name: stats?.userName ?? t("there") })}
          </h1>
          <p className="lede mt-2">
            {t(connectedCount === 1 ? "{count} connected account" : "{count} connected accounts", { count: connectedCount })}
            {" · "}
            {t(stats?.contactsCount === 1 ? "{count} contact" : "{count} contacts", { count: stats?.contactsCount ?? 0 })}
            {" · "}
            <a href="/logs" className="text-accent hover:underline">
              {t("See activity")}
            </a>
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

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        <StatCard
          label={t("Active Campaigns")}
          value={stats?.activeAutomations ?? 0}
          icon={<MegaphoneIcon />}
          tone="accent"
        />
        <StatCard label={t("DMs Sent")} value={stats?.dmsSentMonth ?? 0} icon={<SendIcon />} tone="green" />
        <StatCard label={t("Skipped")} value={stats?.dmsSkippedMonth ?? 0} icon={<SkipIcon />} tone="plain" />
        <StatCard label={t("Failed")} value={stats?.dmsFailedMonth ?? 0} icon={<AlertIcon />} tone="red" />
        <StatCard label={t("Clicks")} value={stats?.clicksThisMonth ?? 0} icon={<CursorIcon />} tone="sky" />
        <StatCard label={t("CTR")} value={`${stats?.ctrThisMonth ?? 0}%`} icon={<PercentIcon />} tone="yellow" />
      </div>


      {/* Chart + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-6 gap-4 sm:gap-6">
        {/* 7-Day Chart */}
        <div className="lg:col-span-3 panel rounded p-4 sm:p-6">
          <div className="mb-6 flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">{t("DMs — Last 7 Days")}</h2>
            <span className="figure text-2xl font-semibold tracking-tight text-foreground">
              {stats?.dmsSentWeek ?? 0}
            </span>
          </div>
          <div className="flex items-end gap-1.5 h-40 sm:gap-2">
            {stats?.dailyDMs.map((day, index) => (
              <div key={label(day.date)} className="group min-w-0 flex-1 h-full flex flex-col items-center gap-2">
                <span className="figure text-xs font-medium text-muted group-hover:text-foreground">{day.count}</span>
                {/* A percentage height needs a parent with a definite height, so
                    the bar sits in a wrapper that fills the column's free space. */}
                <div className="w-full min-h-0 flex-1 flex items-end">
                  <div
                    className={`grow-bar w-full min-h-[4px] rounded-t-md rounded-b-sm ${
                      index === (stats?.dailyDMs.length ?? 0) - 1
                        ? "bg-accent"
                        : "bg-accent/30 group-hover:bg-accent/60"
                    }`}
                    style={{
                      height: `${Math.max((day.count / maxDM) * 100, 4)}%`,
                      animationDelay: `${index * 50}ms`,
                    }}
                  />
                </div>
                {/* Seven labels share a phone's width, so they must not wrap. */}
                <span className="w-full truncate text-center text-[11px] text-muted">
                  {label(day.date)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Keywords */}
        <div className="lg:col-span-1 panel rounded p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground mb-4">{t("Top Keywords")}</h2>
          <div className="space-y-3">
            {stats?.topKeywords.length === 0 && (
              <p className="text-sm text-muted py-8">{t("No keyword matches yet")}</p>
            )}
            {stats?.topKeywords.map((keyword) => (
              <div key={keyword.keyword}>
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm font-medium text-foreground">
                    {keyword.keyword}
                  </span>
                  <span className="figure text-xs text-muted">{keyword.count}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-hover">
                  <div
                    className="h-full rounded-full bg-note-peach"
                    style={{
                      width: `${Math.max(
                        (keyword.count / Math.max(stats.topKeywords[0]?.count ?? 1, 1)) * 100,
                        6
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-2 panel rounded p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground mb-4">{t("Recent Activity")}</h2>
          <div className="space-y-3 max-h-60 overflow-y-auto">
            {stats?.recentLogs.length === 0 && (
              <p className="text-sm text-muted text-center py-8">{t("No activity yet")}</p>
            )}
            {stats?.recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-note-sky text-xs font-semibold uppercase text-note-sky-ink">
                  {(log.commenterName ?? "?").charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    @{log.commenterName ?? "unknown"}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {log.instagramAccount
                      ? `@${log.instagramAccount.username} · `
                      : ""}
                    {log.commentText}
                  </p>
                </div>
                <StatusBadge status={log.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
