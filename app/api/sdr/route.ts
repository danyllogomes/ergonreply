import { rereadAccountConversations } from "@/lib/engagement/intent";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { DEFAULT_QUESTIONS, DEFAULT_SKILL } from "@/lib/sdr/agent";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** The SDR agent of each connected account, and the conversations it is having. */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);

  const [accounts, agents, conversations, topics, campaigns] = await Promise.all([
    prisma.instagramAccount.findMany({
      where: { workspaceId: context.workspaceId },
      orderBy: { connectedAt: "desc" },
      select: { id: true, username: true, instagramId: true, name: true },
    }),
    prisma.sdrAgent.findMany({ where: { workspaceId: context.workspaceId } }),
    prisma.sdrConversation.findMany({
      where: { workspaceId: context.workspaceId },
      orderBy: { lastMessageAt: "desc" },
      take: 60,
      include: {
        agent: { select: { instagramAccountId: true } },
        messages: {
          where: { status: { not: "DISCARDED" } },
          orderBy: { createdAt: "asc" },
          take: 60,
          select: { id: true, role: true, text: true, status: true, error: true, createdAt: true },
        },
      },
    }),
    prisma.sdrTopic.findMany({
      where: { agent: { workspaceId: context.workspaceId } },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: { agent: { select: { instagramAccountId: true } }, automations: { select: { id: true } } },
    }),
    prisma.automation.findMany({
      where: { workspaceId: context.workspaceId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, instagramAccountId: true },
    }),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      accounts,
      agents,
      campaigns,
      topics: topics.map((topic) => ({
        id: topic.id,
        accountId: topic.agent.instagramAccountId,
        name: topic.name,
        whenToUse: topic.whenToUse,
        info: topic.info,
        approach: topic.approach,
        questions: topic.questions,
        handoffMessage: topic.handoffMessage,
        automationIds: topic.automations.map((automation) => automation.id),
      })),
      defaultQuestions: DEFAULT_QUESTIONS,
      defaultSkill: DEFAULT_SKILL,
      canManage: canManageWorkspace(context.role),
      conversations: conversations.map((conversation) => ({
        id: conversation.id,
        accountId: conversation.agent.instagramAccountId,
        igUserId: conversation.igUserId,
        username: conversation.username,
        status: conversation.status,
        summary: conversation.summary,
        answers: conversation.answers,
        replies: conversation.replies,
        lastMessageAt: conversation.lastMessageAt,
        messages: conversation.messages,
      })),
    },
  });
}

const saveSchema = z.object({
  accountId: z.string().min(1),
  enabled: z.boolean(),
  mode: z.enum(["DRAFT", "AUTO"]),
  trigger: z.enum(["MANUAL", "AUTO"]),
  skill: z.string().trim().max(3000),
  businessContext: z.string().trim().max(2500),
  guidelines: z.string().trim().max(2500),
  questions: z.array(z.string().trim().min(1).max(200)).max(8),
  questionOptions: z.array(z.array(z.string().trim().min(1).max(20)).max(13)).max(8).default([]),
  handoffMessage: z.string().trim().max(500).nullable(),
  maxReplies: z.number().int().min(1).max(20),
  proactive: z.boolean().default(false),
  commentRepliesPerDay: z.number().int().min(0).max(200).default(20),
  askPhone: z.boolean().default(true),
});

/** Save the agent of one account. Workspace admins only. */
export async function PUT(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);

  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("invalid", 400);
  // The SDR answers every new direct message: no longer a choice.
  const { accountId, ...settings } = { ...parsed.data, trigger: "AUTO" as const };

  const account = await prisma.instagramAccount.findFirst({
    where: { id: accountId, workspaceId: context.workspaceId },
    select: { id: true },
  });
  if (!account) return fail("not-found", 404);

  const before = await prisma.sdrAgent.findUnique({
    where: { instagramAccountId: account.id },
    select: { businessContext: true },
  });
  const agent = await prisma.sdrAgent.upsert({
    where: { instagramAccountId: account.id },
    create: { workspaceId: context.workspaceId, instagramAccountId: account.id, ...settings },
    update: settings,
  });
  // What the account sells is what conversations are judged against.
  if ((before?.businessContext ?? "") !== agent.businessContext) {
    await rereadAccountConversations(account.id);
  }
  return NextResponse.json({ success: true, data: agent });
}
