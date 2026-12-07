"use client";

import { useI18n } from "@/lib/i18n/provider";

/**
 * One figure with its label: a tile of the mosaic. Put tiles that belong
 * together inside one `.mosaic` grid; the hairline joints between them come
 * from the grid, not from each tile.
 *
 * `tone="red"` marks a figure that reports a problem (failed deliveries): the
 * figure takes the error colour only when it is above zero, and the label
 * already says what it is, so colour is never the only signal.
 */

interface StatCardProps {
  label: string;
  value: string | number;
  /** A short line under the figure: the period, a comparison. */
  note?: string;
  trend?: string;
  trendUp?: boolean;
  tone?: "plain" | "red";
}

export default function StatCard({ label, value, note, trend, trendUp, tone = "plain" }: StatCardProps) {
  const { t, locale } = useI18n();
  const alarming = tone === "red" && typeof value === "number" && value > 0;
  return (
    <div className="flex min-h-[104px] flex-col px-4 py-4 sm:px-5">
      <p className="truncate text-[13px] font-medium text-muted">{label}</p>
      <p
        className={`figure-display mt-auto flex items-center gap-1.5 pt-3 text-[28px] font-semibold leading-none ${alarming ? "text-error" : "text-foreground"}`}
      >
        {/* A problem figure carries the same "!" as the failed badge, so it never
            relies on colour alone (the error red sits close to the brand red). */}
        {alarming && (
          <svg viewBox="0 0 16 16" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" strokeWidth="1.5" />
            <path d="M8 4.75v3.75M8 11.25v.01" />
          </svg>
        )}
        {typeof value === "number" ? value.toLocaleString(locale) : value}
      </p>
      {(note || trend) && (
        <p className="mt-2 truncate text-xs text-muted">
          {trend && (
            <span className={trendUp ? "text-success" : "text-error"}>
              {trendUp ? t("Up") : t("Down")} {trend}
            </span>
          )}
          {trend && note ? " " : ""}
          {note}
        </p>
      )}
    </div>
  );
}
