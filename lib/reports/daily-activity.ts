import { prisma } from "@/lib/db/client";
import { lastDays, type Period } from "@/lib/reports/period";

/** Days are counted in the timezone the team works in. */
export const REPORT_TIMEZONE = "America/Sao_Paulo";

export interface DailyActivityPoint {
  /** YYYY-MM-DD in REPORT_TIMEZONE. */
  date: string;
  comments: number;
  messages: number;
  newContacts: number;
}

/** The calendar day of a moment, in the report's timezone. */
export function dayKey(moment: Date): string {
  return moment.toLocaleDateString("en-CA", { timeZone: REPORT_TIMEZONE });
}

/** The last `days` calendar days, oldest first, each with zero counts. */
export function emptyDays(days: number, now = new Date()): DailyActivityPoint[] {
  const out: DailyActivityPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    out.push({
      date: dayKey(new Date(now.getTime() - i * 86_400_000)),
      comments: 0,
      messages: 0,
      newContacts: 0,
    });
  }
  return out;
}

/**
 * Comments and direct messages received per day, and people seen for the
 * first time, over a period (the last `days` days when given a number). Read
 * from the contacts the webhooks and the history fill record, so it needs no
 * call to Instagram.
 */
export async function getDailyActivity(
  instagramAccountId: string,
  range: number | Period = 30,
): Promise<DailyActivityPoint[]> {
  const period = typeof range === "number" ? lastDays(range) : range;
  const series: DailyActivityPoint[] = period.days.map((date) => ({ date, comments: 0, messages: 0, newContacts: 0 }));
  const index = new Map(series.map((point) => [point.date, point]));

  const [events, contacts] = await Promise.all([
    prisma.contactEvent.findMany({
      where: { createdAt: { gte: period.start, lte: period.end }, contact: { instagramAccountId } },
      select: { kind: true, createdAt: true },
    }),
    prisma.contact.findMany({
      where: { instagramAccountId, firstSeenAt: { gte: period.start, lte: period.end } },
      select: { firstSeenAt: true },
    }),
  ]);

  for (const event of events) {
    const point = index.get(dayKey(event.createdAt));
    if (!point) continue;
    if (event.kind === "comment") point.comments++;
    else if (event.kind === "message") point.messages++;
  }
  for (const contact of contacts) {
    const point = index.get(dayKey(contact.firstSeenAt));
    if (point) point.newContacts++;
  }
  return series;
}
