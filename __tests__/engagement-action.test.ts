import { describe, expect, it } from "vitest";
import { contactWindow, nextAction, type Window } from "@/lib/engagement/action";

const now = new Date("2026-12-03T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
const none = { lastMessageAt: null, lastCommentAt: null, lastReplyAt: null };

describe("contactWindow", () => {
  it("is open for 24 hours after a direct message", () => {
    const window = contactWindow({ ...none, lastMessageAt: hoursAgo(20) }, now);
    expect(window).toEqual({ kind: "dm", closesAt: hoursAgo(-4) });
  });
  it("closes once 24 hours have passed", () => {
    expect(contactWindow({ ...none, lastMessageAt: hoursAgo(25) }, now)).toEqual({ kind: "closed" });
  });
  it("leaves one private reply for 7 days after a comment", () => {
    const window = contactWindow({ ...none, lastCommentAt: hoursAgo(48) }, now);
    expect(window).toEqual({ kind: "comment", closesAt: hoursAgo(48 - 168) });
  });
  it("has no private reply left once a campaign answered the comment", () => {
    expect(contactWindow({ ...none, lastCommentAt: hoursAgo(48), lastReplyAt: hoursAgo(47.9) }, now)).toEqual({ kind: "closed" });
  });
  it("opens again for a comment made after the last reply", () => {
    expect(contactWindow({ ...none, lastCommentAt: hoursAgo(2), lastReplyAt: hoursAgo(48) }, now).kind).toBe("comment");
  });
  it("prefers the direct-message window when both are open", () => {
    expect(contactWindow({ ...none, lastMessageAt: hoursAgo(1), lastCommentAt: hoursAgo(1) }, now).kind).toBe("dm");
  });
});

describe("nextAction", () => {
  const dm: Window = { kind: "dm", closesAt: hoursAgo(-5) };
  const comment: Window = { kind: "comment", closesAt: hoursAgo(-50) };
  const closed: Window = { kind: "closed" };
  const base = { stage: "interested" as const, sdrStatus: null, requests: 0, clicks: 0 };

  it("sends a seller to a ready lead who can be reached", () => {
    expect(nextAction({ ...base, stage: "ready", window: dm })).toBe("call_now");
    expect(nextAction({ ...base, sdrStatus: "NEEDS_HUMAN", window: dm })).toBe("call_now");
  });
  it("leaves the SDR to it while it is talking", () => {
    expect(nextAction({ ...base, sdrStatus: "ACTIVE", window: dm })).toBe("with_sdr");
  });
  it("resends the offer to someone who asked and never clicked", () => {
    expect(nextAction({ ...base, requests: 1, window: dm })).toBe("resend");
  });
  it("starts the SDR on a reachable lead nobody is on", () => {
    expect(nextAction({ ...base, stage: "engaged", window: dm })).toBe("start_sdr");
    expect(nextAction({ ...base, sdrStatus: "WAITING", window: dm })).toBe("start_sdr");
  });
  it("uses the private reply of a recent comment", () => {
    expect(nextAction({ ...base, stage: "new", window: comment })).toBe("private_reply");
  });
  it("waits when nobody can be reached, even a ready lead", () => {
    expect(nextAction({ ...base, stage: "ready", window: closed })).toBe("wait");
  });
  it("leaves alone whoever the workspace set apart from the AI", () => {
    expect(nextAction({ ...base, stage: "ready", window: dm, blocked: true })).toBe("leave");
  });
  it("leaves alone whoever said no or went quiet", () => {
    expect(nextAction({ ...base, sdrStatus: "NOT_INTERESTED", window: dm })).toBe("leave");
    expect(nextAction({ ...base, stage: "cooling", window: closed })).toBe("leave");
  });
});
