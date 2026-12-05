/**
 * Where a contact is right now, worked out from what they did, what their
 * conversation is about, and when. Plain rules, so the reason shown to the
 * user is always the real one.
 */

import type { Intent } from "./intent-types";

export type Stage = "ready" | "interested" | "engaged" | "new" | "casual" | "cooling" | "friend";

export const STAGES: Stage[] = ["ready", "interested", "engaged", "new", "casual", "cooling", "friend"];

export interface ContactActivity {
  comments: number;
  /** Direct messages they sent, written or not. */
  messages: number;
  /**
   * Of those, the ones with text. A reel, post or sticker sent alone says
   * nothing about wanting to buy, so it does not count towards engagement.
   * Defaults to `messages` when unknown.
   */
  writtenMessages?: number;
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
  /** What their conversation is about, read by AI; null when not read yet. */
  intent?: Intent | null;
}

const DAY = 24 * 60 * 60 * 1000;
export const COOLING_AFTER_DAYS = 30;
export const READY_CLICK_DAYS = 14;
export const NEW_FOR_DAYS = 7;

const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY;
const written = (activity: ContactActivity) => activity.writtenMessages ?? activity.messages;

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
  const intent = activity.intent ?? null;
  if (activity.requests > 0 || activity.clicks > 0 || intent === "buying" || intent === "question") {
    return "interested";
  }
  // Talks a lot, but about other things, or only sends reels and posts.
  if (intent === "casual" || intent === "content") return "casual";
  if (intent === "business") return "engaged";

  // Not read yet: judge by what they wrote, never by shares.
  const said = activity.comments + written(activity);
  if (said >= 3) return "engaged";
  if (daysBetween(activity.firstSeenAt, now) <= NEW_FOR_DAYS) return "new";
  return said === 0 ? "casual" : "engaged";
}

// How much what they wrote counts, by what it was about.
const INTENT_WEIGHT: Record<Intent, number> = { buying: 1, question: 1, business: 1, casual: 0.25, content: 0.25 };
const INTENT_BONUS: Record<Intent, number> = { buying: 20, question: 12, business: 6, casual: 0, content: 0 };

/** 0 to 100. What they did, weighted by how much it says, fading with time. */
export function engagementScore(activity: ContactActivity, now: Date): number {
  const intent = activity.intent ?? null;
  const weight = intent ? INTENT_WEIGHT[intent] : 1;
  const raw =
    (activity.comments * 2 + written(activity) * 4) * weight +
    activity.requests * 6 +
    activity.clicks * 10 +
    (activity.qualified ? 25 : 0) +
    (intent ? INTENT_BONUS[intent] : 0);
  const idle = Math.max(0, daysBetween(activity.lastSeenAt, now));
  const fade = Math.pow(0.5, idle / COOLING_AFTER_DAYS);
  // 40 raw points, about four clicks, already reads as a full bar.
  return Math.round(Math.min(1, (raw * fade) / 40) * 100);
}
