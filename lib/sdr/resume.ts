/**
 * What the SDR does when a lead it already knows writes again.
 *
 * Instagram lets a business answer for 24 hours after a person's last
 * message. A message that arrives after that much silence starts a new
 * visit: whatever the earlier one ended in, the SDR picks the conversation
 * up again, with a fresh allowance of replies.
 */

export const WINDOW_HOURS = 24;

export type ResumeDecision =
  /** Not the SDR's conversation right now: stay out. */
  | { reply: false }
  /** Answer. `fresh` means a new visit, so the reply allowance starts over. */
  | { reply: true; fresh: boolean };

export function decideResume(status: string, hoursSinceLastMessage: number): ResumeDecision {
  const fresh = hoursSinceLastMessage >= WINDOW_HOURS;
  switch (status) {
    case "ACTIVE":
      return { reply: true, fresh };
    // The SDR closed these itself, so a lead who writes again is its to answer.
    case "QUALIFIED":
    case "NOT_INTERESTED":
      return { reply: true, fresh };
    // A person is handling these. Once the window has closed, that exchange
    // is over and the SDR takes the returning lead.
    case "NEEDS_HUMAN":
    case "PAUSED":
      return fresh ? { reply: true, fresh } : { reply: false };
    // WAITING: nobody started the SDR on this lead yet.
    default:
      return { reply: false };
  }
}
