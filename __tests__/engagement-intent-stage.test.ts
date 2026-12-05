import { describe, expect, it } from "vitest";
import { classifyStage, engagementScore, type ContactActivity } from "@/lib/engagement/stage";
import { parseShareEvents } from "@/lib/meta/webhook";

const now = new Date("2026-12-05T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
function activity(over: Partial<ContactActivity> = {}): ContactActivity {
  return {
    comments: 0, messages: 0, requests: 0, dmsReceived: 0, clicks: 0,
    firstSeenAt: daysAgo(20), lastSeenAt: daysAgo(1), lastClickAt: null, qualified: false, ...over,
  };
}

describe("stage by what the conversation is about", () => {
  it("someone who only sends reels is casual, not engaged", () => {
    expect(classifyStage(activity({ messages: 30, writtenMessages: 0 }), now)).toBe("casual");
    expect(classifyStage(activity({ messages: 30, intent: "content" }), now)).toBe("casual");
  });
  it("one product question makes them interested", () => {
    expect(classifyStage(activity({ messages: 1, intent: "question" }), now)).toBe("interested");
    expect(classifyStage(activity({ messages: 1, intent: "buying" }), now)).toBe("interested");
  });
  it("a long personal chat is casual", () => {
    expect(classifyStage(activity({ messages: 40, writtenMessages: 40, intent: "casual" }), now)).toBe("casual");
  });
  it("a buyer outranks a friend who sends many reels", () => {
    const reels = engagementScore(activity({ messages: 30, writtenMessages: 2, intent: "content" }), now);
    const buyer = engagementScore(activity({ messages: 2, writtenMessages: 2, intent: "buying" }), now);
    expect(buyer).toBeGreaterThan(reels);
  });
});

describe("parseShareEvents", () => {
  it("keeps text-less messages with what they carried", () => {
    const events = parseShareEvents({
      object: "instagram",
      entry: [{
        id: "acct",
        messaging: [
          { sender: { id: "u1" }, recipient: { id: "acct" }, message: { mid: "m1", attachments: [{ type: "ig_reel" }] } },
          { sender: { id: "u2" }, recipient: { id: "acct" }, message: { mid: "m2", text: "quanto custa?" } },
          { sender: { id: "acct" }, recipient: { id: "u1" }, message: { mid: "m3", is_echo: true, attachments: [{ type: "image" }] } },
        ],
      }],
    } as Parameters<typeof parseShareEvents>[0]);
    expect(events).toEqual([{ instagramAccountId: "acct", messageId: "m1", senderId: "u1", attachment: "reel" }]);
  });
});
