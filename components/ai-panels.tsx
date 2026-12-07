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
    <div className="panel space-y-3 rounded p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{t("Results in words")}</h2>
          {!summary && (
            <p className="mt-1 text-sm text-muted">{t("A paragraph about the results, ready to send to your client.")}</p>
          )}
        </div>
        <AiButton onClick={write} busy={busy}>
          {summary ? t("Write again") : t("Summarize with AI")}
        </AiButton>
      </div>
      {summary ? (
        <>
          <p className="max-w-4xl whitespace-pre-line text-sm leading-relaxed text-foreground">{summary}</p>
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
        null
      )}
      {note && <p className="text-xs text-muted">{note}</p>}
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
