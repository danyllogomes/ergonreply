"use client";

import type { StaticMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";

/**
 * The state of one delivery. Each state has its own small glyph as well as
 * its colour, so it reads without colour too.
 */

type Glyph = "sent" | "failed" | "waiting" | "skipped";

const statusConfig: Record<string, { tone: string; label: StaticMessageKey; glyph: Glyph }> = {
  SENT: { tone: "bg-success/10 text-success", label: "Sent", glyph: "sent" },
  FAILED: { tone: "bg-error/10 text-error", label: "Failed", glyph: "failed" },
  PENDING: { tone: "bg-warning/10 text-warning", label: "Pending", glyph: "waiting" },
  SKIPPED_DEDUP: { tone: "bg-stone text-muted", label: "Dedup", glyph: "skipped" },
  SKIPPED_RATE_LIMIT: { tone: "bg-warning/10 text-warning", label: "Rate limited", glyph: "waiting" },
  SKIPPED_PLAN_LIMIT: { tone: "bg-warning/10 text-warning", label: "Skipped", glyph: "skipped" },
  SKIPPED_NO_MATCH: { tone: "bg-stone text-muted", label: "No match", glyph: "skipped" },
};

const GLYPHS: Record<Glyph, React.ReactNode> = {
  sent: <path d="m3.5 8.5 3 3 6-7" />,
  failed: <path d="M8 4v5M8 11.75v.01" />,
  waiting: (
    <>
      <circle cx="8" cy="8" r="5" />
      <path d="M8 5.5V8l1.75 1.25" />
    </>
  ),
  skipped: <path d="M4 8h8" />,
};

export default function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const config = statusConfig[status] ?? statusConfig.PENDING;

  return (
    <span className={`tag shrink-0 ${config.tone}`}>
      <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
        {GLYPHS[config.glyph]}
      </svg>
      {t(config.label)}
    </span>
  );
}
