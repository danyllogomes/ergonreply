import { dayKey } from "@/lib/reports/daily-activity";

/**
 * A reporting period: whole calendar days in the team's timezone, from `from`
 * to `to` inclusive. Read from `?from=YYYY-MM-DD&to=YYYY-MM-DD`; without them,
 * the last 30 days.
 */
export interface Period {
  from: string;
  to: string;
  /** Every day of the period, oldest first. */
  days: string[];
  /** First and last instant covered (loose by a day on each side; days are filtered by dayKey). */
  start: Date;
  end: Date;
}

export const DEFAULT_PERIOD_DAYS = 30;
export const MAX_PERIOD_DAYS = 366;
const DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Noon UTC of a calendar day: safe to step by whole days. */
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = noon(from).getTime(); t <= noon(to).getTime() && out.length < MAX_PERIOD_DAYS; t += DAY) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

export function makePeriod(from: string, to: string): Period {
  const days = daysBetween(from, to);
  return {
    from: days[0] ?? from,
    to: days.at(-1) ?? to,
    days,
    start: new Date(noon(days[0] ?? from).getTime() - 1.5 * DAY),
    end: new Date(noon(days.at(-1) ?? to).getTime() + 1.5 * DAY),
  };
}

export function lastDays(count: number, now = new Date()): Period {
  return makePeriod(dayKey(new Date(now.getTime() - (count - 1) * DAY)), dayKey(now));
}

/** The period asked for in the query string, kept within a year and never in the future. */
export function periodFromQuery(params: URLSearchParams, now = new Date()): Period {
  const today = dayKey(now);
  let from = params.get("from") ?? "";
  let to = params.get("to") ?? "";
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to)) return lastDays(DEFAULT_PERIOD_DAYS, now);
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today;
  if (from > to) from = to;
  // At most a year, ending on the day asked for.
  const earliest = new Date(noon(to).getTime() - (MAX_PERIOD_DAYS - 1) * DAY).toISOString().slice(0, 10);
  if (from < earliest) from = earliest;
  return makePeriod(from, to);
}

/** Whether a moment falls on one of the period's days. */
export function inPeriod(period: Period, moment: Date): boolean {
  const day = dayKey(moment);
  return day >= period.from && day <= period.to;
}
