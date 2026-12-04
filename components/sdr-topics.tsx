"use client";

/**
 * The products and topics of one account's SDR. The general guidelines hold
 * for every conversation; a topic adds its own information and approach when
 * the conversation is about it.
 */

import { useState } from "react";
import { useAiError } from "@/components/ai-tools";
import { useI18n } from "@/lib/i18n/provider";

export interface Topic {
  id: string;
  accountId: string;
  name: string;
  whenToUse: string;
  info: string;
  approach: string;
  questions: string[];
  handoffMessage: string | null;
  automationIds: string[];
}

interface Campaign {
  id: string;
  name: string;
  instagramAccountId: string;
}

type Draft = Omit<Topic, "id" | "accountId" | "questions"> & { id?: string; questions: string };

const blank: Draft = { name: "", whenToUse: "", info: "", approach: "", questions: "", handoffMessage: null, automationIds: [] };
const field = "w-full border border-border bg-surface px-3 py-2 text-sm";

export function SdrTopics({
  accountId,
  topics,
  campaigns,
  businessContext,
  canManage,
  onChanged,
}: {
  accountId: string;
  topics: Topic[];
  campaigns: Campaign[];
  businessContext: string;
  canManage: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t } = useI18n();
  const explain = useAiError();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState<"ai" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mine = topics.filter((topic) => topic.accountId === accountId);
  const accountCampaigns = campaigns.filter((campaign) => campaign.instagramAccountId === accountId);
  const edit = (change: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...change } : current));
  const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 8);

  function open(topic?: Topic) {
    setError(null);
    setBrief("");
    setDraft(topic ? { ...topic, questions: topic.questions.join("\n") } : blank);
  }

  async function writeWithAi() {
    if (!draft) return;
    setBusy("ai");
    setError(null);
    try {
      const res = await fetch("/api/sdr/topics/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: brief.trim(),
          businessContext,
          current: {
            name: draft.name,
            whenToUse: draft.whenToUse,
            info: draft.info,
            approach: draft.approach,
            questions: lines(draft.questions),
          },
        }),
      });
      const payload = await res.json();
      if (payload.success) {
        edit({ ...payload.data, questions: (payload.data.questions as string[]).join("\n") });
      } else {
        setError(
          payload.error === "nothing-to-go-on"
            ? t("Describe the product or topic in a line first.")
            : explain(String(payload.error)),
        );
      }
    } catch {
      setError(explain("unavailable"));
    }
    setBusy(null);
  }

  async function save() {
    if (!draft) return;
    setBusy("save");
    setError(null);
    try {
      const res = await fetch("/api/sdr/topics", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          id: draft.id,
          name: draft.name,
          whenToUse: draft.whenToUse,
          info: draft.info,
          approach: draft.approach,
          questions: lines(draft.questions),
          handoffMessage: draft.handoffMessage?.trim() || null,
          automationIds: draft.automationIds,
        }),
      });
      const payload = await res.json();
      if (payload.success) {
        await onChanged();
        setDraft(null);
      } else {
        setError(
          payload.error === "too-many"
            ? t("This account already has the most topics it can have.")
            : t("Could not save. Check the fields and try again."),
        );
      }
    } catch {
      setError(t("Could not save. Check the fields and try again."));
    }
    setBusy(null);
  }

  async function remove(topic: Topic) {
    if (!confirm(t("Delete \"{name}\"? Conversations on it go back to the general guidelines.", { name: topic.name }))) return;
    await fetch(`/api/sdr/topics?id=${encodeURIComponent(topic.id)}`, { method: "DELETE" });
    await onChanged();
  }

  if (draft) {
    return (
      <section className="panel space-y-5 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight">
            {draft.id ? t("Edit product or topic") : t("New product or topic")}
          </h2>
          <button type="button" onClick={() => setDraft(null)} className="text-sm text-muted hover:text-foreground">
            {t("Cancel")}
          </button>
        </div>

        {canManage && (
          <div className="rounded-xl bg-ai-soft/60 p-4">
            <p className="text-sm font-medium text-ai">{t("Write with AI")}</p>
            <p className="mt-1 text-xs text-muted">
              {t("Describe the product or topic in a line. The AI fills in the fields below, and you adjust them.")}
            </p>
            <div className="mt-3 flex gap-2">
              <input
                value={brief}
                maxLength={800}
                onChange={(event) => setBrief(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void writeWithAi();
                  }
                }}
                placeholder={t("Example: financing for used SUVs, entry from 20%, up to 60 months")}
                className={field}
              />
              <button
                type="button"
                onClick={() => void writeWithAi()}
                disabled={busy !== null}
                className="shrink-0 rounded-lg bg-ai px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {busy === "ai" ? t("Writing...") : t("Fill in")}
              </button>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">{t("Name")}</span>
            <input
              value={draft.name}
              maxLength={80}
              disabled={!canManage}
              onChange={(event) => edit({ name: event.target.value })}
              placeholder={t("Example: Used SUVs")}
              className={`mt-2 ${field}`}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">{t("When to use it")}</span>
            <input
              value={draft.whenToUse}
              maxLength={300}
              disabled={!canManage}
              onChange={(event) => edit({ whenToUse: event.target.value })}
              placeholder={t("Example: when the person talks about SUVs, trade-ins or instalments")}
              className={`mt-2 ${field}`}
            />
          </label>
        </div>

        <label className="block">
          <span className="text-sm font-medium">{t("Information")}</span>
          <span className="mt-0.5 block text-xs text-muted">{t("What the SDR may state about it: what it is, prices, terms, deadlines.")}</span>
          <textarea
            value={draft.info}
            rows={5}
            maxLength={3000}
            disabled={!canManage}
            onChange={(event) => edit({ info: event.target.value })}
            className={`mt-2 ${field}`}
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium">{t("How to approach it")}</span>
          <span className="mt-0.5 block text-xs text-muted">{t("The angle that works, objections to expect, what never to promise.")}</span>
          <textarea
            value={draft.approach}
            rows={4}
            maxLength={2000}
            disabled={!canManage}
            onChange={(event) => edit({ approach: event.target.value })}
            className={`mt-2 ${field}`}
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium">{t("Qualifying questions")}</span>
          <span className="mt-0.5 block text-xs text-muted">{t("One per line. Empty uses the general questions.")}</span>
          <textarea
            value={draft.questions}
            rows={3}
            disabled={!canManage}
            onChange={(event) => edit({ questions: event.target.value })}
            className={`mt-2 ${field}`}
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium">{t("Handoff message")}</span>
          <span className="mt-0.5 block text-xs text-muted">{t("Optional. Empty uses the general one.")}</span>
          <input
            value={draft.handoffMessage ?? ""}
            maxLength={500}
            disabled={!canManage}
            onChange={(event) => edit({ handoffMessage: event.target.value })}
            className={`mt-2 ${field}`}
          />
        </label>

        {accountCampaigns.length > 0 && (
          <div>
            <p className="text-sm font-medium">{t("Campaigns about it")}</p>
            <p className="mt-0.5 text-xs text-muted">{t("Whoever asks for the offer of one of these starts the conversation on this topic.")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {accountCampaigns.map((campaign) => {
                const on = draft.automationIds.includes(campaign.id);
                return (
                  <button
                    key={campaign.id}
                    type="button"
                    disabled={!canManage}
                    aria-pressed={on}
                    onClick={() =>
                      edit({
                        automationIds: on
                          ? draft.automationIds.filter((id) => id !== campaign.id)
                          : [...draft.automationIds, campaign.id],
                      })
                    }
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                      on ? "border-ai bg-ai-soft text-ai" : "border-border text-muted hover:border-border-hover hover:text-foreground"
                    }`}
                  >
                    {campaign.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && <p className="text-sm text-error">{error}</p>}
        {canManage && (
          <div className="flex items-center gap-3 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy !== null || !draft.name.trim()}
              className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              {busy === "save" ? t("Saving...") : t("Save")}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">{t("Products and topics")}</h2>
          <p className="mt-1 text-xs text-muted">
            {t("What the SDR reads only when the conversation is about it. The general guidelines hold for everything.")}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => open()}
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            {t("New product or topic")}
          </button>
        )}
      </div>

      {mine.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted">
          {t("No product or topic yet. Without one the SDR uses only the general guidelines.")}
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {mine.map((topic) => (
            <li key={topic.id} className="flex items-start justify-between gap-4 rounded-xl border border-border p-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{topic.name}</p>
                {topic.whenToUse && <p className="mt-1 text-xs leading-5 text-muted">{topic.whenToUse}</p>}
                {topic.automationIds.length > 0 && (
                  <p className="mt-2 text-[11px] font-medium text-ai">
                    {t("{count} linked campaigns", { count: topic.automationIds.length })}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-3 text-sm">
                <button type="button" onClick={() => open(topic)} className="font-medium text-foreground hover:underline">
                  {canManage ? t("Edit") : t("View")}
                </button>
                {canManage && (
                  <button type="button" onClick={() => void remove(topic)} className="text-error hover:underline">
                    {t("Delete")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
