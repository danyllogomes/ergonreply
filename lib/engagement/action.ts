/**
 * What to do about a contact right now, and how long there is to do it.
 *
 * Instagram decides when a business may write to someone:
 *  - for 24 hours after the person's last direct message, freely;
 *  - for 7 days after a comment, with one private reply.
 * Outside both, nobody can be reached by DM, so the only move is to wait for
 * a new sign from them.
 */

import type { Stage } from "./stage";

const HOUR = 60 * 60 * 1000;
export const DM_WINDOW_HOURS = 24;
export const COMMENT_WINDOW_DAYS = 7;

export type Window =
  | { kind: "dm"; closesAt: Date }
  | { kind: "comment"; closesAt: Date }
  | { kind: "closed" };

export function contactWindow(
  signals: {
    lastMessageAt: Date | null;
    lastCommentAt: Date | null;
    /** The last private reply a campaign delivered to this person. */
    lastReplyAt: Date | null;
  },
  now: Date,
): Window {
  if (signals.lastMessageAt) {
    const closesAt = new Date(signals.lastMessageAt.getTime() + DM_WINDOW_HOURS * HOUR);
    if (closesAt > now) return { kind: "dm", closesAt };
  }
  if (signals.lastCommentAt) {
    const closesAt = new Date(signals.lastCommentAt.getTime() + COMMENT_WINDOW_DAYS * 24 * HOUR);
    // The one private reply a comment allows is gone once a campaign used it.
    const used = signals.lastReplyAt !== null && signals.lastReplyAt >= signals.lastCommentAt;
    if (closesAt > now && !used) return { kind: "comment", closesAt };
  }
  return { kind: "closed" };
}

export type NextAction =
  /** Ready and reachable: a seller should talk to them now. */
  | "call_now"
  /** Got the offer, did not click, still reachable: send it again with a reason. */
  | "resend"
  /** Reachable and nobody is on it: start the SDR. */
  | "start_sdr"
  /** The SDR is talking to them. */
  | "with_sdr"
  /** Commented in the last 7 days and got no DM: one private reply is left. */
  | "private_reply"
  /** Cannot be reached: wait for them to comment or write again. */
  | "wait"
  /** Said no, or gone quiet for a month: leave them be. */
  | "leave";

/** Most urgent first. */
export const ACTIONS: NextAction[] = ["call_now", "resend", "start_sdr", "with_sdr", "private_reply", "wait", "leave"];

export function nextAction({
  stage,
  window,
  sdrStatus,
  requests,
  clicks,
  blocked = false,
}: {
  stage: Stage;
  window: Window;
  /** The SDR conversation's status with this person, when there is one. */
  sdrStatus: string | null;
  requests: number;
  clicks: number;
  /** Set apart by the workspace: family, friends, staff. */
  blocked?: boolean;
}): NextAction {
  if (blocked || sdrStatus === "NOT_INTERESTED") return "leave";
  // Chats about other things or only shares content: nothing to sell, unless
  // the SDR is already in the conversation.
  if (stage === "casual" && (!sdrStatus || sdrStatus === "WAITING")) return "leave";

  if (window.kind === "dm") {
    if (sdrStatus === "QUALIFIED" || sdrStatus === "NEEDS_HUMAN" || stage === "ready") return "call_now";
    if (sdrStatus === "ACTIVE") return "with_sdr";
    // A person took the conversation over: it is theirs to continue.
    if (sdrStatus === "PAUSED") return "call_now";
    if (requests > 0 && clicks === 0) return "resend";
    return "start_sdr";
  }
  if (window.kind === "comment") return "private_reply";
  return stage === "cooling" ? "leave" : "wait";
}
