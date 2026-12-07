import { prisma } from "@/lib/db/client";
import { decryptToken } from "@/lib/meta/oauth";
import { GraphError, graphList } from "./graph";
import { fromMinor } from "./money";

type Status = { status?: string; effective_status?: string };

/** The action types Meta counts as a conversation started and as a lead. */
const CONVERSATION_ACTIONS = ["onsite_conversion.messaging_conversation_started_7d"];
const LEAD_ACTIONS = ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"];

function actionCount(actions: Array<{ action_type?: string; value?: string }> | undefined, types: string[]): number {
  let best = 0;
  for (const action of actions ?? []) {
    if (action.action_type && types.includes(action.action_type)) best = Math.max(best, Number(action.value) || 0);
  }
  return Math.round(best);
}

/** How often the accounts are read again. */
export const SYNC_EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * Read an ad account again: its campaigns, ad sets and ads, and each ad's
 * numbers per day. Then the recommendations are worked out again and, in the
 * automatic mode, applied.
 */
export async function syncAdAccount(linkId: string): Promise<{ ads: number; days: number }> {
  const link = await prisma.adAccountLink.findUnique({ where: { id: linkId } });
  if (!link) return { ads: 0, days: 0 };
  const token = decryptToken(link.accessToken);
  const account = link.adAccountId;
  const currency = link.currency;

  try {
    const [campaigns, adsets, ads] = await Promise.all([
      graphList<Status & { id: string; name?: string; objective?: string; daily_budget?: string; lifetime_budget?: string }>(
        `${account}/campaigns`,
        token,
        { fields: "id,name,status,effective_status,objective,daily_budget,lifetime_budget" },
      ),
      graphList<
        Status & { id: string; name?: string; campaign_id?: string; daily_budget?: string; lifetime_budget?: string; destination_type?: string }
      >(`${account}/adsets`, token, {
        fields: "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,destination_type",
      }),
      graphList<
        Status & {
          id: string;
          name?: string;
          adset_id?: string;
          campaign_id?: string;
          creative?: { thumbnail_url?: string; effective_instagram_media_id?: string };
        }
      >(`${account}/ads`, token, {
        fields: "id,name,adset_id,campaign_id,status,effective_status,creative{thumbnail_url,effective_instagram_media_id}",
      }),
    ]);

    const objects = [
      ...campaigns.map((item) => ({
        id: item.id,
        level: "campaign",
        name: item.name ?? item.id,
        campaignId: item.id,
        adsetId: null,
        status: item.status ?? "UNKNOWN",
        effectiveStatus: item.effective_status ?? null,
        objective: item.objective ?? null,
        destinationType: null,
        dailyBudget: fromMinor(item.daily_budget, currency),
        lifetimeBudget: fromMinor(item.lifetime_budget, currency),
        thumbnailUrl: null,
        instagramMediaId: null,
      })),
      ...adsets.map((item) => ({
        id: item.id,
        level: "adset",
        name: item.name ?? item.id,
        campaignId: item.campaign_id ?? null,
        adsetId: item.id,
        status: item.status ?? "UNKNOWN",
        effectiveStatus: item.effective_status ?? null,
        objective: null,
        destinationType: item.destination_type ?? null,
        dailyBudget: fromMinor(item.daily_budget, currency),
        lifetimeBudget: fromMinor(item.lifetime_budget, currency),
        thumbnailUrl: null,
        instagramMediaId: null,
      })),
      ...ads.map((item) => ({
        id: item.id,
        level: "ad",
        name: item.name ?? item.id,
        campaignId: item.campaign_id ?? null,
        adsetId: item.adset_id ?? null,
        status: item.status ?? "UNKNOWN",
        effectiveStatus: item.effective_status ?? null,
        objective: null,
        destinationType: null,
        dailyBudget: null,
        lifetimeBudget: null,
        thumbnailUrl: item.creative?.thumbnail_url ?? null,
        instagramMediaId: item.creative?.effective_instagram_media_id ?? null,
      })),
    ];
    for (let start = 0; start < objects.length; start += 50) {
      await prisma.$transaction(
        objects.slice(start, start + 50).map((object) =>
          prisma.adObject.upsert({
            where: { id: object.id },
            create: { ...object, linkId },
            update: { ...object, linkId },
          }),
        ),
      );
    }

    // The first read brings the last 30 days; later ones, the last 7, which
    // Meta still corrects for a few days.
    const rows = await graphList<{
      ad_id?: string;
      date_start?: string;
      spend?: string;
      impressions?: string;
      reach?: string;
      frequency?: string;
      clicks?: string;
      inline_link_clicks?: string;
      actions?: Array<{ action_type?: string; value?: string }>;
    }>(
      `${account}/insights`,
      token,
      {
        level: "ad",
        time_increment: 1,
        date_preset: link.syncedAt ? "last_7d" : "last_30d",
        fields: "ad_id,spend,impressions,reach,frequency,clicks,inline_link_clicks,actions",
        limit: 500,
      },
      20_000,
    );
    const days = rows
      .filter((row) => row.ad_id && row.date_start)
      .map((row) => ({
        linkId,
        adId: row.ad_id!,
        date: row.date_start!,
        spend: Number(row.spend) || 0,
        impressions: Number(row.impressions) || 0,
        reach: Number(row.reach) || 0,
        frequency: Number(row.frequency) || 0,
        clicks: Number(row.clicks) || 0,
        linkClicks: Number(row.inline_link_clicks) || 0,
        conversations: actionCount(row.actions, CONVERSATION_ACTIONS),
        leads: actionCount(row.actions, LEAD_ACTIONS),
      }));
    for (let start = 0; start < days.length; start += 50) {
      await prisma.$transaction(
        days.slice(start, start + 50).map((day) =>
          prisma.adInsightDay.upsert({
            where: { adId_date: { adId: day.adId, date: day.date } },
            create: day,
            update: day,
          }),
        ),
      );
    }

    await prisma.adAccountLink.update({ where: { id: linkId }, data: { syncedAt: new Date(), syncError: null } });
    const { refreshRecommendations } = await import("./recommend");
    await refreshRecommendations(linkId);
    if (link.mode === "AUTO") {
      const { runAutomatic } = await import("./execute");
      await runAutomatic(linkId);
    }
    return { ads: ads.length, days: days.length };
  } catch (error) {
    const message =
      error instanceof GraphError && error.expired
        ? "token-expired"
        : error instanceof Error
          ? error.message.slice(0, 300)
          : "sync failed";
    await prisma.adAccountLink.update({ where: { id: linkId }, data: { syncError: message } });
    throw error;
  }
}

/** Read again every connected account whose last read is older than SYNC_EVERY_MS. Run by the worker. */
export async function syncDueAdAccounts(): Promise<number> {
  const due = await prisma.adAccountLink.findMany({
    where: {
      OR: [{ syncedAt: null }, { syncedAt: { lt: new Date(Date.now() - SYNC_EVERY_MS) } }],
      NOT: { syncError: "token-expired" },
    },
    select: { id: true },
    take: 20,
  });
  const { queueIntegration } = await import("@/lib/queue/integrations");
  const slot = Math.floor(Date.now() / SYNC_EVERY_MS);
  for (const link of due) await queueIntegration({ kind: "ads-sync", linkId: link.id }, `ads_${link.id}_${slot}`);
  return due.length;
}
