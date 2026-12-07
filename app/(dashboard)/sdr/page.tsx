"use client";
import { Switch } from "@/components/ui/checkbox";

import Select from "@/components/ui/select";
/**
 * SDR Reply
 *
 * The agent that warms up leads by DM. Here the workspace writes its
 * guidelines, tries the agent on a made-up conversation, and follows (or
 * approves) what it says to real leads.
 */

import { useCallback, useEffect, useState } from "react";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { useAiError } from "@/components/ai-tools";
import { SdrTopics, type Topic } from "@/components/sdr-topics";
import { SdrBlocked } from "@/components/sdr-blocked";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";

interface Agent {
  instagramAccountId: string;
  enabled: boolean;
  mode: "DRAFT" | "AUTO";
  trigger: "MANUAL" | "AUTO";
  skill: string;
  businessContext: string;
  guidelines: string;
  questions: string[];
  /** Buttons to answer each question with a tap, in the same order. */
  questionOptions: string[][];
  handoffMessage: string | null;
  maxReplies: number;
  proactive: boolean;
  commentRepliesPerDay: number;
  askPhone: boolean;
}

interface Message {
  id: string;
  role: "LEAD" | "SDR";
  text: string;
  status: string;
  error: string | null;
}

interface Conversation {
  id: string;
  accountId: string;
  igUserId: string;
  username: string | null;
  status: string;
  summary: string | null;
  answers: Array<{ question: string; answer: string }> | null;
  replies: number;
  lastMessageAt: string;
  messages: Message[];
}

interface SdrData {
  accounts: AccountOption[];
  agents: Agent[];
  defaultQuestions: string[];
  defaultSkill: string;
  canManage: boolean;
  conversations: Conversation[];
  topics: Topic[];
  campaigns: Array<{ id: string; name: string; instagramAccountId: string }>;
}

interface Turn {
  reply: string;
  status: string;
  summary: string;
  answers: Array<{ question: string; answer: string }>;
  topic: number;
  quickReplies?: string[];
}

const TABS = [
  ["general", "General"],
  ["topics", "Products and topics"],
  ["blocked", "Outside the AI"],
] as const;
type Tab = (typeof TABS)[number][0];

const STATUS: Record<string, { label: StaticMessageKey; tone: string }> = {
  WAITING: { label: "Waiting for you to start", tone: "bg-accent-soft text-accent-hover" },
  ACTIVE: { label: "In conversation", tone: "bg-stone text-foreground" },
  QUALIFIED: { label: "Ready for the seller", tone: "bg-success/10 text-success" },
  NOT_INTERESTED: { label: "Not interested", tone: "bg-surface-hover text-muted" },
  NEEDS_HUMAN: { label: "Needs a person", tone: "bg-warning/10 text-warning" },
  PAUSED: { label: "Taken over by a person", tone: "bg-surface-hover text-muted" },
};

const field = "ui-field w-full px-3 py-2 text-sm";

function blankAgent(accountId: string, questions: string[]): Agent {
  return {
    instagramAccountId: accountId,
    enabled: false,
    mode: "DRAFT",
    trigger: "AUTO",
    skill: "",
    businessContext: "",
    guidelines: "",
    questions,
    questionOptions: [],
    handoffMessage: null,
    maxReplies: 8,
    proactive: false,
    commentRepliesPerDay: 20,
    askPhone: true,
  };
}

type WriteField = "businessContext" | "guidelines" | "skill" | "questions" | "handoffMessage";

