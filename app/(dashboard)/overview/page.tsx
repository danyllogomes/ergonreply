"use client";

/**
 * Instagram Overview Page
 *
 * Aggregate reach/engagement across your recent posts, plus a per-post table.
 * Views / reach / saved / shares come from Instagram media insights (requires
 * the insights permission); likes and comments are always available.
 */

import { ConnectInstagramButton } from "@/components/connect-instagram";
import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import AccountSelect from "@/components/account-select";
import StatCard from "@/components/stat-card";
import { ProfileCard } from "@/components/profile-card";
import FollowerChart from "@/components/follower-chart";
import { ActivityChart, NewContactsChart, PostsChart, ReachChart } from "@/components/overview-charts";
import type { OverviewResponse } from "@/app/api/instagram/overview/route";
import { PeriodPicker, periodQuery, usePeriod } from "@/components/period-picker";

function formatNumber(n: number | null, locale: Locale): string {
  if (n === null) return "–";
  // "48,2 mil" in Portuguese, "48.2K" in English: the locale decides.
  if (n >= 10_000) return n.toLocaleString(locale, { notation: "compact", maximumFractionDigits: 1 });
  return n.toLocaleString(locale);
}

function formatDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  return d.toLocaleDateString(locale, { month: "short", day: "numeric" });
}

