import { describe, expect, it } from "vitest";
import { adRules, budgetRules, type AdStats, type BudgetStats, type RuleContext } from "@/lib/ads/rules";
import { fromMinor, toMinor } from "@/lib/ads/money";
import { parseMoney, signCrmBody } from "@/lib/crm/config";
import { movesForward } from "@/lib/leads/stage";
import { compareGroup } from "@/lib/leads/learnings";
import { parseAdReferrals, parseCommentEvents } from "@/lib/meta/webhook";
import { costsOf } from "@/lib/ads/results";

const context: RuleContext = { benchmark: 50, resultLabel: "qualified", maxIncreasePct: 20, days: 7 };

function ad(overrides: Partial<AdStats>): AdStats {
  return { id: "1", name: "Ad", status: "ACTIVE", spend: 0, results: 0, frequency: 1.2, ctrEarly: 0.02, ctrLate: 0.02, impressions: 5000, ...overrides };
}

function budget(overrides: Partial<BudgetStats>): BudgetStats {
  return { id: "9", level: "adset", name: "Set", status: "ACTIVE", dailyBudget: 100, spend: 0, results: 0, frequency: 1.5, raisedRecently: false, adsetId: "9", ...overrides };
}

describe("ad rules", () => {
  it("pauses an ad that spent what two results cost and brought none", () => {
    const [found] = adRules([ad({ spend: 120, results: 0 })], context);
    expect(found).toMatchObject({ kind: "NO_RESULTS", action: "PAUSE", objectId: "1" });
    expect(adRules([ad({ spend: 80, results: 0 })], context)).toEqual([]);
  });

  it("pauses an ad whose result costs twice the reference", () => {
    expect(adRules([ad({ spend: 300, results: 3 })], context)[0]).toMatchObject({ kind: "PAUSE" });
    expect(adRules([ad({ spend: 270, results: 3 })], context)).toEqual([]);
  });

  it("never judges a paused ad", () => {
    expect(adRules([ad({ status: "PAUSED", spend: 500, results: 0 })], context)).toEqual([]);
  });

  it("warns of a tired creative without acting", () => {
    const [found] = adRules([ad({ spend: 100, results: 4, frequency: 3.4, ctrEarly: 0.02, ctrLate: 0.012 })], context);
    expect(found).toMatchObject({ kind: "FATIGUE", action: null });
  });
});

describe("budget rules", () => {
  it("raises the budget of an ad set with cheap results, within the step", () => {
    const [found] = budgetRules([budget({ spend: 150, results: 6 })], context);
    expect(found).toMatchObject({ kind: "SCALE", action: "BUDGET_UP", params: { budget: 100, newBudget: 120, pct: 20 } });
  });

  it("suggests a copy instead when the budget was raised lately", () => {
    expect(budgetRules([budget({ spend: 150, results: 6, raisedRecently: true })], context)[0]).toMatchObject({ kind: "DUPLICATE", action: "DUPLICATE" });
  });

  it("lowers the budget when results cost 1.5 to 2 times the reference", () => {
    expect(budgetRules([budget({ spend: 160, results: 2 })], context)[0]).toMatchObject({ kind: "REDUCE", params: { newBudget: 80 } });
  });

  it("does nothing without a reference", () => {
    expect(budgetRules([budget({ spend: 150, results: 6 })], { ...context, benchmark: null })).toEqual([]);
  });
});

describe("money", () => {
  it("reads budgets in cents and writes them back", () => {
    expect(fromMinor("15050", "BRL")).toBe(150.5);
    expect(toMinor(150.5, "BRL")).toBe("15050");
    expect(fromMinor("5000", "JPY")).toBe(5000);
    expect(fromMinor("0", "BRL")).toBeNull();
  });

  it("reads the value the CRM sends in any common format", () => {
    expect(parseMoney("R$ 189.000,50")).toBe(189000.5);
    expect(parseMoney("189000.5")).toBe(189000.5);
    expect(parseMoney("1.500")).toBe(1500);
    expect(parseMoney("1,234.56")).toBe(1234.56);
    expect(parseMoney(42)).toBe(42);
    expect(parseMoney("abc")).toBeNull();
  });

  it("signs the body with the key", () => {
    expect(signCrmBody("key", "{}")).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(signCrmBody("key", "{}")).not.toBe(signCrmBody("other", "{}"));
  });

  it("costs leave out what has no base", () => {
    const costs = costsOf({ spend: 100, impressions: 1000, reach: 500, clicks: 20, linkClicks: 10, conversations: 4, people: 5, qualified: 2, inCrm: 1, won: 0, revenue: 0 });
    expect(costs.costPerConversation).toBe(20);
    expect(costs.costPerQualified).toBe(50);
    expect(costs.costPerClient).toBeNull();
    expect(costs.frequency).toBe(2);
  });
});

