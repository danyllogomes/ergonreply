import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { leadCounts } from "@/lib/ads/results";
import { LEAD_STAGES, setLeadStage } from "@/lib/leads/stage";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/**
 * The leads of the period: people who wrote by Direct or came from an ad,
 * with their stage, where they came from and what the SDR found out.
 */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const accountId = params.get("instagramAccountId") || undefined;
  const days = Math.min(365, Math.max(1, Number(params.get("days")) || 30));
  const since = new Date(Date.now() - days * 86_400_000);

  const contacts = await prisma.contact.findMany({
    where: {
      workspaceId: context.workspaceId,
      ...(accountId ? { instagramAccountId: accountId } : {}),
      OR: [{ firstSeenAt: { gte: since } }, { stageAt: { gte: since } }],
      AND: [{ OR: [{ messages: { gt: 0 } }, { adId: { not: null } }, { stage: { not: "NEW" } }] }],
    },
    orderBy: { lastSeenAt: "desc" },
    take: 1000,
    select: {
      id: true,
      igUserId: true,
      username: true,
      profilePic: true,
      instagramAccountId: true,
      phone: true,
      stage: true,
      stageAt: true,
      dealValue: true,
      lostReason: true,
      adId: true,
      adTitle: true,
      adRef: true,
      crmSentAt: true,
      firstSeenAt: true,
      lastSeenAt: true,
      comments: true,
      messages: true,
    },
  });
  const keys = contacts.map((contact) => contact.igUserId);
  const [conversations, campaignLogs, adNames] = await Promise.all([
    prisma.sdrConversation.findMany({
      where: { workspaceId: context.workspaceId, igUserId: { in: keys } },
      select: { igUserId: true, status: true, summary: true, answers: true, agent: { select: { instagramAccountId: true } }, topic: { select: { name: true } } },
    }),
    prisma.dmLog.findMany({
      where: { workspaceId: context.workspaceId, commenterId: { in: keys }, status: "SENT" },
      select: { commenterId: true, instagramAccountId: true, automation: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.adObject.findMany({
      where: { level: "ad", link: { workspaceId: context.workspaceId }, id: { in: contacts.flatMap((contact) => (contact.adId ? [contact.adId] : [])) } },
      select: { id: true, name: true },
    }),
  ]);
  const conversationOf = new Map(conversations.map((item) => [`${item.agent.instagramAccountId}:${item.igUserId}`, item]));
  const campaignOf = new Map<string, string>();
  for (const log of campaignLogs) {
    const key = `${log.instagramAccountId}:${log.commenterId}`;
    if (!campaignOf.has(key)) campaignOf.set(key, log.automation.name);
  }
  const adName = new Map(adNames.map((ad) => [ad.id, ad.name]));

  const leads = contacts.map((contact) => {
    const key = `${contact.instagramAccountId}:${contact.igUserId}`;
    const conversation = conversationOf.get(key);
    const campaign = campaignOf.get(key) ?? null;
    return {
      ...contact,
      stageAt: contact.stageAt?.toISOString() ?? null,
      crmSentAt: contact.crmSentAt?.toISOString() ?? null,
      firstSeenAt: contact.firstSeenAt.toISOString(),
      lastSeenAt: contact.lastSeenAt.toISOString(),
      source: contact.adId ? "ad" : campaign ? "campaign" : contact.adRef ? "link" : contact.comments > 0 ? "comment" : "direct",
      adName: contact.adId ? adName.get(contact.adId) ?? contact.adTitle ?? contact.adId : null,
      campaign,
      sdrStatus: conversation?.status ?? null,
      summary: conversation?.summary ?? null,
      answers: Array.isArray(conversation?.answers) ? conversation.answers : [],
      topic: conversation?.topic?.name ?? null,
    };
  });
  const funnel = { people: leads.length, qualified: 0, inCrm: 0, negotiating: 0, won: 0, lost: 0, revenue: 0 };
  for (const lead of leads) {
    const counts = leadCounts({ stage: lead.stage, crmSentAt: lead.crmSentAt ? new Date(lead.crmSentAt) : null });
    funnel.qualified += counts.qualified ? 1 : 0;
    funnel.inCrm += counts.inCrm ? 1 : 0;
    funnel.negotiating += ["NEGOTIATING", "WON"].includes(lead.stage) ? 1 : 0;
    funnel.won += counts.won ? 1 : 0;
    funnel.lost += lead.stage === "LOST" ? 1 : 0;
    funnel.revenue += counts.won ? lead.dealValue ?? 0 : 0;
  }
  return NextResponse.json({ success: true, data: { days, leads, funnel } });
}

const change = z.object({
  id: z.string().min(1),
  stage: z.enum(LEAD_STAGES).optional(),
  dealValue: z.number().min(0).max(1e10).nullable().optional(),
  lostReason: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
});

/** A person on the team moves a lead by hand: the stage, the value of the sale, the phone. */
export async function PATCH(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  const { id, stage, dealValue, lostReason, phone } = parsed.data;
  const contact = await prisma.contact.findFirst({ where: { id, workspaceId: context.workspaceId }, select: { id: true, stage: true } });
  if (!contact) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  if (phone !== undefined) await prisma.contact.update({ where: { id }, data: { phone: phone || null } });
  await setLeadStage(id, stage ?? (contact.stage as (typeof LEAD_STAGES)[number]), { force: true, dealValue, lostReason });
  return NextResponse.json({ success: true });
}