/** The little pen beside a field: describe it in a line and AI drafts the text. */
function AiPen({
  field: target,
  current,
  businessContext,
  onText,
}: {
  field: WriteField;
  current: string;
  businessContext: string;
  onText: (text: string) => void;
}) {
  const { t } = useI18n();
  const explain = useAiError();
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sdr/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field: target, brief: brief.trim(), current, businessContext }),
      });
      const payload = await res.json();
      if (payload.success) {
        onText(payload.data.text);
        setOpen(false);
        setBrief("");
      } else if (payload.error === "nothing-to-go-on") {
        setError(t("Tell the AI in a few words what the business sells."));
      } else {
        setError(explain(String(payload.error)));
      }
    } catch {
      setError(explain("unavailable"));
    }
    setBusy(false);
  }

  return (
    <span className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={t("Write with AI")}
        title={t("Write with AI")}
        className={`ai-pen grid h-9 w-9 place-items-center rounded-lg ${open ? "is-open" : ""}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
          <path d="M3.5 20.5l.9-3.6L14.6 6.7a2.1 2.1 0 0 1 3 3L7.4 19.6l-3.9.9Z" />
          <path d="M13 8.3l2.9 2.9" />
        </svg>
      </button>
      {open && (
        <span className="rise absolute right-0 top-full z-10 mt-1.5 block w-72 max-w-[80vw] rounded-[10px] border border-border-hover bg-surface p-3 text-left font-normal shadow-[var(--shadow-float)]">
          <input
            autoFocus
            value={brief}
            maxLength={600}
            onChange={(event) => setBrief(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void write();
              }
              if (event.key === "Escape") setOpen(false);
            }}
            placeholder={t("Example: used car dealership, casual tone")}
            className="ui-field mt-2 w-full px-2.5 py-1.5 text-sm"
          />
          {error && <span className="mt-2 block text-xs text-error">{error}</span>}
          <button
            type="button"
            onClick={write}
            disabled={busy}
            className="btn btn-primary mt-2 h-8 w-full text-xs"
          >
            {busy ? t("Writing...") : t("Write with AI")}
          </button>
        </span>
      )}
    </span>
  );
}

/** Questions with their buttons, without the blank questions, kept in step. */
function savedQuestions(agent: Agent): { questions: string[]; questionOptions: string[][] } {
  const kept = agent.questions
    .map((question, index) => ({ question: question.trim(), options: agent.questionOptions?.[index] ?? [] }))
    .filter((item) => item.question);
  return { questions: kept.map((item) => item.question), questionOptions: kept.map((item) => item.options) };
}

/**
 * The buttons that answer one question with a tap, comma-separated. Instagram
 * shows at most 13 and cuts each at 20 characters.
 */
function OptionsInput({
  value,
  disabled,
  onChange,
}: {
  value: string[];
  disabled: boolean;
  onChange: (options: string[]) => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(value.join(", "));
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow a change made elsewhere (AI pen, reload)
    setText((current) => (splitOptions(current).join("|") === value.join("|") ? current : value.join(", ")));
  }, [value]);
  const tooLong = splitOptions(text).filter((option) => option.length > 20);
  return (
    <div className="pl-8">
      <input
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          onChange(splitOptions(event.target.value).map((option) => option.slice(0, 20)).slice(0, 13));
        }}
        placeholder={t("Buttons, comma-separated (optional)")}
        aria-label={t("Buttons, comma-separated (optional)")}
        className="w-full rounded-lg border border-dashed border-border-hover bg-transparent px-3 py-1.5 text-xs"
      />
      {tooLong.length > 0 && (
        <p className="mt-1 text-xs text-warning">{t("Instagram cuts buttons at 20 characters: {list}", { list: tooLong.join(", ") })}</p>
      )}
    </div>
  );
}

function splitOptions(text: string): string[] {
  return text.split(",").map((option) => option.trim()).filter(Boolean);
}

function Bubble({ role, children, faded }: { role: "LEAD" | "SDR"; children: React.ReactNode; faded?: boolean }) {
  return (
    <div className={`flex ${role === "SDR" ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-[10px] px-3.5 py-2 text-sm leading-5 ${
          role === "SDR" ? "rounded-br-md bg-foreground text-background" : "rounded-bl-md bg-surface-hover text-foreground"
        } ${faded ? "opacity-60" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}

export default function SdrPage() {
  const { t } = useI18n();
  const explain = useAiError();
  const [data, setData] = useState<SdrData | null>(null);
  const [failed, setFailed] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [draft, setDraft] = useState<Agent | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("general");
  // The topic the trial conversation is on, counted from 1; 0 lets the SDR find it.
  const [chatTopic, setChatTopic] = useState(0);

  const [chat, setChat] = useState<Array<{ role: "LEAD" | "SDR"; text: string }>>([]);
  const [chatInput, setChatInput] = useState("");
  // What the account would already know about the lead in the trial.
  const [known, setKnown] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatTurn, setChatTurn] = useState<Turn | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);


  const load = useCallback(async () => {
    try {
      const payload = await (await fetch("/api/sdr")).json();
      if (!payload.success) return setFailed(true);
      const next: SdrData = payload.data;
      setData(next);
      setAccountId((current) => current || next.accounts[0]?.id || "");
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // Loads once on mount; `load` only sets state after its request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const saved = data?.agents.find((agent) => agent.instagramAccountId === accountId);
  const agent =
    draft && draft.instagramAccountId === accountId
      ? draft
      : saved ?? (data && accountId ? blankAgent(accountId, data.defaultQuestions) : null);
  const edit = (change: Partial<Agent>) => agent && setDraft({ ...agent, ...change });
  const canManage = data?.canManage ?? false;
  const topics = (data?.topics ?? []).filter((topic) => topic.accountId === accountId);

  async function save() {
    if (!agent) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/sdr", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          enabled: agent.enabled,
          mode: "AUTO",
          trigger: agent.trigger,
          skill: agent.skill.trim() === data?.defaultSkill.trim() ? "" : agent.skill,
          businessContext: agent.businessContext,
          guidelines: agent.guidelines,
          ...savedQuestions(agent),
          handoffMessage: agent.handoffMessage?.trim() || null,
          maxReplies: agent.maxReplies,
          proactive: agent.proactive,
          commentRepliesPerDay: agent.commentRepliesPerDay,
          askPhone: agent.askPhone,
        }),
      });
      const payload = await res.json();
      if (payload.success) {
        setDraft(null);
        await load();
        setNotice(t("Saved."));
      } else {
        setNotice(t("Could not save. Check the fields and try again."));
      }
    } catch {
      setNotice(t("Could not save. Check the fields and try again."));
    }
    setSaving(false);
  }

  async function sendTest(tapped?: string) {
    const text = (tapped ?? chatInput).trim();
    if (!text || !agent || chatBusy) return;
    const history = [...chat, { role: "LEAD" as const, text }];
    setChat(history);
    setChatInput("");
    setChatBusy(true);
    setChatError(null);
    try {
      const res = await fetch("/api/sdr/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            skill: agent.skill,
            businessContext: agent.businessContext,
            guidelines: agent.guidelines,
            ...savedQuestions(agent),
            handoffMessage: agent.handoffMessage,
            askPhone: agent.askPhone,
          },
          maxReplies: agent.maxReplies,
          history,
          brief: known.trim() || undefined,
          topics: topics.map(({ name, whenToUse, info, approach, questions, handoffMessage }) => ({
            name,
            whenToUse,
            info,
            approach,
            questions,
            handoffMessage,
          })),
          topic: chatTopic,
        }),
      });
      const payload = await res.json();
      if (payload.success) {
        const turn: Turn = payload.data;
        setChatTurn(turn);
        setChatTopic(turn.topic);
        setChat([...history, { role: "SDR", text: turn.reply }]);
      } else {
        setChatError(explain(String(payload.error)));
      }
    } catch {
      setChatError(explain("unavailable"));
    }
    setChatBusy(false);
  }

  if (failed) return <p className="py-16 text-center text-sm text-error">{t("Could not load SDR Reply. Try again in a moment.")}</p>;
  if (!data) return <div className="loading-block h-64" />;

  const chatDone = chatTurn && chatTurn.status !== "ACTIVE";

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div role="tablist" className="flex gap-1 rounded-[10px] bg-surface-hover p-1">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${
                tab === id ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"
              }`}
            >
              {t(label)}
              {id === "topics" && topics.length > 0 && <span className="ml-1.5 text-xs text-muted">{topics.length}</span>}
            </button>
          ))}
        </div>
        {data.accounts.length > 1 && (
          <AccountSelect
            accounts={data.accounts}
            value={accountId}
            onChange={(value) => {
              setAccountId(value);
              setDraft(null);
              setChat([]);
              setChatTurn(null);
              setChatTopic(0);
            }}
            includeAll={false}
          />
        )}
      </div>

      {data.accounts.length === 0 && (
        <div className="panel px-5 py-12 text-center text-sm text-muted">
          {t("Connect an Instagram account in Settings to set up its SDR.")}
        </div>
      )}

      {agent && (
        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          {tab === "topics" && (
            <SdrTopics
              accountId={accountId}
              topics={data.topics}
              campaigns={data.campaigns}
              businessContext={agent.businessContext}
              canManage={canManage}
              onChanged={load}
            />
          )}
          {tab === "blocked" && <SdrBlocked key={accountId} accountId={accountId} canManage={canManage} />}

          {/* Guidelines */}
          <section className={`panel space-y-5 p-5 sm:p-6 ${tab === "general" ? "" : "hidden"}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="panel-title">{t("Guidelines")}</h2>
              <div className="inline-flex items-center gap-2.5 text-sm">
                <span aria-hidden className={agent.enabled ? "font-medium text-foreground" : "text-muted"}>
                  {agent.enabled ? t("SDR switched on") : t("SDR switched off")}
                </span>
                <Switch aria-label={t("SDR Reply")} checked={agent.enabled} disabled={!canManage} onChange={(value) => edit({ enabled: value })} />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-[10px] border border-border px-4 py-3">
              <div>
                <p className="text-sm font-semibold">{t("Proactive mode")}</p>
                <p className="mt-0.5 text-xs text-muted">{t("Follows up, reminds and answers comments by itself.")}</p>
              </div>
              <Switch aria-label={t("Proactive mode")} checked={agent.proactive} disabled={!canManage} onChange={(value) => edit({ proactive: value })} />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-[10px] border border-border px-4 py-3">
              <div>
                <p className="text-sm font-semibold">{t("Ask for WhatsApp")}</p>
                <p className="mt-0.5 text-xs text-muted">{t("Before handing over, asks for the lead's number to send to the seller and the CRM.")}</p>
              </div>
              <Switch aria-label={t("Ask for WhatsApp")} checked={agent.askPhone} disabled={!canManage} onChange={(value) => edit({ askPhone: value })} />
            </div>

            <div className="block">
              <span className="field-label flex items-center justify-between gap-2">
                {t("About the business")}
              </span>
              <div className="mt-2 flex items-start gap-2">
                <textarea
                rows={4}
                maxLength={2500}
                value={agent.businessContext}
                disabled={!canManage}
                onChange={(event) => edit({ businessContext: event.target.value })}
                placeholder={t("Example: Car dealership in Curitiba. New and used cars, trade-ins accepted, financing through partner banks. Open Monday to Saturday, 9am to 6pm.")}
                aria-label={t("About the business")}
                className={field}
              />
                {canManage && <AiPen field="businessContext" current={agent.businessContext} businessContext={agent.businessContext} onText={(text) => edit({ businessContext: text })} />}
              </div>
            </div>

            <div className="block">
              <span className="field-label flex items-center justify-between gap-2">
                {t("How it should behave")}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {t("Tone, what it must never say, when to call a person.")}
              </span>
              <div className="mt-2 flex items-start gap-2">
                <textarea
                rows={4}
                maxLength={2500}
                value={agent.guidelines}
                disabled={!canManage}
                onChange={(event) => edit({ guidelines: event.target.value })}
                placeholder={t("Example: Be casual and brief. Never quote prices or promise discounts. If the lead wants a test drive, hand over to a seller.")}
                aria-label={t("How it should behave")}
                className={field}
              />
                {canManage && <AiPen field="guidelines" current={agent.guidelines} businessContext={agent.businessContext} onText={(text) => edit({ guidelines: text })} />}
              </div>
            </div>

            <div className="block">
              <span className="field-label flex items-center justify-between gap-2">
                {t("How it leads the conversation")}
              </span>
              <div className="mt-2 flex items-start gap-2">
                <textarea
                rows={8}
                maxLength={3000}
                value={agent.skill || data.defaultSkill}
                disabled={!canManage}
                onChange={(event) => edit({ skill: event.target.value })}
                aria-label={t("How it leads the conversation")}
                className={field}
              />
                {canManage && <AiPen field="skill" current={agent.skill || data.defaultSkill} businessContext={agent.businessContext} onText={(text) => edit({ skill: text })} />}
              </div>
              {canManage && agent.skill.trim() !== "" && agent.skill.trim() !== data.defaultSkill.trim() && (
                <button type="button" onClick={() => edit({ skill: "" })} className="mt-1 text-xs font-medium text-muted hover:text-foreground">
                  {t("Back to the basic skill")}
                </button>
              )}
            </div>

            <div>
              <span className="field-label flex items-center justify-between gap-2">
                {t("Questions to qualify the lead")}
                {canManage && (
                  <AiPen
                    field="questions"
                    current={agent.questions.join("\n")}
                    businessContext={agent.businessContext}
                    onText={(text) =>
                      edit({
                        questions: text
                          .split("\n")
                          .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•])\s*/, "").trim())
                          .filter(Boolean)
                          .slice(0, 8),
                        // New questions: the old buttons no longer match them.
                        questionOptions: [],
                      })
                    }
                  />
                )}
              </span>
              <div className="mt-2 space-y-2">
                {agent.questions.map((question, index) => (
                  <div key={index} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="figure grid h-6 w-6 shrink-0 place-items-center rounded-md bg-stone text-xs font-semibold text-foreground">
                      {index + 1}
                    </span>
                    <input
                      value={question}
                      maxLength={200}
                      disabled={!canManage}
                      onChange={(event) =>
                        edit({ questions: agent.questions.map((item, i) => (i === index ? event.target.value : item)) })
                      }
                      className={field}
                    />
                    {canManage && (
                      <button
                        type="button"
                        onClick={() =>
                          edit({
                            questions: agent.questions.filter((_, i) => i !== index),
                            questionOptions: (agent.questionOptions ?? []).filter((_, i) => i !== index),
                          })
                        }
                        aria-label={t("Remove question")}
                        className="shrink-0 px-2 py-1 text-muted hover:text-error"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <OptionsInput
                    value={agent.questionOptions?.[index] ?? []}
                    disabled={!canManage}
                    onChange={(options) => {
                      const next = agent.questions.map((_, i) => agent.questionOptions?.[i] ?? []);
                      next[index] = options;
                      edit({ questionOptions: next });
                    }}
                  />
                  </div>
                ))}
                {canManage && agent.questions.length < 8 && (
                  <button
                    type="button"
                    onClick={() => edit({ questions: [...agent.questions, ""] })}
                    className="text-sm font-medium text-accent-hover hover:underline"
                  >
                    + {t("Add question")}
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <div className="block">
                <span className="field-label flex items-center justify-between gap-2">
                  {t("Message when the lead is ready")}
                </span>
                <div className="mt-2 flex items-start gap-2">
                <input
                  aria-label={t("Message when the lead is ready")}
                  value={agent.handoffMessage ?? ""}
                  maxLength={500}
                  disabled={!canManage}
                  onChange={(event) => edit({ handoffMessage: event.target.value })}
                  placeholder={t("Example: Perfect! One of our sellers will message you here in a few minutes.")}
                  className={field}
                />
                {canManage && <AiPen field="handoffMessage" current={agent.handoffMessage ?? ""} businessContext={agent.businessContext} onText={(text) => edit({ handoffMessage: text })} />}
              </div>
              </div>
              <label className="block">
                <span className="field-label">{t("Replies per lead, at most")}</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={agent.maxReplies}
                  disabled={!canManage}
                  onChange={(event) => edit({ maxReplies: Math.min(20, Math.max(1, Number(event.target.value) || 1)) })}
                  className={`mt-2 w-24 ${field}`}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              {canManage ? (
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="btn btn-primary"
                >
                  {saving ? t("Saving...") : t("Save SDR")}
                </button>
              ) : (
                <p className="text-sm text-muted">{t("Only workspace admins can change the SDR.")}</p>
              )}
              {notice && <p className="text-sm text-muted">{notice}</p>}
            </div>
          </section>

          {/* Try it */}
          <section className="panel flex flex-col p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="panel-title">{t("Try it")}</h2>
              {chat.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setChat([]);
                    setChatTurn(null);
                    setChatTopic(0);
                    setChatError(null);
                  }}
                  className="text-xs font-medium text-muted hover:text-foreground"
                >
                  {t("Start over")}
                </button>
              )}
            </div>
            {topics.length > 0 && (
              <label className="mt-3 flex items-center gap-2 text-xs text-muted">
                {t("Product or topic")}
                <Select
                  size="sm"
                  aria-label={t("Product or topic")}
                  value={String(chatTopic)}
                  onChange={(next) => setChatTopic(Number(next))}
                  options={[
                    { value: "0", label: t("The SDR finds it") },
                    ...topics.map((topic, index) => ({ value: String(index + 1), label: topic.name })),
                  ]}
                  className="min-w-40"
                />
              </label>
            )}

            <div className="mt-4 min-h-56 flex-1 space-y-2.5 rounded-[10px] bg-background p-3.5">
              {chat.length === 0 && (
                <p className="py-14 text-center text-sm text-muted">{t("Say hi to start the conversation.")}</p>
              )}
              {chat.map((message, index) => (
                <Bubble key={index} role={message.role}>
                  {message.text}
                </Bubble>
              ))}
              {/* The buttons under the SDR's last message: a tap answers with it. */}
              {!chatBusy && chatTurn?.quickReplies && chatTurn.quickReplies.length > 0 && chat.at(-1)?.role === "SDR" && (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {chatTurn.quickReplies.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => void sendTest(option)}
                      className="rounded-full border border-foreground/25 bg-surface px-3 py-1 text-xs font-semibold text-foreground hover:border-foreground"
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
              {chatBusy && (
                <Bubble role="SDR" faded>
                  …
                </Bubble>
              )}
            </div>

            {chatTurn && (
              <div className="mt-3 rounded-[10px] border border-border p-3.5 text-xs">
                <span className={`tag ${STATUS[chatTurn.status]?.tone ?? ""}`}>
                  {t(STATUS[chatTurn.status]?.label ?? "In conversation")}
                </span>
                <p className="mt-2 leading-5 text-muted">{chatTurn.summary}</p>
                {chatTurn.answers.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {chatTurn.answers.map((answer, index) => (
                      <li key={index} className="flex gap-2">
                        <svg viewBox="0 0 16 16" aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
                        <span>
                          <span className="text-muted">{answer.question}</span> {answer.answer}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {chatError && <p className="mt-3 text-sm text-error">{chatError}</p>}

            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void sendTest();
              }}
            >
              <input
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                maxLength={800}
                disabled={chatBusy || Boolean(chatDone)}
                placeholder={chatDone ? t("The conversation ended. Start over to try again.") : t("Write as the lead...")}
                className={field}
              />
              <button
                type="submit"
                disabled={chatBusy || Boolean(chatDone) || !chatInput.trim()}
                className="shrink-0 bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:opacity-40"
              >
                {t("Send")}
              </button>
            </form>
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer font-medium text-muted hover:text-foreground">
                {t("What the account already knows about the lead (optional)")}
              </summary>
              <textarea
                value={known}
                onChange={(event) => setKnown(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder={t("Example: commented \"qual o valor da parcela?\" on the SUV post yesterday. Asked for the financing guide and has not opened the link.")}
                className={`mt-2 ${field}`}
              />
            </details>
          </section>
        </div>
      )}
    </div>
  );
}
