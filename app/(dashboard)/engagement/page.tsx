"use client";

/**
 * Engagement
 *
 * Everyone who commented, wrote or clicked, ranked by how engaged they are,
 * each placed in the stage they are in right now.
 */

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import type { EngagementData } from "@/lib/engagement/data";
import type { Stage } from "@/lib/engagement/stage";

const STAGE_INFO: Record<Stage, { label: StaticMessageKey; hint: StaticMessageKey; tone: string; dot: string }> = {
  ready: {
    label: "Ready to buy",
    hint: "Clicked the link in the last 14 days, or the SDR qualified them.",
    tone: "bg-success/10 text-success",
    dot: "bg-success",
  },
  interested: {
    label: "Interested",
    hint: "Asked for an offer but has not clicked recently.",
    tone: "bg-accent-soft text-accent-hover",
    dot: "bg-accent",
  },
  engaged: {
    label: "Engaged",
    hint: "Interacts often, but never asked for an offer.",
    tone: "bg-note-sky text-[#0b5cab]",
    dot: "bg-[#0b5cab]",
  },
  new: {
    label: "New",
    hint: "Showed up for the first time this week.",
    tone: "bg-note-yellow/50 text-[#7a5a00]",
    dot: "bg-[#c99700]",
  },
  cooling: {
    label: "Cooling off",
    hint: "No sign of life for more than 30 days.",
    tone: "bg-surface-hover text-muted",
    dot: "bg-muted",
  },
};

const ORDER: Stage[] = ["ready", "interested", "engaged", "new", "cooling"];

export default function EngagementPage() {
  const { t, locale } = useI18n();
  const [data, setData] = useState<EngagementData | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage | "all">("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/engagement")
      .then((res) => res.json())
      .then((payload) => (payload.success ? setData(payload.data) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^@/, "");
    return (data?.contacts ?? []).filter(
      (contact) =>
        (stage === "all" || contact.stage === stage) &&
        (!needle || (contact.username ?? contact.igUserId).toLowerCase().includes(needle)),
    );
  }, [data, stage, query]);

  const number = (value: number) => value.toLocaleString(locale);
  const when = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });

  return (
    <div className="rise space-y-6">
      <div>
        <p className="lede">
          {t("Who is paying attention, and how close each person is to buying.")}
        </p>
        <p className="mt-2 text-sm text-muted">
          {t("Built from comments, messages, campaign replies and link clicks. Instagram does not tell apps who liked a post or who follows the account, so likes are not counted.")}
        </p>
      </div>

      <div className="rise-children grid grid-cols-2 gap-3 lg:grid-cols-5">
        {ORDER.map((id) => {
          const info = STAGE_INFO[id];
          const active = stage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setStage(active ? "all" : id)}
              aria-pressed={active}
              title={t(info.hint)}
              className={`panel p-4 text-left ${active ? "!border-foreground" : "hover:border-border-hover"}`}
            >
              <span className="flex items-center gap-2 text-xs font-medium text-muted">
                <span className={`h-2 w-2 rounded-full ${info.dot}`} />
                {t(info.label)}
              </span>
              <span className="figure mt-2 block text-2xl font-semibold tracking-tight">
                {data ? number(data.stages[id]) : "–"}
              </span>
              <span className="mt-1 block text-[11px] leading-4 text-muted">{t(info.hint)}</span>
            </button>
          );
        })}
      </div>

      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold tracking-tight">
            {stage === "all" ? t("Most engaged people") : t(STAGE_INFO[stage].label)}
            {data && <span className="ml-2 text-sm font-normal text-muted">{number(rows.length)}</span>}
          </h2>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search by @username")}
            className="w-full max-w-56 border border-border bg-surface px-3 py-1.5 text-sm"
          />
        </div>

        {failed && <p className="px-5 py-10 text-center text-sm text-error">{t("Could not load engagement. Try again in a moment.")}</p>}
        {!failed && !data && <div className="loading-block m-5 h-40" />}
        {data && rows.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-muted">
            {data.total === 0
              ? t("Nobody yet. As soon as people comment or write to a connected account, they show up here.")
              : t("Nobody matches this filter.")}
          </p>
        )}

        {data && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted">
                  <th className="px-5 py-3 font-medium">{t("Person")}</th>
                  <th className="px-3 py-3 font-medium">{t("Stage")}</th>
                  <th className="px-3 py-3 font-medium">{t("Engagement")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Comments")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Messages")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Requests")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Clicks")}</th>
                  <th className="px-5 py-3 text-right font-medium">{t("Last seen")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((contact) => {
                  const info = STAGE_INFO[contact.stage];
                  const name = contact.username ?? contact.igUserId;
                  return (
                    <tr key={contact.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-note-peach text-xs font-semibold uppercase">
                            {name.charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {contact.username ? `@${contact.username}` : t("Unnamed profile")}
                            </p>
                            <p className="truncate text-xs text-muted">@{contact.account}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${info.tone}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} />
                          {t(info.label)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-hover">
                            <div className="h-full rounded-full bg-accent" style={{ width: `${contact.score}%` }} />
                          </div>
                          <span className="figure w-7 text-xs text-muted">{contact.score}</span>
                        </div>
                      </td>
                      <td className="figure px-3 py-3 text-right">{number(contact.comments)}</td>
                      <td className="figure px-3 py-3 text-right">{number(contact.messages)}</td>
                      <td className="figure px-3 py-3 text-right">{number(contact.requests)}</td>
                      <td className="figure px-3 py-3 text-right">{number(contact.clicks)}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right text-muted">{when(contact.lastSeenAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
