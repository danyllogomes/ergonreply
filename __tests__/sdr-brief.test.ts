import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: {} }));

import { formatBrief, type LeadFacts } from "@/lib/sdr/brief";

const now = new Date("2026-12-03T15:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
const nothing: LeadFacts = {
  name: null,
  username: null,
  followers: null,
  follows: null,
  verified: null,
  firstSeenAt: null,
  comments: 0,
  messages: 0,
  recentComments: [],
  offers: [],
  clicks: [],
};

describe("formatBrief", () => {
  it("is empty for a stranger", () => {
    expect(formatBrief(nothing, now)).toBe("");
  });
  it("says who the person is", () => {
    const brief = formatBrief({ ...nothing, name: "Marina", username: "marina.s", followers: 1200, follows: true }, now);
    expect(brief).toBe("Profile: name Marina, @marina.s, 1200 followers, follows the business.");
  });
  it("tells an opened offer from one left unopened", () => {
    const offer = { campaign: "SUV 2026", goal: null, said: "quero", at: daysAgo(1), opened: false };
    expect(formatBrief({ ...nothing, offers: [offer] }, now)).toContain("has not opened the link");
    expect(formatBrief({ ...nothing, offers: [{ ...offer, opened: true }] }, now)).toContain("Opened its link.");
  });
  it("lists what they commented, newest first, cut short", () => {
    const brief = formatBrief(
      { ...nothing, recentComments: [{ text: "qual o valor\n da parcela?", at: now }, { text: "x".repeat(400), at: daysAgo(3) }] },
      now,
    );
    expect(brief).toContain('- today: "qual o valor da parcela?"');
    expect(brief).toContain("- 3 days ago:");
    expect(brief.length).toBeLessThan(400);
  });
});
