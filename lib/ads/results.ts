import { prisma } from "@/lib/db/client";

/** What one lead counts as, from their stage. */
export function leadCounts(contact: { stage: string; crmSentAt: Date | null }) {
  const qualified =
    ["QUALIFIED", "IN_CRM", "NEGOTIATING", "WON"].includes(contact.stage) || (contact.stage === "LOST" && Boolean(contact.crmSentAt));
  const inCrm = Boolean(contact.crmSentAt) || ["IN_CRM", "NEGOTIATING", "WON"].includes(contact.stage);
  return { qualified, inCrm, won: contact.stage === "WON" };
}

export interface Metrics {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  linkClicks: number;
  /** Conversations Meta counted. */
  conversations: number;
  /** People who wrote or commented because of the ad, as Tessera saw them. */
  people: number;
  qualified: number;
  inCrm: number;
  won: number;
  revenue: number;
}

export interface Costs {
  ctr: number | null;
  frequency: number | null;
  costPerConversation: number | null;
  costPerQualified: number | null;
  costPerClient: number | null;
  roas: number | null;
}

export interface AdRow extends Metrics, Costs {
  id: string;
  name: string;
  campaignId: string | null;
  campaignName: string | null;
  adsetId: string | null;
  status: string | null;
  thumbnailUrl: string | null;
  linkId: string | null;
}

export interface CampaignRow extends Metrics, Costs {
  id: string;
  name: string;
  status: string | null;
}

export interface Targets {
  currency: string;
  /** What one client can cost in ads and still pay off. */
  breakEvenPerClient: number | null;
  /** Share of qualified leads that become clients, over the last 90 days. */
  closeRate: number | null;
  /** What a qualified lead can cost, from the two above. */
  targetPerQualified: number | null;
  ticket: number | null;
  marginPct: number | null;
}

export interface AdsResults {
  days: number;
  currency: string;
  hasSpend: boolean;
  totals: Metrics & Costs;
  ads: AdRow[];
  campaigns: CampaignRow[];
  targets: Targets;
  /** People by where they came from, for the comparison with organic leads. */
  sources: Array<{ source: "ad" | "campaign" | "organic"; people: number; qualified: number; won: number; revenue: number }>;
}

function empty(): Metrics {
  return { spend: 0, impressions: 0, reach: 0, clicks: 0, linkClicks: 0, conversations: 0, people: 0, qualified: 0, inCrm: 0, won: 0, revenue: 0 };
}

function add(into: Metrics, from: Partial<Metrics>) {
  for (const key of Object.keys(into) as Array<keyof Metrics>) into[key] += from[key] ?? 0;
}

const per = (spend: number, count: number) => (spend > 0 && count > 0 ? spend / count : null);

export function costsOf(metrics: Metrics): Costs {
  const conversations = Math.max(metrics.conversations, metrics.people);
  return {
    ctr: metrics.impressions > 0 ? metrics.clicks / metrics.impressions : null,
    frequency: metrics.reach > 0 ? metrics.impressions / metrics.reach : null,
    costPerConversation: per(metrics.spend, conversations),
    costPerQualified: per(metrics.spend, metrics.qualified),
    costPerClient: per(metrics.spend, metrics.won),
    roas: metrics.spend > 0 && metrics.revenue > 0 ? metrics.revenue / metrics.spend : null,
  };
}

