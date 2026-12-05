"use client";

/**
 * The Overview's 30-day charts: what came in each day (comments and direct
 * messages, stacked, plus new people) and how each post published in the
 * period did. One y-axis per chart; every chart has a table view.
 */

import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyActivityPoint } from "@/lib/reports/daily-activity";
import type { OverviewPost } from "@/app/api/instagram/overview/route";

const MESSAGES_COLOR = "var(--color-chart-1)";
const COMMENTS_COLOR = "var(--color-chart-2)";
export const GRID_COLOR = "var(--color-border)";
const AXIS_TEXT = "var(--color-muted)";
export const AXIS = {
  tick: { fill: AXIS_TEXT, fontSize: 12 },
  stroke: GRID_COLOR,
  tickLine: false,
} as const;

export function formatDay(iso: string, locale: Locale): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * The lower segment of a two-part stacked bar: round its top when nothing
 * sits on it, so every bar ends the same way.
 */
export function lowerSegment(...upperKeys: string[]) {
  function LowerSegment(props: unknown) {
    const p = props as React.ComponentProps<typeof Rectangle> & { payload?: Record<string, number> };
    const covered = upperKeys.some((key) => p.payload?.[key]);
    return <Rectangle {...p} radius={covered ? 0 : [4, 4, 0, 0]} />;
  }
  return LowerSegment;
}

