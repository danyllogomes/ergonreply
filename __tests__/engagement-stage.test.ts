import { describe, expect, it } from "vitest";
import { classifyStage, engagementScore, type ContactActivity } from "@/lib/engagement/stage";

const now = new Date("2026-12-03T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

function activity(over: Partial<ContactActivity> = {}): ContactActivity {
  return {
    comments: 1,
    messages: 0,
    requests: 0,
    dmsReceived: 0,
    clicks: 0,
    firstSeenAt: daysAgo(2),
    lastSeenAt: daysAgo(1),
    lastClickAt: null,
    qualified: false,
    ...over,
  };
}

describe("classifyStage", () => {
  it("calls a first-week contact new", () => {
    expect(classifyStage(activity(), now)).toBe("new");
  });
  it("calls repeated interaction without a request engaged", () => {
    expect(classifyStage(activity({ comments: 4, firstSeenAt: daysAgo(20) }), now)).toBe("engaged");
  });
  it("calls someone who asked for the offer interested", () => {
    expect(classifyStage(activity({ requests: 1 }), now)).toBe("interested");
  });
  it("calls a recent click ready", () => {
    expect(classifyStage(activity({ requests: 1, clicks: 1, lastClickAt: daysAgo(3) }), now)).toBe("ready");
  });
  it("lets an old click fall back to interested", () => {
    expect(classifyStage(activity({ clicks: 1, lastClickAt: daysAgo(20) }), now)).toBe("interested");
  });
  it("calls an SDR-qualified lead ready", () => {
    expect(classifyStage(activity({ qualified: true }), now)).toBe("ready");
  });
  it("calls a month of silence cooling, whatever came before", () => {
    expect(
      classifyStage(
        activity({ requests: 3, clicks: 2, lastSeenAt: daysAgo(45), lastClickAt: daysAgo(44), qualified: true }),
        now,
      ),
    ).toBe("cooling");
  });
});

describe("engagementScore", () => {
  it("stays between 0 and 100", () => {
    expect(engagementScore(activity({ comments: 500, clicks: 90 }), now)).toBe(100);
    expect(engagementScore(activity({ comments: 0 }), now)).toBe(0);
  });
  it("fades with silence", () => {
    const fresh = engagementScore(activity({ comments: 5, lastSeenAt: daysAgo(0) }), now);
    const stale = engagementScore(activity({ comments: 5, lastSeenAt: daysAgo(30) }), now);
    expect(stale).toBeLessThan(fresh);
  });
});
