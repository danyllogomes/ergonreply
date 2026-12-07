import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { DEFAULT_QUESTIONS } from "@/lib/sdr/agent";
import { aiErrorCode } from "@/lib/sdr/errors";
import { writeSdrReply } from "@/lib/sdr/handle";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const maxDuration = 60;

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

export interface SdrThread {
  id: string;
  status: string;
  summary: string | null;
  answers: Array<{ question: string; answer: string }>;
  replies: number;
  maxReplies: number;
  /** The product or topic the conversation is about, when the SDR knows. */
  topic: string | null;
  /** Why the SDR's latest reply did not reach the lead, when it did not. */
  sendError: string | null;
  /** Where the lead stands, their WhatsApp and the ad that brought them. */
  lead: { stage: string; phone: string | null; ad: string | null; crmSentAt: string | null } | null;
}

async function thread(workspaceId: string, accountId: string, igUserId: string): Promise<SdrThread | null> {
  const conversation = await prisma.sdrConversation.findFirst({
    where: { workspaceId, igUserId, agent: { instagramAccountId: accountId } },
    include: {
      agent: { select: { maxReplies: true } },
      topic: { select: { name: true } },
      messages: {
        where: { role: "SDR", status: { in: ["SENT", "FAILED"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
  if (!conversation) return null;
  const last = conversation.messages[0];
  const contact = await prisma.contact.findUnique({
    where: { instagramAccountId_igUserId: { instagramAccountId: accountId, igUserId } },
    select: { stage: true, phone: true, adId: true, adTitle: true, crmSentAt: true },
  });
  const adName = contact?.adId
    ? (await prisma.adObject.findUnique({ where: { id: contact.adId }, select: { name: true } }))?.name ?? contact.adTitle ?? contact.adId
    : null;
  return {
    id: conversation.id,
    status: conversation.status,
    summary: conversation.summary,
    answers: Array.isArray(conversation.answers)
      ? (conversation.answers as Array<{ question: string; answer: string }>)
      : [],
    replies: conversation.replies,
    maxReplies: conversation.agent.maxReplies,
    topic: conversation.topic?.name ?? null,
    sendError: last?.status === "FAILED" ? (last.error ?? "send failed") : null,
    lead: contact
      ? { stage: contact.stage, phone: contact.phone, ad: adName, crmSentAt: contact.crmSentAt?.toISOString() ?? null }
      : null,
  };
}

/** What the SDR knows about one person of one account, for the inbox. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  const accountId = request.nextUrl.searchParams.get("instagramAccountId") ?? "";
  const igUserId = request.nextUrl.searchParams.get("igUserId") ?? "";
  if (!accountId || !igUserId) return fail("invalid", 400);
  return NextResponse.json({
    success: true,
    data: { sdr: await thread(context.workspaceId, accountId, igUserId) },
  });
}

const startSchema = z.object({
  instagramAccountId: z.string().min(1),
  igUserId: z.string().min(1).max(120),
  username: z.string().max(120).nullable().optional(),
  /** What the inbox shows of the conversation so far, oldest first. */
  history: z
    .array(z.object({ fromMe: z.boolean(), text: z.string().max(4000) }))
    .max(40)
    .default([]),
});

/**
 * A person starts the SDR on a conversation from the inbox. Works on a lead
 * the SDR never saw: the thread so far becomes its history.
 */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  const parsed = startSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("invalid", 400);
  const { instagramAccountId, igUserId, username, history } = parsed.data;

  const account = await prisma.instagramAccount.findFirst({
    where: { id: instagramAccountId, workspaceId: context.workspaceId },
    select: { id: true },
  });
  if (!account) return fail("not-found", 404);

  // Marked as a friend: the SDR does not talk to them.
  const person = await prisma.contact.findUnique({
    where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId } },
    select: { aiBlocked: true },
  });
  if (person?.aiBlocked) return fail("friend", 409);

  // No guidelines saved yet: the SDR still works, on its basic skill.
  const agent = await prisma.sdrAgent.upsert({
    where: { instagramAccountId: account.id },
    create: { workspaceId: context.workspaceId, instagramAccountId: account.id, questions: DEFAULT_QUESTIONS },
    update: {},
  });

  const conversation = await prisma.sdrConversation.upsert({
    where: { agentId_igUserId: { agentId: agent.id, igUserId } },
    create: {
      workspaceId: context.workspaceId,
      agentId: agent.id,
      igUserId,
      username: username ?? null,
      status: "ACTIVE",
    },
    update: { status: "ACTIVE", ...(username ? { username } : {}) },
  });

  const known = await prisma.sdrMessage.count({ where: { conversationId: conversation.id } });
  if (known === 0) {
    const lines = history.filter((line) => line.text.trim()).slice(-20);
    const start = Date.now() - lines.length * 1000;
    if (lines.length > 0) {
      await prisma.sdrMessage.createMany({
        data: lines.map((line, index) => ({
          conversationId: conversation.id,
          role: line.fromMe ? "SDR" : "LEAD",
          text: line.text.trim().slice(0, 900),
          status: line.fromMe ? "SENT" : "RECEIVED",
          createdAt: new Date(start + index * 1000),
        })),
      });
    }
  }

  try {
    await writeSdrReply(conversation.id, "interactive");
  } catch (error) {
    const { code, status } = aiErrorCode(error);
    if (code === "unavailable") console.error("[sdr] start failed:", error);
    return fail(code, status);
  }
  return NextResponse.json({
    success: true,
    data: { sdr: await thread(context.workspaceId, account.id, igUserId) },
  });
}
