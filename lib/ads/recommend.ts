import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/app/generated/prisma/client";
import { dayString, leadCounts, targetsOf } from "./results";
import { adRules, budgetRules, type AdStats, type BudgetStats, type Recommendation } from "./rules";

/** The window recommendations look at. */
export const WINDOW_DAYS = 7;

const keyOf = (linkId: string, objectId: string, kind: string) => `${linkId}:${objectId}:${kind}`;

/** The recommendations for one ad account, worked out from the last seven days. */
export async function computeRecommendations(linkId: string): Promise<Recommendation[]> {
  const link = await prisma.adAccountLink.findUnique({ where: { id: linkId } });
  if (!link) return [];
  const sinceDay = dayString(WINDOW_DAYS);
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
  const [objects, insights, contacts, raised] = await Promise.all([
    prisma.adObject.findMany({ where: { linkId } }),
    prisma.adInsightDay.findMany({ where: { linkId, date: { gte: sinceDay } }, orderBy: { date: "asc" } }),
    link.instagramAccountId
      ? prisma.contact.findMany({
          where: { instagramAccountId: link.instagramAccountId, adId: { not: null }, firstSeenAt: { gte: since } },
          select: { adId: true, stage: true, crmSentAt: true },
        })
      : Promise.resolve([]),
    prisma.adAction.findMany({
      where: { linkId, action: "BUDGET_UP", status: "DONE", createdAt: { gte: new Date(Date.now() - 3 * 86_400_000) } },
      select: { objectId: true },
    }),
  ]);
  const byId = new Map(objects.map((object) => [object.id, object]));

  // Qualified leads per ad, as Tessera saw them.
  const qualifiedByAd = new Map<string, number>();
  for (const contact of contacts) {
    if (contact.adId && leadCounts(contact).qualified) qualifiedByAd.set(contact.adId, (qualifiedByAd.get(contact.adId) ?? 0) + 1);
  }
  const totalQualified = [...qualifiedByAd.values()].reduce((sum, count) => sum + count, 0);
  const useQualified = totalQualified >= 3;

  type Sum = { spend: number; conversations: number; impressions: number; reach: number; days: typeof insights };
  const perAd = new Map<string, Sum>();
  for (const day of insights) {
    const sum = perAd.get(day.adId) ?? { spend: 0, conversations: 0, impressions: 0, reach: 0, days: [] };
    sum.spend += day.spend;
    sum.conversations += day.conversations;
    sum.impressions += day.impressions;
    sum.reach += day.reach;
    sum.days.push(day);
    perAd.set(day.adId, sum);
  }
  const resultsOf = (adId: string, sum: Sum) => (useQualified ? qualifiedByAd.get(adId) ?? 0 : sum.conversations);
  const ctr = (days: typeof insights) => {
    const impressions = days.reduce((total, day) => total + day.impressions, 0);
    return impressions > 0 ? days.reduce((total, day) => total + day.clicks, 0) / impressions : null;
  };

  let spend = 0;
  let results = 0;
  const ads: AdStats[] = [];
  for (const [adId, sum] of perAd) {
    const object = byId.get(adId);
    const count = resultsOf(adId, sum);
    spend += sum.spend;
    results += count;
    ads.push({
      id: adId,
      name: object?.name ?? adId,
      status: object?.effectiveStatus ?? object?.status ?? "UNKNOWN",
      spend: sum.spend,
      results: count,
      frequency: sum.reach > 0 ? sum.impressions / sum.reach : null,
      ctrEarly: ctr(sum.days.slice(0, Math.ceil(sum.days.length / 2))),
      ctrLate: ctr(sum.days.slice(-3)),
      impressions: sum.impressions,
    });
  }

  const targets = link.instagramAccountId ? await targetsOf([link.instagramAccountId], link.currency) : null;
  const target = useQualified ? targets?.targetPerQualified ?? null : null;
  const benchmark = target ?? (results > 0 ? spend / results : null);
  const context = {
    benchmark,
    resultLabel: useQualified ? ("qualified" as const) : ("conversations" as const),
    maxIncreasePct: link.maxIncreasePct,
    days: WINDOW_DAYS,
  };

  // Budgets: the ad set's, or the campaign's when the campaign holds it.
  const budgets = new Map<string, BudgetStats>();
  for (const ad of ads) {
    const object = byId.get(ad.id);
    const adset = object?.adsetId ? byId.get(object.adsetId) : undefined;
    const campaign = object?.campaignId ? byId.get(object.campaignId) : undefined;
    const holder = adset?.dailyBudget ? adset : campaign?.dailyBudget ? campaign : undefined;
    if (!holder?.dailyBudget) continue;
    const sum = perAd.get(ad.id)!;
    const budget = budgets.get(holder.id) ?? {
      id: holder.id,
      level: holder.level === "campaign" ? ("campaign" as const) : ("adset" as const),
      name: holder.name,
      status: holder.effectiveStatus ?? holder.status,
      dailyBudget: holder.dailyBudget,
      spend: 0,
      results: 0,
      frequency: null,
      raisedRecently: raised.some((action) => action.objectId === holder.id),
      adsetId: holder.level === "adset" ? holder.id : null,
    };
    budget.spend += sum.spend;
    budget.results += ad.results;
    budget.frequency = Math.max(budget.frequency ?? 0, ad.frequency ?? 0);
    budgets.set(holder.id, budget);
  }

  return [...adRules(ads, context), ...budgetRules([...budgets.values()], context)];
}

/**
 * Store the current recommendations: new ones open, ones that no longer hold
 * expire. One decided a few days ago (applied or dismissed) is not raised
 * again before three days.
 */
export async function refreshRecommendations(linkId: string): Promise<number> {
  const found = await computeRecommendations(linkId);
  const open = await prisma.adRecommendation.findMany({ where: { linkId, status: "OPEN" } });
  const recentlyDecided = await prisma.adRecommendation.findMany({
    where: { linkId, status: { in: ["APPLIED", "DISMISSED"] }, decidedAt: { gte: new Date(Date.now() - 3 * 86_400_000) } },
    select: { objectId: true, kind: true },
  });
  const decided = new Set(recentlyDecided.map((item) => `${item.objectId}:${item.kind}`));
  const keep = new Set<string>();
  for (const item of found) {
    if (decided.has(`${item.objectId}:${item.kind}`)) continue;
    const key = keyOf(linkId, item.objectId, item.kind);
    keep.add(key);
    const data = {
      level: item.level,
      action: item.action,
      params: (item.params ?? undefined) as Prisma.InputJsonValue | undefined,
      evidence: item.evidence as Prisma.InputJsonValue,
    };
    await prisma.adRecommendation.upsert({
      where: { key },
      create: { linkId, key, objectId: item.objectId, kind: item.kind, ...data },
      update: data,
    });
  }
  for (const item of open) {
    if (!keep.has(item.key)) await closeRecommendation(item.id, "EXPIRED");
  }
  return keep.size;
}

/** Close a recommendation, freeing its key for a new one later. */
export async function closeRecommendation(id: string, status: "APPLIED" | "DISMISSED" | "EXPIRED"): Promise<void> {
  const item = await prisma.adRecommendation.findUnique({ where: { id } });
  if (!item || item.status !== "OPEN") return;
  await prisma.adRecommendation.update({
    where: { id },
    data: { status, decidedAt: new Date(), key: `${item.key}:${id}` },
  });
}
