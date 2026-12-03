"use client";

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
  handoffMessage: string | null;
  maxReplies: number;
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
}

interface Turn {
  reply: string;
  status: string;
  summary: string;
  answers: Array<{ question: string; answer: string }>;
}

const STATUS: Record<string, { label: StaticMessageKey; tone: string }> = {
  WAITING: { label: "Waiting for you to start", tone: "bg-accent-soft text-accent-hover" },
  ACTIVE: { label: "In conversation", tone: "bg-note-sky text-[#0b5cab]" },
  QUALIFIED: { label: "Ready for the seller", tone: "bg-success/10 text-success" },
  NOT_INTERESTED: { label: "Not interested", tone: "bg-surface-hover text-muted" },
  NEEDS_HUMAN: { label: "Needs a person", tone: "bg-warning/10 text-warning" },
  PAUSED: { label: "Taken over by a person", tone: "bg-surface-hover text-muted" },
};

const field = "w-full border border-border bg-surface px-3 py-2 text-sm";

function blankAgent(accountId: string, questions: string[]): Agent {
  return {
    instagramAccountId: accountId,
    enabled: false,
    mode: "DRAFT",
    trigger: "MANUAL",
    skill: "",
    businessContext: "",
    guidelines: "",
    questions,
    handoffMessage: null,
    maxReplies: 8,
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
    <span className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={t("Write with AI")}
        title={t("Write with AI")}
        className={`grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent-hover ${open ? "bg-accent-soft text-accent-hover" : ""}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" />
          <path d="M14.5 6.5l3 3" />
        </svg>
      </button>
      {open && (
        <span className="rise absolute right-0 top-full z-10 mt-1.5 block w-72 max-w-[80vw] rounded-xl border border-border bg-surface p-3 text-left font-normal shadow-[0_12px_32px_rgba(28,27,26,0.12)]">
          <span className="block text-xs text-muted">
            {t("Say in a few words what you want. The AI writes it, and you can still edit.")}
          </span>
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
            className="mt-2 w-full border border-border bg-surface px-2.5 py-1.5 text-sm"
          />
          {error && <span className="mt-2 block text-xs text-error">{error}</span>}
          <button
            type="button"
            onClick={write}
            disabled={busy}
            className="mt-2 w-full bg-foreground px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy ? t("Writing...") : t("Write with AI")}
          </button>
        </span>
      )}
    </span>
  );
}

function Bubble({ role, children, faded }: { role: "LEAD" | "SDR"; children: React.ReactNode; faded?: boolean }) {
  return (
    <div className={`flex ${role === "SDR" ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-5 ${
          role === "SDR" ? "rounded-br-md bg-foreground text-white" : "rounded-bl-md bg-surface-hover text-foreground"
        } ${faded ? "opacity-60" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}

export default function SdrPage() {
  const { t, locale } = useI18n();
  const explain = useAiError();
  const [data, setData] = useState<SdrData | null>(null);
  const [failed, setFailed] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [draft, setDraft] = useState<Agent | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [chat, setChat] = useState<Array<{ role: "LEAD" | "SDR"; text: string }>>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatTurn, setChatTurn] = useState<Turn | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [openId, setOpenId] = useState<string | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [startError, setStartError] = useState<{ id: string; text: string } | null>(null);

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
          mode: agent.mode,
          trigger: agent.trigger,
          skill: agent.skill.trim() === data?.defaultSkill.trim() ? "" : agent.skill,
          businessContext: agent.businessContext,
          guidelines: agent.guidelines,
          questions: agent.questions.map((question) => question.trim()).filter(Boolean),
          handoffMessage: agent.handoffMessage?.trim() || null,
          maxReplies: agent.maxReplies,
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

  async function sendTest() {
    const text = chatInput.trim();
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
            questions: agent.questions.filter((question) => question.trim()),
            handoffMessage: agent.handoffMessage,
          },
          maxReplies: agent.maxReplies,
          history,
        }),
      });
      const payload = await res.json();
      if (payload.success) {
        const turn: Turn = payload.data;
        setChatTurn(turn);
        setChat([...history, { role: "SDR", text: turn.reply }]);
      } else {
        setChatError(explain(String(payload.error)));
      }
    } catch {
      setChatError(explain("unavailable"));
    }
    setChatBusy(false);
  }

  async function act(messageId: string, action: "send" | "discard") {
    setBusyMessage(messageId);
    await fetch(`/api/sdr/messages/${messageId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    await load();
    setBusyMessage(null);
  }

  async function start(conversationId: string) {
    setStarting(conversationId);
    setStartError(null);
    try {
      const res = await fetch(`/api/sdr/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ACTIVE" }),
      });
      const payload = await res.json();
      if (!payload.success) setStartError({ id: conversationId, text: explain(String(payload.error)) });
    } catch {
      setStartError({ id: conversationId, text: explain("unavailable") });
    }
    await load();
    setStarting(null);
  }

  async function setStatus(conversationId: string, status: string) {
    await fetch(`/api/sdr/conversations/${conversationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }).catch(() => null);
    await load();
  }

  if (failed) return <p className="py-16 text-center text-sm text-error">{t("Could not load SDR Reply. Try again in a moment.")}</p>;
  if (!data) return <div className="loading-block h-64" />;

  const conversations = data.conversations.filter((conversation) => conversation.accountId === accountId);
  const chatDone = chatTurn && chatTurn.status !== "ACTIVE";

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-end justify-end gap-4">
        {data.accounts.length > 1 && (
          <AccountSelect
            accounts={data.accounts}
            value={accountId}
            onChange={(value) => {
              setAccountId(value);
              setDraft(null);
              setChat([]);
              setChatTurn(null);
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
          {/* Guidelines */}
          <section className="panel space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold tracking-tight">{t("Guidelines")}</h2>
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm">
                <span className={agent.enabled ? "font-medium text-success" : "text-muted"}>
                  {agent.enabled ? t("SDR switched on") : t("SDR switched off")}
                </span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={agent.enabled}
                  disabled={!canManage}
                  onChange={(event) => edit({ enabled: event.target.checked })}
                />
                <span className="relative h-6 w-11 rounded-full bg-border transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-success peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
              </label>
            </div>

            <div>
              <p className="text-sm font-medium">{t("When it joins a conversation")}</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["MANUAL", "Only when I start it", "Direct messages wait in the list below until you start the SDR on each one."],
                    ["AUTO", "On every new direct message", "It joins any direct message that no campaign answered."],
                  ] as const
                ).map(([trigger, title, hint]) => (
                  <label
                    key={trigger}
                    className={`cursor-pointer rounded-xl border p-3.5 ${
                      agent.trigger === trigger ? "border-foreground bg-surface" : "border-border hover:border-border-hover"
                    }`}
                  >
                    <input
                      type="radio"
                      name="sdr-trigger"
                      className="sr-only"
                      checked={agent.trigger === trigger}
                      disabled={!canManage}
                      onChange={() => edit({ trigger })}
                    />
                    <span className="block text-sm font-semibold">{t(title)}</span>
                    <span className="mt-1 block text-xs leading-5 text-muted">{t(hint)}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
            <p className="mb-2 text-sm font-medium">{t("How replies go out")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["DRAFT", "Write drafts", "A person reads and approves each reply before it goes out."],
                  ["AUTO", "Answer on its own", "Replies go out right away. A person can take over at any time."],
                ] as const
              ).map(([mode, title, hint]) => (
                <label
                  key={mode}
                  className={`cursor-pointer rounded-xl border p-3.5 ${
                    agent.mode === mode ? "border-foreground bg-surface" : "border-border hover:border-border-hover"
                  }`}
                >
                  <input
                    type="radio"
                    name="sdr-mode"
                    className="sr-only"
                    checked={agent.mode === mode}
                    disabled={!canManage}
                    onChange={() => edit({ mode })}
                  />
                  <span className="block text-sm font-semibold">{t(title)}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted">{t(hint)}</span>
                </label>
              ))}
            </div>
            </div>

            <div className="block">
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                {t("About the business")}
                {canManage && <AiPen field="businessContext" current={agent.businessContext} businessContext={agent.businessContext} onText={(text) => edit({ businessContext: text })} />}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {t("What you sell, for whom, opening hours, how a sale happens. The SDR only states what is written here.")}
              </span>
              <textarea
                rows={4}
                maxLength={2500}
                value={agent.businessContext}
                disabled={!canManage}
                onChange={(event) => edit({ businessContext: event.target.value })}
                placeholder={t("Example: Car dealership in Curitiba. New and used cars, trade-ins accepted, financing through partner banks. Open Monday to Saturday, 9am to 6pm.")}
                aria-label={t("About the business")}
                className={`mt-2 ${field}`}
              />
            </div>

            <div className="block">
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                {t("How it should behave")}
                {canManage && <AiPen field="guidelines" current={agent.guidelines} businessContext={agent.businessContext} onText={(text) => edit({ guidelines: text })} />}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {t("Tone, what it must never say, when to call a person.")}
              </span>
              <textarea
                rows={4}
                maxLength={2500}
                value={agent.guidelines}
                disabled={!canManage}
                onChange={(event) => edit({ guidelines: event.target.value })}
                placeholder={t("Example: Be casual and brief. Never quote prices or promise discounts. If the lead wants a test drive, hand over to a seller.")}
                aria-label={t("How it should behave")}
                className={`mt-2 ${field}`}
              />
            </div>

            <div className="block">
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                {t("Skill: how it conducts the conversation")}
                {canManage && <AiPen field="skill" current={agent.skill || data.defaultSkill} businessContext={agent.businessContext} onText={(text) => edit({ skill: text })} />}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {t("A basic skill comes ready. Your sales team can calibrate it here later.")}
              </span>
              <textarea
                rows={8}
                maxLength={3000}
                value={agent.skill || data.defaultSkill}
                disabled={!canManage}
                onChange={(event) => edit({ skill: event.target.value })}
                aria-label={t("Skill: how it conducts the conversation")}
                className={`mt-2 ${field}`}
              />
              {canManage && agent.skill.trim() !== "" && agent.skill.trim() !== data.defaultSkill.trim() && (
                <button type="button" onClick={() => edit({ skill: "" })} className="mt-1 text-xs font-medium text-muted hover:text-foreground">
                  {t("Back to the basic skill")}
                </button>
              )}
            </div>

            <div>
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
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
                      })
                    }
                  />
                )}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {t("Asked one at a time, in a natural order. When all are answered, the lead is ready for the seller.")}
              </span>
              <div className="mt-2 space-y-2">
                {agent.questions.map((question, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span className="figure grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-hover">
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
                        onClick={() => edit({ questions: agent.questions.filter((_, i) => i !== index) })}
                        aria-label={t("Remove question")}
                        className="shrink-0 px-2 py-1 text-muted hover:text-error"
                      >
                        ×
                      </button>
                    )}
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
                <span className="flex items-center justify-between gap-2 text-sm font-medium">
                  {t("Message when the lead is ready")}
                  {canManage && <AiPen field="handoffMessage" current={agent.handoffMessage ?? ""} businessContext={agent.businessContext} onText={(text) => edit({ handoffMessage: text })} />}
                </span>
                <input
                  aria-label={t("Message when the lead is ready")}
                  value={agent.handoffMessage ?? ""}
                  maxLength={500}
                  disabled={!canManage}
                  onChange={(event) => edit({ handoffMessage: event.target.value })}
                  placeholder={t("Example: Perfect! One of our sellers will message you here in a few minutes.")}
                  className={`mt-2 ${field}`}
                />
              </div>
              <label className="block">
                <span className="text-sm font-medium">{t("Replies per lead, at most")}</span>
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
                  className="bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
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
              <h2 className="text-base font-semibold tracking-tight">{t("Try it")}</h2>
              {chat.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setChat([]);
                    setChatTurn(null);
                    setChatError(null);
                  }}
                  className="text-xs font-medium text-muted hover:text-foreground"
                >
                  {t("Start over")}
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">
              {t("Write as if you were a lead. Nothing is sent to Instagram, and unsaved changes are already used.")}
            </p>

            <div className="mt-4 min-h-56 flex-1 space-y-2.5 rounded-xl bg-background p-3.5">
              {chat.length === 0 && (
                <p className="py-14 text-center text-sm text-muted">{t("Say hi to start the conversation.")}</p>
              )}
              {chat.map((message, index) => (
                <Bubble key={index} role={message.role}>
                  {message.text}
                </Bubble>
              ))}
              {chatBusy && (
                <Bubble role="SDR" faded>
                  …
                </Bubble>
              )}
            </div>

            {chatTurn && (
              <div className="mt-3 rounded-xl border border-border p-3.5 text-xs">
                <span className={`inline-flex rounded-full px-2.5 py-1 font-semibold ${STATUS[chatTurn.status]?.tone ?? ""}`}>
                  {t(STATUS[chatTurn.status]?.label ?? "In conversation")}
                </span>
                <p className="mt-2 leading-5 text-muted">{chatTurn.summary}</p>
                {chatTurn.answers.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {chatTurn.answers.map((answer, index) => (
                      <li key={index} className="flex gap-2">
                        <span className="text-success">✓</span>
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
                className="shrink-0 bg-foreground px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {t("Send")}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Real conversations */}
      {agent && (
        <section className="panel overflow-hidden">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold tracking-tight">{t("Leads in conversation")}</h2>
          </div>
          {conversations.length === 0 && (
            <p className="px-5 py-12 text-center text-sm text-muted">
              {saved?.enabled
                ? t("No lead has written yet. Direct messages show up here as soon as someone writes.")
                : t("Switch the SDR on and save. Conversations with leads will show up here.")}
            </p>
          )}
          {conversations.map((conversation) => {
            const status = STATUS[conversation.status] ?? STATUS.ACTIVE;
            const open = openId === conversation.id;
            const name = conversation.username ? `@${conversation.username}` : t("Unnamed profile");
            const pending = conversation.messages.filter((message) => message.role === "SDR" && message.status !== "SENT");
            return (
              <div key={conversation.id} className="border-b border-border last:border-0">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : conversation.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-surface-hover"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-note-peach text-xs font-semibold uppercase">
                    {(conversation.username ?? "?").charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{name}</span>
                    <span className="block truncate text-xs text-muted">
                      {conversation.summary ?? conversation.messages.at(-1)?.text ?? ""}
                    </span>
                  </span>
                  {pending.length > 0 && (
                    <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white">
                      {t("To approve")}
                    </span>
                  )}
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}>
                    {t(status.label)}
                  </span>
                  <span className="hidden shrink-0 text-xs text-muted sm:block">
                    {new Date(conversation.lastMessageAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                  </span>
                </button>

                {open && (
                  <div className="grid gap-5 bg-background px-5 py-5 lg:grid-cols-[1.3fr_0.7fr]">
                    <div className="space-y-2.5">
                      {conversation.messages.map((message) => {
                        const waiting = message.role === "SDR" && message.status !== "SENT";
                        return (
                          <div key={message.id}>
                            <Bubble role={message.role} faded={waiting}>
                              {message.text}
                            </Bubble>
                            {waiting && (
                              <div className="mt-1.5 flex items-center justify-end gap-3 text-xs">
                                {message.status === "FAILED" && (
                                  <span className="text-error">{t("Could not send")}</span>
                                )}
                                <button
                                  type="button"
                                  disabled={busyMessage === message.id}
                                  onClick={() => act(message.id, "discard")}
                                  className="font-medium text-muted hover:text-foreground"
                                >
                                  {t("Discard")}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyMessage === message.id}
                                  onClick={() => act(message.id, "send")}
                                  className="bg-accent px-3 py-1 font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                                >
                                  {message.status === "FAILED" ? t("Try again") : t("Approve and send")}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="space-y-4 text-sm">
                      {conversation.answers && conversation.answers.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-muted">{t("What the lead said")}</p>
                          <ul className="mt-2 space-y-2">
                            {conversation.answers.map((answer, index) => (
                              <li key={index}>
                                <span className="block text-xs text-muted">{answer.question}</span>
                                <span className="font-medium">{answer.answer}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {conversation.status === "WAITING" && (
                          <button
                            type="button"
                            disabled={starting === conversation.id}
                            onClick={() => start(conversation.id)}
                            className="bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                          >
                            {starting === conversation.id ? t("Starting...") : t("Start the SDR on this lead")}
                          </button>
                        )}
                        {conversation.status === "WAITING" ? null : conversation.status === "PAUSED" ? (
                          <button
                            type="button"
                            onClick={() => setStatus(conversation.id, "ACTIVE")}
                            className="border border-border px-3 py-1.5 text-xs font-semibold hover:border-border-hover"
                          >
                            {t("Give it back to the SDR")}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setStatus(conversation.id, "PAUSED")}
                            className="border border-border px-3 py-1.5 text-xs font-semibold hover:border-border-hover"
                          >
                            {t("Take over this conversation")}
                          </button>
                        )}
                      </div>
                      {startError?.id === conversation.id && <p className="text-xs text-error">{startError.text}</p>}
                      <p className="text-xs leading-5 text-muted">
                        {t("{sent} of {max} SDR replies used.", { sent: conversation.replies, max: agent.maxReplies })}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
