"use client";

import type { StaticMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
/**
 * Status label for DM status: a small pill with a dot, coloured by state.
 */

const statusConfig: Record<string, { text: string; label: StaticMessageKey }> = {
  SENT: { text: "bg-success/10 text-success", label: "Sent" },
  FAILED: { text: "bg-error/10 text-error", label: "Failed" },
  PENDING: { text: "bg-warning/10 text-warning", label: "Pending" },
  SKIPPED_DEDUP: { text: "bg-surface-hover text-muted", label: "Dedup" },
  SKIPPED_RATE_LIMIT: { text: "bg-warning/10 text-warning", label: "Rate limited" },
  SKIPPED_PLAN_LIMIT: { text: "bg-warning/10 text-warning", label: "Skipped" },
  SKIPPED_NO_MATCH: { text: "bg-surface-hover text-muted", label: "No match" },
};

interface StatusBadgeProps {
  status: string;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const { t } = useI18n();
  const config = statusConfig[status] ?? statusConfig.PENDING;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${config.text}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {t(config.label)}
    </span>
  );
}
