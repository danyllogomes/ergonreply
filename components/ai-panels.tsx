"use client";

/**
 * The AI readings shown next to the numbers: a campaign's written summary, the
 * workspace's next steps, and the plain-language reading of a failed delivery.
 */

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { AiButton, askAi, useAiError } from "@/components/ai-tools";

export function CampaignAiSummary({ automationId }: { automationId: string }) {
  const { t } = useI18n();
  const explain = useAiError();
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function write() {
    setBusy(true);
    setNote(null);
    setCopied(false);
    const result = await askAi<{ summary: string; empty: boolean }>({
      action: "campaign-summary",
      automationId,
    });
    setBusy(false);
    if (!result.ok) return setNote(explain(result.error));
    if (result.data.empty) {
      setSummary(null);
      return setNote(t("This campaign has no comments yet, so there is nothing to summarize."));
    }
    setSummary(result.data.summary);
  }

  return (
    <div className="space-y-2 rounded-lg border border-accent/30 bg-accent/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">{t("Results in words")}</h2>
        <AiButton onClick={write} busy={busy}>
          {summary ? t("Write again") : t("Summarize with AI")}
        </AiButton>
      </div>
      {summary ? (
        <>
          <p className="whitespace-pre-line text-sm text-foreground">{summary}</p>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(summary);
              setCopied(true);
            }}
            className="text-xs font-medium text-accent hover:underline"
          >
            {copied ? t("Copied") : t("Copy text")}
          </button>
        </>
      ) : (
        !note && (
          <p className="text-xs text-muted">
            {t("A short paragraph about this campaign's results, ready to paste into a client report.")}
          </p>
        )
      )}
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}

interface RecommendationData {
  items: Array<{ title: string; detail: string }>;
  generatedAt: string;
  empty: boolean;
}

export function AiRecommendations() {
  const { t, locale } = useI18n();
  const explain = useAiError();
  const [data, setData] = useState<RecommendationData | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nothing is requested until the person asks for it.
  async function refresh(force = true) {
    setAsked(true);
    setBusy(true);
    setError(null);
    const result = await askAi<RecommendationData>({ action: "recommendations", refresh: force });
    setBusy(false);
    if (result.ok) setData(result.data);
    else setError(result.error);
  }

  // Nothing to compare yet, or AI is not switched on for the installation:
  // the panel would only be an empty box on everyone's dashboard.
  if (data?.empty) return null;

  if (!asked) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-note-peach/45 px-4 py-3 sm:px-6">
        <p className="text-sm font-semibold text-foreground">
          <span aria-hidden className="text-accent">✦</span> {t("Recommended next steps")}
        </p>
        <AiButton onClick={() => refresh(false)}>{t("See what to do next")}</AiButton>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-note-peach/45 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            <span aria-hidden className="text-accent">✦</span> {t("Recommended next steps")}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {data
              ? t("Written by AI from the last 60 days · updated {date}", {
                  date: new Date(data.generatedAt).toLocaleString(locale, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                })
              : t("Written by AI from the last 60 days of your campaigns.")}
          </p>
        </div>
        {!busy && (
          <AiButton onClick={() => refresh(true)}>{t("Update")}</AiButton>
        )}
      </div>
      {busy && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="loading-block h-10 rounded-lg bg-surface/70" />
          ))}
        </div>
      )}
      {!busy && error && <p className="text-sm text-muted">{explain(error)}</p>}
      {!busy && !error && data && (
        <ol className="grid gap-4 md:grid-cols-3">
          {data.items.map((item, index) => (
            <li key={index} className="rounded-lg bg-surface p-4">
              <p className="text-sm font-semibold text-foreground">{item.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.detail}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function FailureExplainer({ logId }: { logId: string }) {
  const { t } = useI18n();
  const explain = useAiError();
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ meaning: string; action: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setBusy(true);
    setError(null);
    const result = await askAi<{ meaning: string; action: string }>({
      action: "explain-failure",
      logId,
    });
    setBusy(false);
    if (result.ok) setAnswer(result.data);
    else setError(explain(result.error));
  }

  if (answer) {
    return (
      <div className="mt-2 max-w-xs whitespace-normal rounded-lg border border-accent/30 bg-accent/5 p-2 text-xs">
        <p className="text-foreground">{answer.meaning}</p>
        <p className="mt-1 text-muted">
          <span className="font-semibold text-foreground">{t("What to do:")}</span> {answer.action}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-2">
      <AiButton onClick={ask} busy={busy}>
        {t("Explain")}
      </AiButton>
      {error && <p className="mt-1 max-w-xs whitespace-normal text-xs text-muted">{error}</p>}
    </div>
  );
}