/** A panel with a title, a one-line summary, and a chart / table switch. */
export function ChartPanel({
  title,
  summary,
  legend,
  chart,
  table,
}: {
  title: string;
  summary: ReactNode;
  legend?: ReactNode;
  chart: ReactNode;
  table: ReactNode;
}) {
  const { t } = useI18n();
  const [showTable, setShowTable] = useState(false);
  return (
    <div className="panel rounded p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="mt-1 text-sm text-muted">{summary}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="rounded border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground"
        >
          {showTable ? t("Show chart") : t("Show table")}
        </button>
      </div>
      {showTable ? (
        <div className="mt-4 max-h-72 overflow-y-auto">{table}</div>
      ) : (
        <>
          {legend && <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">{legend}</div>}
          <div className="mt-4 h-56 sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              {chart as React.ReactElement}
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}

export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}

export function TooltipBox({ title, rows }: { title: string; rows: Array<{ color?: string; label: string; value: string }> }) {
  return (
    <div className="rounded border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="text-muted">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="mt-1 flex items-center gap-2 text-foreground">
          {row.color && <span className="h-2 w-2 rounded-sm" style={{ background: row.color }} />}
          <span>{row.label}</span>
          <span className="ml-auto pl-3 font-semibold">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: Array<Array<ReactNode>> }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-zinc-500">
          {head.map((cell, i) => (
            <th key={cell} className={`py-2 font-medium ${i ? "px-3 text-right" : "pr-4"}`}>{cell}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r} className="border-b border-border last:border-0">
            {row.map((cell, i) => (
              <td key={i} className={`py-2 ${i ? "px-3 text-right text-muted" : "pr-4 text-foreground"}`}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Comments and direct messages received per day, stacked. */
export function ActivityChart({ data }: { data: DailyActivityPoint[] }) {
  const { t, locale } = useI18n();
  const comments = data.reduce((sum, d) => sum + d.comments, 0);
  const messages = data.reduce((sum, d) => sum + d.messages, 0);
  const busiest = data.reduce<DailyActivityPoint | null>(
    (best, d) => (!best || d.comments + d.messages > best.comments + best.messages ? d : best),
    null,
  );
  return (
    <ChartPanel
      title={t("Interactions received per day")}
      summary={
        <>
          {t("{messages} direct messages and {comments} comments in the last 30 days", {
            messages: messages.toLocaleString(locale),
            comments: comments.toLocaleString(locale),
          })}
          {busiest && busiest.comments + busiest.messages > 0 && (
            <> · {t("busiest day: {day}", { day: formatDay(busiest.date, locale) })}</>
          )}
        </>
      }
      legend={
        <>
          <LegendItem color={MESSAGES_COLOR} label={t("Direct messages")} />
          <LegendItem color={COMMENTS_COLOR} label={t("Comments")} />
        </>
      }
      chart={
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(v) => formatDay(v, locale)} minTickGap={24} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as DailyActivityPoint;
              return (
                <TooltipBox
                  title={formatDay(point.date, locale)}
                  rows={[
                    { color: MESSAGES_COLOR, label: t("Direct messages"), value: String(point.messages) },
                    { color: COMMENTS_COLOR, label: t("Comments"), value: String(point.comments) },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="messages" stackId="in" fill={MESSAGES_COLOR} stroke="var(--color-surface)" strokeWidth={1} shape={lowerSegment("comments")} isAnimationActive={false} />
          <Bar dataKey="comments" stackId="in" fill={COMMENTS_COLOR} stroke="var(--color-surface)" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("Date"), t("Direct messages"), t("Comments")]}
          rows={[...data].reverse().map((d) => [formatDay(d.date, locale), d.messages, d.comments])}
        />
      }
    />
  );
}

/** People who wrote or commented for the first time, per day. */
export function NewContactsChart({ data }: { data: DailyActivityPoint[] }) {
  const { t, locale } = useI18n();
  const total = data.reduce((sum, d) => sum + d.newContacts, 0);
  return (
    <ChartPanel
      title={t("New people per day")}
      summary={t("{count} people interacted for the first time in the last 30 days", { count: total.toLocaleString(locale) })}
      chart={
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(v) => formatDay(v, locale)} minTickGap={24} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as DailyActivityPoint;
              return (
                <TooltipBox
                  title={formatDay(point.date, locale)}
                  rows={[{ label: t("New people"), value: String(point.newContacts) }]}
                />
              );
            }}
          />
          <Bar dataKey="newContacts" fill={MESSAGES_COLOR} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("Date"), t("New people")]}
          rows={[...data].reverse().map((d) => [formatDay(d.date, locale), d.newContacts])}
        />
      }
    />
  );
}

/** Likes and comments of each post published in the period, oldest first. */
export function PostsChart({ posts }: { posts: OverviewPost[] }) {
  const { t, locale } = useI18n();
  if (!posts.length) return null;
  const rows = [...posts]
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((p, i) => ({
      key: `${i}`,
      label: formatDay(p.timestamp, locale),
      caption: p.caption || t("{type} post", { type: p.mediaType }),
      likes: p.likes,
      comments: p.comments,
    }));
  const best = rows.reduce((top, r) => (r.likes + r.comments > top.likes + top.comments ? r : top), rows[0]);
  return (
    <ChartPanel
      title={t("Interactions per post")}
      summary={t("{count} posts in the last 30 days · best: {caption}", {
        count: rows.length,
        caption: best.caption.slice(0, 50),
      })}
      legend={
        <>
          <LegendItem color={MESSAGES_COLOR} label={t("Likes")} />
          <LegendItem color={COMMENTS_COLOR} label={t("Comments")} />
        </>
      }
      chart={
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={rows.length > 12 ? 2 : "25%"}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="key" tickFormatter={(_, i) => rows[i]?.label ?? ""} minTickGap={16} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as (typeof rows)[number];
              return (
                <TooltipBox
                  title={`${row.label} · ${row.caption.slice(0, 40)}`}
                  rows={[
                    { color: MESSAGES_COLOR, label: t("Likes"), value: String(row.likes) },
                    { color: COMMENTS_COLOR, label: t("Comments"), value: String(row.comments) },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="likes" stackId="p" fill={MESSAGES_COLOR} stroke="var(--color-surface)" strokeWidth={1} shape={lowerSegment("comments")} isAnimationActive={false} />
          <Bar dataKey="comments" stackId="p" fill={COMMENTS_COLOR} stroke="var(--color-surface)" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("Post"), t("Likes"), t("Comments"), t("Date")]}
          rows={[...rows].reverse().map((r) => [r.caption.slice(0, 60), r.likes, r.comments, r.label])}
        />
      }
    />
  );
}

/** Accounts reached per day, from Instagram's account insights. */
export function ReachChart({ data }: { data: Array<{ date: string; reach: number }> }) {
  const { t, locale } = useI18n();
  if (data.length < 2) return null;
  const peak = data.reduce((top, d) => (d.reach > top.reach ? d : top), data[0]);
  const average = Math.round(data.reduce((sum, d) => sum + d.reach, 0) / data.length);
  return (
    <ChartPanel
      title={t("Accounts reached per day")}
      summary={t("{average} a day on average · peak of {peak} on {day}", {
        average: average.toLocaleString(locale),
        peak: peak.reach.toLocaleString(locale),
        day: formatDay(peak.date, locale),
      })}
      chart={
        <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(v) => formatDay(v, locale)} minTickGap={24} {...AXIS} />
          <YAxis allowDecimals={false} width={44} {...AXIS} />
          <Tooltip
            cursor={{ stroke: GRID_COLOR, strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as { date: string; reach: number };
              return (
                <TooltipBox
                  title={formatDay(point.date, locale)}
                  rows={[{ label: t("Accounts reached"), value: point.reach.toLocaleString(locale) }]}
                />
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="reach"
            stroke={MESSAGES_COLOR}
            strokeWidth={2}
            fill={MESSAGES_COLOR}
            fillOpacity={0.12}
            dot={false}
            activeDot={{ r: 4, fill: MESSAGES_COLOR, stroke: "var(--color-surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      }
      table={
        <Table
          head={[t("Date"), t("Accounts reached")]}
          rows={[...data].reverse().map((d) => [formatDay(d.date, locale), d.reach.toLocaleString(locale)])}
        />
      }
    />
  );
}
