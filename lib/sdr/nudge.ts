/**
 * When the SDR may write to a lead who went quiet.
 *
 * Instagram lets a business write for 24 hours after a person's last direct
 * message. The SDR follows up once, late in that window, and never at night:
 * when the window closes outside business hours, the follow-up goes out
 * before the evening ends instead.
 */

const HOUR = 60 * 60 * 1000;
const TIME_ZONE = "America/Sao_Paulo";

export const WINDOW_HOURS = 24;
/** Business hours, in the account's local time. */
export const OPENS_AT = 8;
export const CLOSES_AT = 21;
/** The follow-up goes out in the last hours it can. */
export const NUDGE_WITHIN_HOURS = 4;
/** Never follow up on someone who wrote a moment ago. */
export const MIN_SILENCE_HOURS = 3;
/** Too close to the end to be sure the message still gets through. */
const SAFETY_MS = 10 * 60 * 1000;

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The local time of day as a number of hours: 17.5 is half past five. */
export function localHour(date: Date): number {
  const parts = clock.formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") + value("minute") / 60;
}

export function inBusinessHours(date: Date): boolean {
  const hour = localHour(date);
  return hour >= OPENS_AT && hour < CLOSES_AT;
}

/** The last moment inside business hours before the window closes. */
export function lastChance(closesAt: Date): Date {
  const hour = localHour(closesAt);
  if (hour >= OPENS_AT && hour <= CLOSES_AT) return closesAt;
  // After closing time: back to this evening. Before opening: to last night.
  const back = hour > CLOSES_AT ? hour - CLOSES_AT : hour + (24 - CLOSES_AT);
  return new Date(closesAt.getTime() - back * HOUR);
}

/** When the window opened by the lead's last direct message closes. */
export function windowClosesAt(lastLeadMessageAt: Date): Date {
  return new Date(lastLeadMessageAt.getTime() + WINDOW_HOURS * HOUR);
}

/** Whether now is the time to follow up on a lead silent since that message. */
export function nudgeDue(lastLeadMessageAt: Date, now: Date): boolean {
  const closesAt = windowClosesAt(lastLeadMessageAt);
  if (now.getTime() >= closesAt.getTime() - SAFETY_MS) return false;
  if (now.getTime() - lastLeadMessageAt.getTime() < MIN_SILENCE_HOURS * HOUR) return false;
  if (!inBusinessHours(now)) return false;
  return now.getTime() >= lastChance(closesAt).getTime() - NUDGE_WITHIN_HOURS * HOUR;
}

/** Midnight of today in the account's local time, for per-day ceilings. */
export function startOfLocalDay(now: Date): Date {
  return new Date(now.getTime() - localHour(now) * HOUR - (now.getSeconds() * 1000 + now.getMilliseconds()));
}