/** YYYY-MM-DD, `days` days ago, in São Paulo time. */
export function dayString(daysAgo: number): string {
  const date = new Date(Date.now() - daysAgo * 86_400_000);
  return date.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** The targets of one Instagram account, from its numbers and its history. */
export async function targetsOf(instagramAccountIds: string[], currency = "BRL"): Promise<Targets> {
  const numbers =
    instagramAccountIds.length === 1
      ? await prisma.businessNumbers.findUnique({ where: { instagramAccountId: instagramAccountIds[0] } })
      : null;
  const ticket = numbers?.averageTicket ?? null;
  const marginPct = numbers?.marginPct ?? null;
  const breakEvenPerClient = numbers?.maxCostPerClient ?? (ticket && marginPct ? (ticket * marginPct) / 100 : null);
  const history = await prisma.contact.findMany({
    where: {
      instagramAccountId: { in: instagramAccountIds },
      stage: { not: "NEW" },
      stageAt: { gte: new Date(Date.now() - 90 * 86_400_000) },
    },
    select: { stage: true, crmSentAt: true },
  });
  const counts = history.map(leadCounts);
  const qualified = counts.filter((count) => count.qualified).length;
  const won = counts.filter((count) => count.won).length;
  const closeRate = qualified >= 10 ? won / qualified : null;
  return {
    currency: numbers?.currency ?? currency,
    breakEvenPerClient,
    closeRate,
    targetPerQualified: breakEvenPerClient && closeRate ? breakEvenPerClient * closeRate : null,
    ticket,
    marginPct,
  };
}

/**
 * Results per ad and per campaign over the last `days` days: what Meta
 * counted (spend, reach, conversations) next to what Tessera saw happen to
 * the people each ad brought (qualified, sent to the CRM, clients, revenue).
 */
export async function adsResults({
  workspaceId,
  instagramAccountId,
  days,
}: {
  workspaceId: string;
  instagramAccountId?: string | null;
  days: number;
}): Promise<AdsResults> {
  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId, ...(instagramAccountId ? { id: instagramAccountId } : {}) },
    select: { id: true },
  });
  const accountIds = accounts.map((account) => account.id);
  const links = await prisma.adAccountLink.findMany({
    where: { workspaceId, ...(instagramAccountId ? { instagramAccountId } : {}) },
    select: { id: true, currency: true },
  });
  const linkIds = links.map((link) => link.id);
  const since = new Date(Date.now() - days * 86_400_000);
  const sinceDay = dayString(days);

  const [objects, insights, contacts, campaignPeople] = await Promise.all([
    prisma.adObject.findMany({ where: { linkId: { in: linkIds } } }),
    prisma.adInsightDay.findMany({ where: { linkId: { in: linkIds }, date: { gte: sinceDay } } }),
    prisma.contact.findMany({
      // The same people as the Leads page: wrote in Direct, came from an ad, or moved on.
      where: {
        instagramAccountId: { in: accountIds },
        firstSeenAt: { gte: since },
        OR: [{ messages: { gt: 0 } }, { adId: { not: null } }, { stage: { not: "NEW" } }],
      },
      select: { id: true, igUserId: true, instagramAccountId: true, adId: true, adTitle: true, stage: true, crmSentAt: true, dealValue: true },
    }),
    prisma.dmLog.findMany({
      where: { instagramAccountId: { in: accountIds }, status: "SENT", createdAt: { gte: since } },
      select: { commenterId: true, instagramAccountId: true },
      distinct: ["instagramAccountId", "commenterId"],
    }),
  ]);
  const byId = new Map(objects.map((object) => [object.id, object]));
  const rows = new Map<string, AdRow>();
  const rowOf = (adId: string, title?: string | null): AdRow => {
    let row = rows.get(adId);
    if (!row) {
      const object = byId.get(adId);
      const campaign = object?.campaignId ? byId.get(object.campaignId) : undefined;
      row = {
        ...empty(),
        ...costsOf(empty()),
        id: adId,
        name: object?.name ?? title ?? adId,
        campaignId: object?.campaignId ?? null,
        campaignName: campaign?.name ?? null,
        adsetId: object?.adsetId ?? null,
        status: object?.effectiveStatus ?? object?.status ?? null,
        thumbnailUrl: object?.thumbnailUrl ?? null,
        linkId: object?.linkId ?? null,
      };
      rows.set(adId, row);
    }
    return row;
  };

  for (const day of insights) {
    add(rowOf(day.adId), {
      spend: day.spend,
      impressions: day.impressions,
      reach: day.reach,
      clicks: day.clicks,
      linkClicks: day.linkClicks,
      conversations: day.conversations,
    });
  }

  const fromCampaign = new Set(campaignPeople.map((log) => `${log.instagramAccountId}:${log.commenterId}`));
  const sources = {
    ad: { source: "ad" as const, people: 0, qualified: 0, won: 0, revenue: 0 },
    campaign: { source: "campaign" as const, people: 0, qualified: 0, won: 0, revenue: 0 },
    organic: { source: "organic" as const, people: 0, qualified: 0, won: 0, revenue: 0 },
  };
  for (const contact of contacts) {
    const counts = leadCounts(contact);
    const revenue = counts.won ? contact.dealValue ?? 0 : 0;
    const source = contact.adId ? sources.ad : fromCampaign.has(`${contact.instagramAccountId}:${contact.igUserId}`) ? sources.campaign : sources.organic;
    source.people += 1;
    source.qualified += counts.qualified ? 1 : 0;
    source.won += counts.won ? 1 : 0;
    source.revenue += revenue;
    if (!contact.adId) continue;
    add(rowOf(contact.adId, contact.adTitle), {
      people: 1,
      qualified: counts.qualified ? 1 : 0,
      inCrm: counts.inCrm ? 1 : 0,
      won: counts.won ? 1 : 0,
      revenue,
    });
  }

  const totals = empty();
  const campaigns = new Map<string, CampaignRow>();
  const ads = [...rows.values()].map((row) => {
    Object.assign(row, costsOf(row));
    add(totals, row);
    const key = row.campaignId ?? "none";
    let campaign = campaigns.get(key);
    if (!campaign) {
      const object = row.campaignId ? byId.get(row.campaignId) : undefined;
      campaign = {
        ...empty(),
        ...costsOf(empty()),
        id: key,
        name: row.campaignName ?? "",
        status: object?.effectiveStatus ?? object?.status ?? null,
      };
      campaigns.set(key, campaign);
    }
    add(campaign, row);
    return row;
  });
  for (const campaign of campaigns.values()) Object.assign(campaign, costsOf(campaign));
  ads.sort((a, b) => b.spend - a.spend || b.people - a.people);

  const currency = links[0]?.currency ?? "BRL";
  return {
    days,
    currency,
    hasSpend: linkIds.length > 0,
    totals: { ...totals, ...costsOf(totals) },
    ads,
    campaigns: [...campaigns.values()].sort((a, b) => b.spend - a.spend || b.people - a.people),
    targets: await targetsOf(accountIds, currency),
    sources: [sources.ad, sources.campaign, sources.organic],
  };
}
