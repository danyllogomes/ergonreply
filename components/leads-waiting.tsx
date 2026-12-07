"use client";

/**
 * The first thing on the dashboard: leads that are waiting on a person.
 * Ready for the seller first, then the ones that asked for someone, then
 * direct messages nobody started the SDR on.
 */

import { useEffect, useState } from "react";
import type { QueuedLead } from "@/app/api/sdr/queue/route";
import { Paged } from "@/components/pagination";
import type { StaticMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";

const REASON: Record<QueuedLead["reason"], { label: StaticMessageKey; tone: string }> = {
  QUALIFIED: { label: "Ready for the seller", tone: "bg-success/10 text-success" },
  NEEDS_HUMAN: { label: "Needs a person", tone: "bg-warning/10 text-warning" },
  WAITING: { label: "Waiting for you to start", tone: "bg-stone text-muted" },
};

export default function LeadsWaiting({ accountId }: { accountId: string }) {
  const { t, locale } = useI18n();
  const [loaded, setLoaded] = useState<{ leads: QueuedLead[]; at: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sdr/queue")
      .then((response) => response.json())
      .then((payload) => {
        if (!cancelled && payload.success) setLoaded({ leads: payload.data.leads, at: Date.now() });
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const leads = (loaded?.leads ?? []).filter((lead) => accountId === "all" || lead.accountId === accountId);
  // Nobody waiting: the dashboard keeps its usual first row.
  if (!loaded || leads.length === 0) return null;

  const urgent = leads.filter((lead) => lead.reason === "QUALIFIED" || lead.reason === "NEEDS_HUMAN").length;
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  function waited(iso: string) {
    const minutes = Math.round((new Date(iso).getTime() - loaded!.at) / 60_000);
    if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 48) return relative.format(hours, "hour");
    return relative.format(Math.round(hours / 24), "day");
  }

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-5 py-4">
        <h2 className="panel-title">
          {t("Leads waiting for you")}
          <span className="figure ml-2 text-sm font-normal text-muted">{leads.length}</span>
        </h2>
        {urgent > 0 && (
          <p className="text-sm text-muted">
            {urgent === 1 ? t("1 ready for the seller") : t("{count} ready for the seller", { count: urgent })}
          </p>
        )}
      </div>
      <Paged items={leads} storageKey="dashboard-leads" defaultSize={5} sizes={[5, 10, 25]} resetKey={accountId} pagerClassName="border-t border-border px-5 py-3">
        {(page) => (
          <ul>
            {page.map((lead) => {
              const reason = REASON[lead.reason];
              return (
                <li key={lead.id} className="border-b border-border last:border-0">
                  <a
                    href={`/inbox?account=${lead.accountId}&lead=${encodeURIComponent(lead.igUserId)}`}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-surface-hover"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-stone text-xs font-semibold uppercase">
                      {(lead.username ?? "?").charAt(0)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {lead.username ? `@${lead.username}` : t("Unnamed profile")}
                        <span className="ml-2 font-normal text-muted">@{lead.account}</span>
                      </span>
                      <span className="block truncate text-xs text-muted">{lead.summary ?? lead.lastMessage ?? ""}</span>
                      <span className={`tag mt-1.5 sm:hidden ${reason.tone}`}>{t(reason.label)}</span>
                    </span>
                    <span className={`tag hidden shrink-0 sm:inline-flex ${reason.tone}`}>{t(reason.label)}</span>
                    <span className="hidden w-24 shrink-0 text-right text-xs text-muted sm:block">{waited(lead.lastMessageAt)}</span>
                    <span className="shrink-0 text-sm font-medium text-accent">{t("Open")}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </Paged>
    </section>
  );
}
