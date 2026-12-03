import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

export interface QueuedLead {
  id: string;
  accountId: string;
  account: string;
  igUserId: string;
  username: string | null;
  /** Why a person is needed: the lead is ready, asked for someone, has a reply to approve, or was never started. */
  reason: "QUALIFIED" | "NEEDS_HUMAN" | "APPROVE" | "WAITING";
  summary: string | null;
  lastMessage: string | null;
  lastMessageAt: string;
}

const ORDER: Record<QueuedLead["reason"], number> = { QUALIFIED: 0, NEEDS_HUMAN: 1, APPROVE: 2, WAITING: 3 };

/** Leads that are waiting on a person, most urgent first, longest wait first. */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }

  const conversations = await prisma.sdrConversation.findMany({
    where: {
      workspaceId: context.workspaceId,
      OR: [
        { status: { in: ["QUALIFIED", "NEEDS_HUMAN", "WAITING"] } },
        { status: "ACTIVE", messages: { some: { role: "SDR", status: { in: ["DRAFT", "FAILED"] } } } },
      ],
    },
    orderBy: { lastMessageAt: "asc" },
    take: 300,
    include: {
      agent: { select: { instagramAccountId: true, instagramAccount: { select: { username: true } } } },
      messages: {
        where: { role: "LEAD" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { text: true },
      },
    },
  });

  const leads: QueuedLead[] = conversations
    .map((conversation) => ({
      id: conversation.id,
      accountId: conversation.agent.instagramAccountId,
      account: conversation.agent.instagramAccount.username,
      igUserId: conversation.igUserId,
      username: conversation.username,
      reason: (conversation.status === "ACTIVE" ? "APPROVE" : conversation.status) as QueuedLead["reason"],
      summary: conversation.summary,
      lastMessage: conversation.messages[0]?.text ?? null,
      lastMessageAt: conversation.lastMessageAt.toISOString(),
    }))
    .sort((a, b) => ORDER[a.reason] - ORDER[b.reason] || a.lastMessageAt.localeCompare(b.lastMessageAt));

  return NextResponse.json({ success: true, data: { leads } });
}
