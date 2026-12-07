"use client";

/**
 * Shared pieces for the AI helpers: the request, its error wording, the button
 * and the tone chips under a message field.
 */

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function askAi<T>(body: Record<string, unknown>): Promise<AiResult<T>> {
  try {
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await res.json();
    if (payload.success) return { ok: true, data: payload.data as T };
    return { ok: false, error: String(payload.error ?? "unavailable") };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

export function useAiError() {
  const { t } = useI18n();
  return (error: string) =>
    error === "limit"
      ? t("You reached the AI usage limit for now. Try again in an hour.")
      : error === "not-enabled"
        ? t("AI is not switched on yet. The administrator needs to add the Claude key in Settings.")
        : error === "key-refused"
          ? t("Claude refused the saved key, or its account is out of credit. The administrator needs to check it in Settings.")
        : t("The AI assistant could not answer. Try again in a moment.");
}

export function AiButton({
  onClick,
  busy,
  disabled,
  children,
  variant = "soft",
}: {
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  variant?: "soft" | "solid";
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className={`btn h-8 px-3 text-xs ${variant === "solid" ? "btn-primary" : "btn-secondary"}`}
    >
      {busy ? t("Writing...") : children}
    </button>
  );
}

const TONES = [
  { style: "shorter", label: "Shorter" },
  { style: "casual", label: "More casual" },
  { style: "formal", label: "More formal" },
  { style: "persuasive", label: "More persuasive" },
  { style: "emoji", label: "Add emoji" },
  { style: "no_emoji", label: "No emoji" },
] as const;

/** Chips that rewrite the message above them, with a way back. */
export function ToneChips({
  value,
  onChange,
  maxLength = 1000,
}: {
  value: string;
  onChange: (text: string) => void;
  maxLength?: number;
}) {
  const { t } = useI18n();
  const explain = useAiError();
  const [busy, setBusy] = useState<string | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!value.trim() && previous === null) return null;

  async function rewrite(style: string) {
    setBusy(style);
    setError(null);
    const result = await askAi<{ text: string }>({
      action: "rewrite",
      text: value,
      style,
      maxLength,
    });
    setBusy(null);
    if (!result.ok) return setError(explain(result.error));
    setPrevious(value);
    onChange(result.data.text);
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {TONES.map((tone) => (
          <button
            key={tone.style}
            type="button"
            disabled={busy !== null || !value.trim()}
            onClick={() => rewrite(tone.style)}
            className="h-6 rounded-md border border-border-hover px-2 text-[11px] text-muted transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
          >
            {busy === tone.style ? t("Writing...") : t(tone.label)}
          </button>
        ))}
        {previous !== null && busy === null && (
          <button
            type="button"
            onClick={() => {
              onChange(previous);
              setPrevious(null);
            }}
            className="text-[11px] font-medium text-accent hover:underline"
          >
            {t("Undo")}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}
