"use client";

/**
 * Engagement
 *
 * Everyone who commented, wrote or clicked, each with the stage they are in,
 * what to do about them now, and how long Instagram still lets you write.
 */

import { PersonAvatar } from "@/components/person-avatar";
import { Paged } from "@/components/pagination";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import type { EngagementData } from "@/lib/engagement/data";
import type { Stage } from "@/lib/engagement/stage";
import { ACTIONS, type NextAction } from "@/lib/engagement/action";
import { EngagementCharts, INTENT_INFO } from "@/components/engagement-charts";
import { PeriodPicker, periodQuery, usePeriod } from "@/components/period-picker";
import Select from "@/components/ui/select";

const ACTION_INFO: Record<NextAction, { label: StaticMessageKey; hint: StaticMessageKey; tone: string }> = {
  call_now: {
    label: "Call now",
    hint: "Ready to buy and the 24-hour window is open: a seller should write now.",
    tone: "bg-accent text-on-accent",
  },
  resend: {
    label: "Resend the offer",
    hint: "Asked for the offer, never clicked, and can still be reached.",
    tone: "bg-accent-soft text-accent",
  },
  start_sdr: {
    label: "Start the SDR",
    hint: "Wrote in the last 24 hours and nobody is on it.",
    tone: "bg-ai-soft text-ai",
  },
  with_sdr: {
    label: "SDR is on it",
    hint: "The SDR is talking to them. Nothing to do.",
    tone: "bg-ai-soft text-ai",
  },
  private_reply: {
    label: "Reply to the comment",
    hint: "Commented in the last 7 days and got no DM: one private reply is left.",
    tone: "bg-stone text-foreground",
  },
  wait: {
    label: "Wait for a new sign",
    hint: "Instagram no longer lets you write. They need to comment or write again.",
    tone: "bg-stone text-muted",
  },
  leave: {
    label: "Leave them be",
    hint: "Said no, only chats about other things, or has been quiet for more than 30 days.",
    tone: "bg-stone text-muted",
  },
};
/** How an action reads when the account's proactive SDR carries it out. */
const SDR_DOES: Partial<Record<NextAction, { label: StaticMessageKey; hint: StaticMessageKey }>> = {
  start_sdr: { label: "SDR is joining", hint: "The proactive SDR joins this conversation by itself within minutes." },
  resend: { label: "SDR will remind", hint: "The proactive SDR sends one reminder before the window closes, between 8 am and 9 pm." },
  with_sdr: { label: "SDR is on it", hint: "The SDR is talking to them. Nothing to do." },
  private_reply: {
    label: "SDR read the comment",
    hint: "The proactive SDR answers by itself the comments that show buying intent. It found none in this one.",
  },
};
const OUTSIDE_AI: { label: StaticMessageKey; hint: StaticMessageKey } = {
  label: "Friend",
  hint: "Marked as a friend: no automatic message goes to them and they are not a lead.",
};
const URGENCY = new Map(ACTIONS.map((action, index) => [action, index]));
// Where each action is carried out.
const IN_INBOX = new Set<NextAction>(["call_now", "resend", "start_sdr", "with_sdr"]);

const STAGE_INFO: Record<Stage, { label: StaticMessageKey; hint: StaticMessageKey; tone: string }> = {
  ready: {
    label: "Ready to buy",
    hint: "Clicked the link in the last 14 days, or the SDR qualified them.",
    tone: "bg-foreground text-background",
  },
  interested: {
    label: "Interested",
    hint: "Asked about a product or for an offer, but has not clicked recently.",
    tone: "bg-accent-soft text-accent",
  },
  engaged: {
    label: "Engaged",
    hint: "Talks about the business, but never asked about buying.",
    tone: "bg-stone text-foreground",
  },
  new: {
    label: "New",
    hint: "Showed up for the first time this week.",
    tone: "bg-stone text-foreground",
  },
  casual: {
    label: "Casual",
    hint: "Writes, but about other things, or only sends reels and posts.",
    tone: "bg-stone text-foreground",
  },
  friend: {
    label: "Friends",
    hint: "Marked as a friend: not a lead, and the SDR does not talk to them.",
    tone: "bg-stone text-foreground",
  },
  cooling: {
    label: "Cooling off",
    hint: "No sign of life for more than 30 days.",
    tone: "bg-stone text-muted",
  },
};

const ORDER: Stage[] = ["ready", "interested", "engaged", "new", "casual", "cooling", "friend"];