describe("lead stages", () => {
  it("moves automatically only forward, and never out of a closed lead", () => {
    expect(movesForward("NEW", "QUALIFIED")).toBe(true);
    expect(movesForward("IN_CRM", "QUALIFIED")).toBe(false);
    expect(movesForward("WON", "IN_CRM")).toBe(false);
    expect(movesForward("LOST", "QUALIFIED")).toBe(false);
  });
});

describe("what works", () => {
  const lead = (qualified: boolean, daysAgo: number) => ({ qualified, won: false, firstSeenAt: new Date(Date.now() - daysAgo * 86_400_000) });
  const split = new Date(Date.now() - 45 * 86_400_000);

  it("calls a difference proven only with enough people, holding in both halves", () => {
    const group = [...Array.from({ length: 20 }, (_, i) => lead(i < 12, 60)), ...Array.from({ length: 20 }, (_, i) => lead(i < 12, 10))];
    const rest = [...Array.from({ length: 20 }, (_, i) => lead(i < 4, 60)), ...Array.from({ length: 20 }, (_, i) => lead(i < 4, 10))];
    const result = compareGroup(group, rest, "qualified", split)!;
    expect(result.rate).toBeCloseTo(0.6);
    expect(result.baseline).toBeCloseTo(0.2);
    expect(result.confidence).toBe("proven");
  });

  it("is only a signal with fewer people", () => {
    const group = Array.from({ length: 12 }, (_, i) => lead(i < 8, 10));
    const rest = Array.from({ length: 40 }, (_, i) => lead(i < 8, 10));
    expect(compareGroup(group, rest, "qualified", split)!.confidence).toBe("signal");
  });

  it("is too little data below ten people", () => {
    const group = Array.from({ length: 5 }, () => lead(true, 10));
    const rest = Array.from({ length: 40 }, (_, i) => lead(i < 8, 10));
    expect(compareGroup(group, rest, "qualified", split)!.confidence).toBe("weak");
  });
});

describe("ad origin in webhooks", () => {
  it("reads the ad of a conversation opened from an ad", () => {
    const payload = {
      object: "instagram",
      entry: [
        {
          id: "100",
          time: 0,
          messaging: [
            {
              sender: { id: "200" },
              recipient: { id: "100" },
              message: {
                mid: "m1",
                text: "Tenho interesse",
                referral: { ad_id: "555", source: "ADS", type: "OPEN_THREAD", ads_context_data: { ad_title: "SUV", photo_url: "https://x/p.jpg" } },
              },
            },
            { sender: { id: "201" }, recipient: { id: "100" }, referral: { ref: "promo", source: "IGME", type: "OPEN_THREAD" } },
            { sender: { id: "100" }, recipient: { id: "200" }, message: { mid: "m2", is_echo: true, referral: { ad_id: "555" } } },
          ],
        },
      ],
    };
    expect(parseAdReferrals(payload)).toEqual([
      { instagramAccountId: "100", senderId: "200", adId: "555", ref: undefined, title: "SUV", mediaUrl: "https://x/p.jpg" },
      { instagramAccountId: "100", senderId: "201", adId: undefined, ref: "promo", title: undefined, mediaUrl: undefined },
    ]);
  });

  it("keeps the ad of a comment left on an ad", () => {
    const [event] = parseCommentEvents({
      object: "instagram",
      entry: [
        {
          id: "100",
          time: 0,
          changes: [
            {
              field: "comments",
              value: { id: "c1", text: "quanto?", from: { id: "300", username: "lead" }, media: { id: "ad-media", original_media_id: "post", ad_id: "777", ad_title: "Oferta" } },
            },
          ],
        },
      ],
    });
    expect(event).toMatchObject({ adId: "777", adTitle: "Oferta", originalMediaId: "post" });
  });
});
