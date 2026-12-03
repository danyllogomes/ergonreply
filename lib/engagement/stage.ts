/**
 * Where a contact is right now, worked out from what they did and when.
 * Plain rules, so the reason shown to the user is always the real one.
 */

export type Stage = "ready" | "interested" | "engaged" | "new" | "cooling";

export const STAGES: Stage[] = ["ready", "interested", "engaged", "new", "cooling"];

export interface ContactActivity {
  comments: number;
  messages: number;
  /** Times they asked for an offer: a comment or DM that matched a campaign. */
  requests: number;
  /** DMs a campaign delivered to them. */
  dmsReceived: number;
  clicks: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  lastClickAt: Date | null;
  /** The SDR agent marked this person as qualified. */
  qualified: boolean;
}

const DAY = 24 * 60 * 60 * 1000;
export const COOLING_AFTER_DAYS = 30;
export const READY_CLICK_DAYS = 14;
export const NEW_FOR_DAYS = 7;

const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY;

export function classifyStage(activity: ContactActivity, now: Date): Stage {
  if (daysBetween(activity.lastSeenAt, now) > COOLING_AFTER_DAYS) {
    const clickedLately =
      activity.lastClickAt && daysBetween(activity.lastClickAt, now) <= COOLING_AFTER_DAYS;
    if (!clickedLately) return "cooling";
  }
  if (activity.qualified) return "ready";
  if (activity.lastClickAt && daysBetween(activity.lastClickAt, now) <= READY_CLICK_DAYS) {
    return "ready";
  }
  if (activity.requests > 0 || activity.clicks > 0) return "interested";
  if (activity.comments + activity.messages >= 3) return "engaged";
  if (daysBetween(activity.firstSeenAt, now) <= NEW_FOR_DAYS) return "new";
  return "engaged";
}

/** 0 to 100. What they did, weighted by how much it says, fading with time. */
export function engagementScore(activity: ContactActivity, now: Date): number {
  const raw =
    activity.comments * 2 +
    activity.messages * 4 +
    activity.requests * 6 +
    activity.clicks * 10 +
    (activity.qualified ? 25 : 0);
  const idle = Math.max(0, daysBetween(activity.lastSeenAt, now));
  const fade = Math.pow(0.5, idle / COOLING_AFTER_DAYS);
  // 40 raw points, about four clicks, already reads as a full bar.
  return Math.round(Math.min(1, (raw * fade) / 40) * 100);
}
