"use client";

/**
 * A campaign's charts: what happened each day, the path from comment to click,
 * the hours people comment, and the words that triggered it. One y-axis per
 * chart; the time charts have a table view.
 */

import { useI18n } from "@/lib/i18n/provider";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import type { CampaignInsights } from "@/app/api/automations/insights/route";
import { AXIS, ChartPanel, GRID_COLOR, LegendItem, Table, TooltipBox, formatDay } from "@/components/overview-charts";

const COMMENTS = "var(--color-chart-1)";
const SENT = "var(--color-chart-2)";
const CLICKS = "var(--color-chart-3)";

export function CampaignDailyChart({ data }: { data: CampaignInsights }) {
  const { t, locale } = useI18n();
  const busiest = data.days.reduce<CampaignInsights["days"][number] | null>(
    (best, d) => (!best || d.comments > best.comments ? d : best),
    null,
  );
  return (
    <ChartPanel
      title={t("Activity per day")}
      summary={
        busiest && busiest.comments > 0
          ? t("busiest day: {day}", { day: formatDay(busiest.date, locale) })
          : t("No comments yet")
      }
      legend={
        <>
          <LegendItem color={COMMENTS} label={t("Comments")} />
          <LegendItem color={SENT} label={t("DMs sent")} />
          <LegendItem color={CLICKS} label={t("Clicks")} />
        </>
      }
      chart={
        <LineChart data={data.days} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(v) => formatDay(v, locale)} minTickGap={24} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ stroke: "var(--color-border-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as CampaignInsights["days"][number];
              return (
                <TooltipBox
                  title={formatDay(d.date, locale)}
                  rows={[
                    { color: COMMENTS, label: t("Comments"), value: String(d.comments) },
                    { color: SENT, label: t("DMs sent"), value: String(d.sent) },
                    { color: CLICKS, label: t("Clicks"), value: String(d.clicks) },
                  ]}
                />
              );
            }}
          />
          {(
            [
              ["comments", COMMENTS],
              ["sent", SENT],
              ["clicks", CLICKS],
            ] as const
          ).map(([key, color]) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={color}
              strokeWidth={2}
              dot={data.days.length <= 14 ? { r: 4, strokeWidth: 2, stroke: "var(--color-surface)", fill: color } : false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--color-surface)" }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      }
      table={
        <Table
          head={[t("Date"), t("Comments"), t("DMs sent"), t("Clicks")]}
          rows={[...data.days].reverse().map((d) => [formatDay(d.date, locale), d.comments, d.sent, d.clicks])}
        />
      }
    />
  );
}

/** Comment → direct message → click, each step against the one before it. */
export function CampaignFunnel({ data }: { data: CampaignInsights }) {
  const { t, locale } = useI18n();
  const steps = [
    { label: t("Comments"), value: data.funnel.comments, color: COMMENTS },
    { label: t("DMs sent"), value: data.funnel.sent, color: SENT },
    { label: t("People who clicked"), value: data.funnel.clicked, color: CLICKS },
  ];
  const top = Math.max(1, steps[0].value);
  return (
    <div className="panel rounded p-4 sm:p-6">
      <h2 className="text-sm font-semibold text-foreground">{t("From comment to click")}</h2>
      <p className="mt-1 text-sm text-muted">{t("How many people moved on at each step")}</p>
      <div className="mt-5 space-y-4">
        {steps.map((step, i) => {
          const previous = i ? steps[i - 1].value : 0;
          return (
            <div key={step.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-foreground">{step.label}</span>
                <span className="font-semibold text-foreground">
                  {step.value.toLocaleString(locale)}
                  {i > 0 && (
                    <span className="ml-2 text-xs font-normal text-muted">
                      {previous ? `${Math.round((step.value / previous) * 100)}%` : "—"}
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-hover">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(step.value ? 2 : 0, (step.value / top) * 100)}%`, background: step.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
        <div>
          <dt className="text-xs text-muted">{t("Public replies")}</dt>
          <dd className="font-semibold text-foreground">{data.publicReplies.toLocaleString(locale)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t("Skipped sends")}</dt>
          <dd className="font-semibold text-foreground">{data.outcomes.skipped.toLocaleString(locale)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function CampaignHoursChart({ data }: { data: CampaignInsights }) {
  const { t } = useI18n();
  const peak = data.hours.reduce((best, h) => (h.comments > best.comments ? h : best), data.hours[0]);
  const label = (hour: number) => `${String(hour).padStart(2, "0")}h`;
  return (
    <ChartPanel
      title={t("Comments by time of day")}
      summary={peak.comments > 0 ? t("Most comments around {hour}", { hour: label(peak.hour) }) : t("No comments yet")}
      chart={
        <BarChart data={data.hours} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="hour" tickFormatter={label} interval={2} {...AXIS} />
          <YAxis allowDecimals={false} width={36} {...AXIS} />
          <Tooltip
            cursor={{ fill: "var(--color-surface-hover)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const h = payload[0].payload as CampaignInsights["hours"][number];
              return <TooltipBox title={label(h.hour)} rows={[{ color: COMMENTS, label: t("Comments"), value: String(h.comments) }]} />;
            }}
          />
          <Bar dataKey="comments" fill={COMMENTS} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      }
      table={
        <Table
          head={[t("Time"), t("Comments")]}
          rows={data.hours.filter((h) => h.comments).map((h) => [label(h.hour), h.comments])}
        />
      }
    />
  );
}

export function CampaignKeywords({ data }: { data: CampaignInsights }) {
  const { t, locale } = useI18n();
  const top = Math.max(1, ...data.keywords.map((k) => k.count));
  return (
    <div className="panel rounded p-4 sm:p-6">
      <h2 className="text-sm font-semibold text-foreground">{t("Words that triggered it")}</h2>
      <p className="mt-1 text-sm text-muted">{t("The keyword found in each comment")}</p>
      {data.keywords.length === 0 ? (
        <p className="mt-5 text-sm text-muted">{t("No keyword matches yet")}</p>
      ) : (
        <ul className="mt-5 space-y-3">
          {data.keywords.map((k) => (
            <li key={k.keyword}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate text-foreground">{k.keyword}</span>
                <span className="font-semibold text-foreground">{k.count.toLocaleString(locale)}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-hover">
                <div className="h-full rounded-full" style={{ width: `${(k.count / top) * 100}%`, background: COMMENTS }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