export default function OverviewPage() {
  const { t, locale } = useI18n();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [period, setPeriod] = usePeriod();
  const query = periodQuery(period);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedAccountId !== "all") {
      params.set("instagramAccountId", selectedAccountId);
    }
    fetch(`/api/instagram/overview?${params}&${query}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.success) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Failed to load overview");
        }
      })
      .catch(() => setError("Failed to load overview"))
      .finally(() => setLoading(false));
  }, [selectedAccountId, query]);

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
  }

  function handlePeriodChange(next: typeof period) {
    if (periodQuery(next) === query) return;
    setLoading(true);
    setPeriod(next);
  }

  if (loading) {
    return (
      <div className="space-y-8" aria-busy="true">
        <div className="loading-block h-[76px] max-w-2xl rounded-[10px] bg-stone" />
        <div className="mosaic grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="min-h-[104px] px-5 py-4">
              <div className="loading-block h-3.5 w-20 rounded bg-stone" />
              <div className="loading-block mt-7 h-7 w-16 rounded bg-stone" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel px-6 py-10 text-center">
        <p className="text-sm text-error">{error === "Failed to load overview" ? t("Failed to load overview") : error}</p>
        {error.includes("connect") && (
          <ConnectInstagramButton className="btn btn-primary mt-4">
            {t("Connect Instagram")}
          </ConnectInstagramButton>
        )}
      </div>
    );
  }

  if (!data) return null;

  const { totals, posts, accounts, insightsAvailable, followers, followerHistory } =
    data;
  const daily = data.daily ?? [];
  const received = daily.reduce(
    (sum, d) => ({
      comments: sum.comments + d.comments,
      messages: sum.messages + d.messages,
      people: sum.people + d.newContacts,
    }),
    { comments: 0, messages: 0, people: 0 }
  );

  return (
    <div className="space-y-8">
      {data.limitations?.map(note => <p key={note} className="text-sm text-muted">{note}</p>)}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <ProfileCard accountId={data.account.id} username={data.account.username} followers={followers} />
        <div className="flex shrink-0 flex-wrap items-start justify-end gap-x-4 gap-y-3">
          <PeriodPicker value={period} onChange={handlePeriodChange} />
          {accounts.length > 1 && (
            <AccountSelect
              accounts={accounts.map((a) => ({
                id: a.id,
                username: a.username,
                instagramId: a.id,
              }))}
              value={selectedAccountId}
              onChange={handleAccountChange}
            />
          )}
        </div>
      </div>

      {!insightsAvailable && (
        <div className="panel border-l-[3px] border-l-warning p-5">
          <p className="text-sm text-foreground">
            {t("Views, reach, saved and shares need the insights permission.")}
          </p>
          <p className="text-sm text-muted mt-1">
            {t("Reconnect your account to grant it. Likes and comments show in the meantime.")}
          </p>
          <ConnectInstagramButton className="mt-3 inline-block text-sm text-accent hover:underline">
            {t("Reconnect Instagram")}
          </ConnectInstagramButton>
        </div>
      )}

      {/* Aggregate totals */}
      <div className="mosaic grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label={t("Views")} value={formatNumber(totals.views, locale)} />
        <StatCard label={t("Reach")} value={formatNumber(totals.reach, locale)} />
        <StatCard label={t("Likes")} value={formatNumber(totals.likes, locale)} />
        <StatCard label={t("Comments")} value={formatNumber(totals.comments, locale)} />
        <StatCard label={t("Saved")} value={formatNumber(totals.saved, locale)} />
        <StatCard label={t("Shares")} value={formatNumber(totals.shares, locale)} />
      </div>

      {/* What came in over the last 30 days, from the recorded contacts. */}
      {daily.length > 0 && (
        <>
          <div className="mosaic grid-cols-1 sm:grid-cols-3">
            <StatCard label={t("Direct messages received")} value={formatNumber(received.messages, locale)} />
            <StatCard label={t("Comments received")} value={formatNumber(received.comments, locale)} />
            <StatCard label={t("New people")} value={formatNumber(received.people, locale)} />
          </div>
          <ActivityChart data={daily} />
          <ReachChart data={data.dailyReach ?? []} />
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <NewContactsChart data={daily} />
            <FollowerChart data={followerHistory} followers={followers} />
          </div>
        </>
      )}
      {daily.length === 0 && <FollowerChart data={followerHistory} followers={followers} />}

      <PostsChart posts={posts} />

      {/* Per-post table */}
      <div className="panel p-5 sm:p-6">
        <h2 className="panel-title mb-4">{t("Posts")}</h2>
        {posts.length === 0 ? (
          <p className="text-sm text-muted py-8 text-center">{t("No posts found")}</p>
        ) : (
          // Eight metric columns can't compress into a phone; let the table keep
          // its natural width and scroll inside the panel instead.
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t("Post")}</th>
                  <th className="py-2 px-3 font-medium text-right">{t("Views")}</th>
                  <th className="py-2 px-3 font-medium text-right">{t("Reach")}</th>
                  <th className="py-2 px-3 font-medium text-right">{t("Likes")}</th>
                  <th className="py-2 px-3 font-medium text-right">{t("Comments")}</th>
                  <th className="py-2 px-3 font-medium text-right">{t("Saved")}</th>
                  <th className="py-2 px-3 font-medium text-right">{t("Shares")}</th>
                  <th className="py-2 pl-3 font-medium text-right">{t("Date")}</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-border last:border-0"
                  >
                    <td className="py-3 pr-4 max-w-xs">
                      {p.permalink ? (
                        <a
                          href={p.permalink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground hover:text-accent truncate block"
                        >
                          {p.caption || t("{type} post", { type: p.mediaType })}
                        </a>
                      ) : (
                        <span className="text-foreground truncate block">
                          {p.caption || t("{type} post", { type: p.mediaType })}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-muted">
                      {formatNumber(p.views, locale)}
                    </td>
                    <td className="py-3 px-3 text-right text-muted">
                      {formatNumber(p.reach, locale)}
                    </td>
                    <td className="py-3 px-3 text-right text-muted">
                      {formatNumber(p.likes, locale)}
                    </td>
                    <td className="py-3 px-3 text-right text-muted">
                      {formatNumber(p.comments, locale)}
                    </td>
                    <td className="py-3 px-3 text-right text-muted">
                      {formatNumber(p.saved, locale)}
                    </td>
                    <td className="py-3 px-3 text-right text-muted">
                      {formatNumber(p.shares, locale)}
                    </td>
                    <td className="py-3 pl-3 text-right text-muted">
                      {formatDate(p.timestamp, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
