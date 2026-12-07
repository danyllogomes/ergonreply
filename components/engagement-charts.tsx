"use client";

/**
 * Engagement charts: what people's conversations are about, what they sent
 * each day (written messages and comments apart from reels and posts sent
 * alone), and how many people with buying signs wrote each day.
 */

import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import type { EngagementData } from "@/lib/engagement/data";
import { AXIS, ChartPanel, formatDay, GRID_COLOR, LegendItem, lowerSegment, Table, TooltipBox } from "@/components/overview-charts";

const WRITTEN = "var(--color-chart-1)";
const COMMENTS = "var(--color-chart-2)";
const SHARES = "var(--color-chart-3)";

export const INTENT_INFO: Record<keyof EngagementData["intents"], { label: StaticMessageKey; hint: StaticMessageKey }> = {
  buying: { label: "Wants to buy", hint: "Asked the price, how to pay or how to get it." },
  question: { label: "Asked about the product", hint: "Asked about the product, service or work, without asking to buy yet." },
  business: { label: "Talks about the business", hint: "A real conversation about your subject, no question about buying." },
  casual: { label: "Casual chat", hint: "Personal chat, greetings or topics unrelated to the business." },
  content: { label: "Only sends content", hint: "Mostly reels, posts or stickers, with little or no text." },
  unread: { label: "Not read yet", hint: "This conversation has not been sorted yet." },
};
const INTENT_ORDER = ["buying", "question", "business", "casual", "content", "unread"] as const;

/** People by what their conversation is about. */
function IntentChart({ data }: { data: EngagementData }) {
  const { t, locale } = useI18n();
  const rows = INTENT_ORDER.map((id) => ({ id, label: t(INTENT_INFO[id].label), people: data.intents[id] }));
  const total = rows.reduce((sum, row) => sum + row.people, 0);
  const buying = data.intents.buying + data.intents.question;
  return (
    <ChartPanel
      title={t("What the conversations are about")}
      summary={t("{count} of {total} people asked about a product or about buying", {
        count: buying.toLocaleString(locale),
        total: total.toLocaleString(locale),
      })}
      chart={
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} {...AXIS} />
          <YAxis type="category" dataKey="label" width={170} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as (typeof rows)[number];
              return <TooltipBox title={t(INTENT_INFO[row.id].hint)} rows={[{ label: row.label, value: String(row.people) }]} />;
            }}
          />
          <Bar dataKey="people" fill={WRITTEN} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("What they talk about"), t("People")]}
          rows={rows.map((row) => [row.label, row.people])}
        />
      }
    />
  );
}

/** What people sent per day: written messages, comments, and shares alone. */
function SentChart({ data }: { data: EngagementData }) {
  const { t, locale } = useI18n();
  const sum = (key: "written" | "comments" | "shares") => data.daily.reduce((total, day) => total + day[key], 0);
  const written = sum("written");
  const shares = sum("shares");
  const comments = sum("comments");
  const all = written + shares + comments;
  return (
    <ChartPanel
      title={t("What people sent per day")}
      summary={t("{shares} of {all} messages were only a reel, post or sticker, with no text", {
        shares: shares.toLocaleString(locale),
        all: all.toLocaleString(locale),
      })}
      legend={
        <>
          <LegendItem color={WRITTEN} label={t("Written messages")} />
          <LegendItem color={COMMENTS} label={t("Comments")} />
          <LegendItem color={SHARES} label={t("Reels, posts and stickers")} />
        </>
      }
      chart={
        <BarChart data={data.daily} margin={{ top: 8, right: 24, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(v) => formatDay(v, locale)} minTickGap={24} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const day = payload[0].payload as EngagementData["daily"][number];
              return (
                <TooltipBox
                  title={formatDay(day.date, locale)}
                  rows={[
                    { color: WRITTEN, label: t("Written messages"), value: String(day.written) },
                    { color: COMMENTS, label: t("Comments"), value: String(day.comments) },
                    { color: SHARES, label: t("Reels, posts and stickers"), value: String(day.shares) },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="written" stackId="d" fill={WRITTEN} stroke="var(--color-surface)" strokeWidth={1} shape={lowerSegment("comments", "shares")} isAnimationActive={false} />
          <Bar dataKey="comments" stackId="d" fill={COMMENTS} stroke="var(--color-surface)" strokeWidth={1} shape={lowerSegment("shares")} isAnimationActive={false} />
          <Bar dataKey="shares" stackId="d" fill={SHARES} stroke="var(--color-surface)" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("Date"), t("Written messages"), t("Comments"), t("Reels, posts and stickers")]}
          rows={[...data.daily].reverse().map((day) => [formatDay(day.date, locale), day.written, day.comments, day.shares])}
        />
      }
    />
  );
}

/** People with buying signs who wrote, per day. */
function BuyersChart({ data }: { data: EngagementData }) {
  const { t, locale } = useI18n();
  const days = data.daily.filter((day) => day.buyingPeople > 0).length;
  return (
    <ChartPanel
      title={t("People with buying signs per day")}
      summary={t("They wrote on {count} of the {total} days", { count: days.toLocaleString(locale), total: data.daily.length.toLocaleString(locale) })}
      chart={
        <BarChart data={data.daily} margin={{ top: 8, right: 24, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(v) => formatDay(v, locale)} minTickGap={24} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const day = payload[0].payload as EngagementData["daily"][number];
              return <TooltipBox title={formatDay(day.date, locale)} rows={[{ label: t("People with buying signs"), value: String(day.buyingPeople) }]} />;
            }}
          />
          <Bar dataKey="buyingPeople" fill={COMMENTS} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("Date"), t("People with buying signs")]}
          rows={[...data.daily].reverse().map((day) => [formatDay(day.date, locale), day.buyingPeople])}
        />
      }
    />
  );
}

export function EngagementCharts({ data }: { data: EngagementData }) {
  return (
    <div className="space-y-6">
      <SentChart data={data} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <IntentChart data={data} />
        <BuyersChart data={data} />
      </div>
    </div>
  );
}
