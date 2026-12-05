import { rereadAccountConversations } from "@/lib/engagement/intent";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { MAX_TOPICS } from "@/lib/sdr/agent";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const saveSchema = z.object({
  accountId: z.string().min(1),
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(80),
  whenToUse: z.string().trim().max(300),
  info: z.string().trim().max(3000),
  approach: z.string().trim().max(2000),
  questions: z.array(z.string().trim().min(1).max(200)).max(8),
  handoffMessage: z.string().trim().max(500).nullable(),
  /** Campaigns about this topic: whoever asks for their offer starts on it. */
  automationIds: z.array(z.string().min(1)).max(100),
});

/** Create or change a product or topic of one account's SDR. */
export async function PUT(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("invalid", 400);
  const { accountId, id, automationIds, ...fields } = parsed.data;

  const account = await prisma.instagramAccount.findFirst({
    where: { id: accountId, workspaceId: context.workspaceId },
    select: { id: true },
  });
  if (!account) return fail("not-found", 404);
  // A topic belongs to the account's agent, which may not have been saved yet.
  const agent = await prisma.sdrAgent.upsert({
    where: { instagramAccountId: account.id },
    create: { workspaceId: context.workspaceId, instagramAccountId: account.id },
    update: {},
    select: { id: true },
  });

  let topicId = id;
  if (topicId) {
    const changed = await prisma.sdrTopic.updateMany({ where: { id: topicId, agentId: agent.id }, data: fields });
    if (changed.count === 0) return fail("not-found", 404);
  } else {
    const count = await prisma.sdrTopic.count({ where: { agentId: agent.id } });
    if (count >= MAX_TOPICS) return fail("too-many", 400);
    topicId = (await prisma.sdrTopic.create({ data: { agentId: agent.id, position: count, ...fields }, select: { id: true } })).id;
  }

  await prisma.$transaction([
    prisma.automation.updateMany({
      where: { sdrTopicId: topicId, id: { notIn: automationIds } },
      data: { sdrTopicId: null },
    }),
    prisma.automation.updateMany({
      where: { id: { in: automationIds }, workspaceId: context.workspaceId, instagramAccountId: account.id },
      data: { sdrTopicId: topicId },
    }),
  ]);
  await rereadAccountConversations(account.id);
  return NextResponse.json({ success: true, data: { id: topicId } });
}

export async function DELETE(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const topic = await prisma.sdrTopic.findFirst({
    where: { id, agent: { workspaceId: context.workspaceId } },
    select: { agent: { select: { instagramAccountId: true } } },
  });
  const removed = await prisma.sdrTopic.deleteMany({
    where: { id, agent: { workspaceId: context.workspaceId } },
  });
  if (removed.count === 0) return fail("not-found", 404);
  if (topic) await rereadAccountConversations(topic.agent.instagramAccountId);
  return NextResponse.json({ success: true });
}