export default function EngagementPage() {
  const { t, locale } = useI18n();
  const [data, setData] = useState<EngagementData | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage | "all">("all");
  const [query, setQuery] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  const [account, setAccount] = useState("all");
  const [period, setPeriod] = usePeriod();
  const periodKey = periodQuery(period);
  const [did, setDid] = useState<"all" | "comments" | "messages" | "requests" | "clicks">("all");
  const [sort, setSort] = useState<"todo" | "score" | "recent" | "comments" | "clicks">("todo");
  const [action, setAction] = useState<NextAction | "all">("all");
  const [topic, setTopic] = useState("all");

  const [switching, setSwitching] = useState(false);

  function load() {
    return fetch(`/api/engagement?${periodKey}`)
      .then((res) => res.json())
      .then((payload) => {
        if (!payload.success) return setFailed(true);
        setLoadedAt(Date.now());
        setData(payload.data);
      })
      .catch(() => setFailed(true));
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when the period changes
  }, [periodKey]);

  /** Proactive mode is per account: this switches it on for all of them. */
  async function switchOnProactive() {
    setSwitching(true);
    try {
      const res = await fetch("/api/sdr/proactive", { method: "POST" });
      if (res.ok) await load();
      else window.location.href = "/sdr";
    } finally {
      setSwitching(false);
    }
  }

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^@/, "");
    const list = (data?.contacts ?? []).filter(
      (contact) =>
        (stage === "all" || contact.stage === stage) &&
        (action === "all" || contact.action === action) &&
        (topic === "all" || contact.topic === topic) &&
        (account === "all" || contact.account === account) &&
        (did === "all" || contact[did] > 0) &&
        contact.inPeriod !== false &&
        (!needle || (contact.username ?? contact.igUserId).toLowerCase().includes(needle)),
    );
    // What to do first: the most urgent action, then the window closing soonest.
    if (sort === "todo") {
      list.sort(
        (a, b) =>
          (URGENCY.get(a.action) ?? 9) - (URGENCY.get(b.action) ?? 9) ||
          (a.windowClosesAt ?? "9").localeCompare(b.windowClosesAt ?? "9") ||
          b.score - a.score,
      );
    }
    if (sort === "score") list.sort((a, b) => b.score - a.score || b.lastSeenAt.localeCompare(a.lastSeenAt));
    if (sort === "recent") list.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
    if (sort === "comments") list.sort((a, b) => b.comments - a.comments || b.score - a.score);
    if (sort === "clicks") list.sort((a, b) => b.clicks - a.clicks || b.score - a.score);
    return list;
  }, [data, stage, action, topic, query, account, did, sort]);

  // Counted among the people active in the period.
  const counts = useMemo(() => {
    const stages: Record<string, number> = {};
    const actions: Record<string, number> = {};
    for (const contact of data?.contacts ?? []) {
      if (contact.inPeriod === false) continue;
      stages[contact.stage] = (stages[contact.stage] ?? 0) + 1;
      actions[contact.action] = (actions[contact.action] ?? 0) + 1;
    }
    return { stages, actions };
  }, [data]);

  const accountNames = useMemo(
    () => [...new Set((data?.contacts ?? []).map((contact) => contact.account))].sort(),
    [data],
  );
  const topicNames = useMemo(
    () => [...new Set((data?.contacts ?? []).flatMap((contact) => (contact.topic ? [contact.topic] : [])))].sort(),
    [data],
  );
  const filtered = stage !== "all" || action !== "all" || topic !== "all" || account !== "all" || did !== "all" || query.trim() !== "";

  const number = (value: number) => value.toLocaleString(locale);
  const when = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  /** "closes in 5 h", "closes in 3 days": how long the window stays open. */
  function closesIn(iso: string) {
    const minutes = Math.max(1, Math.round((new Date(iso).getTime() - loadedAt) / 60_000));
    if (minutes < 60) return t("closes in {count} min", { count: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 48) return t("closes in {count} h", { count: hours });
    return t("closes in {count} days", { count: Math.round(hours / 24) });
  }

  return (
    <div className="rise space-y-6">
      {data && data.manualAccounts.length > 0 && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-[3px] border-l-accent px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {t("Proactive mode is off for {accounts}", {
                accounts: data.manualAccounts.map((name) => `@${name}`).join(", "),
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void switchOnProactive()}
            disabled={switching}
            className="btn btn-primary shrink-0"
          >
            {switching ? t("Switching on...") : t("Switch on for every account")}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted">{t("People who commented or wrote in the period.")}</p>
        <PeriodPicker value={period} onChange={(next) => periodQuery(next) !== periodKey && setPeriod(next)} />
      </div>

      {/* One tile per stage; pressing a tile filters the list below. */}
      <div className="mosaic grid-cols-2 sm:grid-cols-4 xl:grid-cols-7">
        {ORDER.map((id, index) => {
          const info = STAGE_INFO[id];
          const active = stage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setStage(active ? "all" : id)}
              aria-pressed={active}
              title={t(info.hint)}
              className={`relative flex min-h-[104px] flex-col px-4 py-4 text-left ${
                // Seven stages: "ready to buy" takes two columns until all seven fit
                // in one row, so the grid never ends on an empty cell.
                index === 0 ? "col-span-2 xl:col-span-1" : ""
              } ${active ? "!bg-stone" : "hover:!bg-surface-hover"}`}
            >
              {active && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-accent" />}
              <span className="text-[13px] font-medium leading-5 text-muted">
                {t(info.label)}
              </span>
              <span className="figure-display mt-auto block pt-3 text-[28px] font-semibold leading-none text-foreground">
                {data ? number(counts.stages[id] ?? 0) : "–"}
              </span>
            </button>
          );
        })}
      </div>

      {data && data.total > 0 && <EngagementCharts data={data} />}

      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="panel-title">
            {stage === "all" ? t("Most engaged people") : t(STAGE_INFO[stage].label)}
            {data && <span className="ml-2 text-sm font-normal text-muted">{number(rows.length)}</span>}
          </h2>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search by @username")}
            aria-label={t("Search by @username")}
            className="ui-field h-9 w-full max-w-60 px-3 text-sm"
          />
        </div>

        <div role="group" aria-label={t("Next action")} className="flex flex-wrap gap-1.5 border-b border-border px-5 py-3">
          {ACTIONS.map((id) => {
            const info = ACTION_INFO[id];
            const on = action === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setAction(on ? "all" : id)}
                aria-pressed={on}
                title={t(info.hint)}
                className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[13px] font-medium ${
                  on ? "border-foreground bg-foreground text-background" : "border-border-hover text-muted hover:border-foreground hover:text-foreground"
                }`}
              >
                {t(info.label)}
                <span className={`figure font-semibold ${on ? "" : "text-foreground"}`}>{data ? number(counts.actions[id] ?? 0) : "–"}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
          {topicNames.length > 0 && (
            <Select
              size="sm"
              aria-label={t("Product or topic")}
              value={topic}
              onChange={setTopic}
              options={[{ value: "all", label: t("Every product or topic") }, ...topicNames.map((name) => ({ value: name, label: name }))]}
              className="min-w-44"
            />
          )}
          <Select
            size="sm"
            aria-label={t("Stage")}
            value={stage}
            onChange={(next) => setStage(next as Stage | "all")}
            options={[{ value: "all", label: t("Every stage") }, ...ORDER.map((id) => ({ value: id, label: t(STAGE_INFO[id].label) }))]}
            className="min-w-36"
          />
          {accountNames.length > 1 && (
            <Select
              size="sm"
              aria-label={t("Account")}
              value={account}
              onChange={setAccount}
              options={[{ value: "all", label: t("Every account") }, ...accountNames.map((name) => ({ value: name, label: `@${name}` }))]}
              className="min-w-40"
            />
          )}
          <Select
            size="sm"
            aria-label={t("What they did")}
            value={did}
            onChange={(next) => setDid(next as typeof did)}
            options={[
              { value: "all", label: t("Any interaction") },
              { value: "comments", label: t("Commented") },
              { value: "messages", label: t("Sent a message") },
              { value: "requests", label: t("Asked for an offer") },
              { value: "clicks", label: t("Clicked the link") },
            ]}
            className="min-w-40"
          />
          <Select
            size="sm"
            aria-label={t("Sort by")}
            value={sort}
            onChange={(next) => setSort(next as typeof sort)}
            options={[
              { value: "todo", label: t("Sort: what to do first") },
              { value: "score", label: t("Sort: most engaged") },
              { value: "recent", label: t("Sort: most recent") },
              { value: "comments", label: t("Sort: most comments") },
              { value: "clicks", label: t("Sort: most clicks") },
            ]}
            className="ml-auto min-w-48"
          />
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setStage("all");
                setAction("all");
                setTopic("all");
                setAccount("all");
                setDid("all");
                setQuery("");
              }}
              className="h-8 px-1 text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              {t("Clear filters")}
            </button>
          )}
        </div>

        {failed && <p className="px-5 py-10 text-center text-sm text-error">{t("Could not load engagement. Try again in a moment.")}</p>}
        {!failed && !data && (
          <div className="space-y-2 p-5" aria-busy="true">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="loading-block h-10 rounded-md bg-stone" />
            ))}
          </div>
        )}
        {data && rows.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-muted">
            {data.total === 0
              ? t("Nobody yet.")
              : t("Nobody matches this filter.")}
          </p>
        )}

        {data && rows.length > 0 && (
          <Paged
            items={rows}
            storageKey="engagement"
            resetKey={[stage, action, topic, account, did, sort, query].join("|")}
            pagerClassName="border-t border-border px-5 py-3"
          >
            {(pageRows) => (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted">
                  <th className="min-w-80 px-5 py-3 font-medium">{t("Person")}</th>
                  <th className="px-3 py-3 font-medium">{t("Next action")}</th>
                  <th className="px-3 py-3 font-medium">{t("Window")}</th>
                  <th className="px-3 py-3 font-medium">{t("Stage")}</th>
                  <th className="px-3 py-3 font-medium">{t("Engagement")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Interactions")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Requests")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Clicks")}</th>
                  <th className="px-5 py-3 text-right font-medium">{t("Last seen")}</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((contact) => {
                  const info = STAGE_INFO[contact.stage];
                  const name = contact.username ?? contact.igUserId;
                  const auto = contact.sdrDoesIt ? SDR_DOES[contact.action] : undefined;
                  const todo = contact.blocked
                    ? { ...OUTSIDE_AI, tone: "bg-stone text-muted" }
                    : auto
                      ? { ...auto, tone: "bg-ai-soft text-ai" }
                      : ACTION_INFO[contact.action];
                  const nothing = contact.action === "wait" || contact.action === "leave";
                  const badge = `tag font-semibold ${todo.tone}`;
                  return (
                    <tr key={contact.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <PersonAvatar name={name} picture={contact.picture} size="h-8 w-8" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {contact.username ? `@${contact.username}` : t("Unnamed profile")}
                            </p>
                            <p className="truncate text-xs text-muted">
                              @{contact.account}
                              {contact.topic ? ` · ${contact.topic}` : ""}
                            </p>
                            {contact.intent && !contact.blocked && (
                              <div className="mt-1.5 max-w-md">
                                <span className="tag h-5 text-[11px] font-semibold">
                                  {t(INTENT_INFO[contact.intent].label)}
                                </span>
                                {contact.intentNote && (
                                  <p className="mt-1 whitespace-normal text-xs leading-5 text-foreground/80">{contact.intentNote}</p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {contact.stage === "casual" && contact.action === "leave" ? null : (<>
                        {IN_INBOX.has(contact.action) ? (
                          <a
                            href={`/inbox?account=${contact.accountId}&lead=${encodeURIComponent(contact.igUserId)}`}
                            title={t(todo.hint)}
                            className={`${badge} underline-offset-2 hover:underline`}
                          >
                            {t(todo.label)}
                          </a>
                        ) : (
                          <span title={t(todo.hint)} className={badge}>
                            {t(todo.label)}
                          </span>
                        )}
                        <span className="mt-1 block pl-1 text-[11px] text-muted">
                          {auto ? t("SDR does it by itself") : nothing ? t("Nothing to do") : t("Up to you")}
                        </span>
                        </>)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs">
                        {contact.windowClosesAt ? (
                          <>
                            <span className="block font-medium text-foreground">
                              {contact.window === "dm" ? t("Direct, 24 h") : t("Comment, 7 days")}
                            </span>
                            <span className="text-muted">{closesIn(contact.windowClosesAt)}</span>
                          </>
                        ) : (
                          <span className="text-muted">{t("Closed")}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`tag ${info.tone}`}>
                          {t(info.label)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div aria-hidden className="h-1 w-20 overflow-hidden rounded-full bg-stone">
                            <div className="h-full rounded-full bg-foreground" style={{ width: `${contact.score}%` }} />
                          </div>
                          <span className="figure w-7 text-xs text-muted">{contact.score}</span>
                        </div>
                      </td>
                      <td
                        className="figure px-3 py-3 text-right"
                        title={`${t("Comments")}: ${contact.comments} · ${t("Written messages")}: ${contact.writtenMessages} · ${t("Reels, posts and stickers")}: ${contact.shares}`}
                      >
                        {number(contact.comments + contact.writtenMessages)}
                        {contact.shares > 0 && (
                          <span className="block text-[11px] font-normal text-muted">
                            {t("+{count} shared", { count: contact.shares })}
                          </span>
                        )}
                      </td>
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
          </Paged>
        )}
      </div>
    </div>
  );
}
