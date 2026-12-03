"use client";

import { useI18n } from "@/lib/i18n/provider";

/**
 * Stat Card
 *
 * One figure with its label, an optional icon on a tinted chip, and an
 * optional trend.
 */

const TONES = {
  accent: "bg-accent-soft text-accent",
  sky: "bg-note-sky text-note-sky-ink",
  peach: "bg-note-peach text-note-peach-ink",
  yellow: "bg-note-yellow/60 text-note-yellow-ink",
  green: "bg-success/10 text-success",
  red: "bg-error/10 text-error",
  plain: "bg-surface-hover text-muted",
} as const;

interface StatCardProps {
  label: string;
  value: string | number;
  trend?: string;
  trendUp?: boolean;
  icon?: React.ReactNode;
  tone?: keyof typeof TONES;
}

export default function StatCard({ label, value, trend, trendUp, icon, tone = "plain" }: StatCardProps) {
  const { t, locale } = useI18n();
  return (
    <div className="panel p-4 transition-colors hover:border-border-hover">
      {icon && (
        <span className={`mb-3 grid h-8 w-8 place-items-center rounded-lg ${TONES[tone]}`}>
          {icon}
        </span>
      )}
      <p className="truncate text-[13px] font-medium text-muted">{label}</p>
      <p className="figure mt-1.5 text-[28px] font-semibold leading-none tracking-tight text-foreground">
        {typeof value === "number" ? value.toLocaleString(locale) : value}
      </p>
      {trend && (
        <p className={`mt-2 text-xs ${trendUp ? "text-success" : "text-error"}`}>
          {trendUp ? t("Up") : t("Down")} {trend}
        </p>
      )}
    </div>
  );
}
