import { prisma } from "@/lib/db/client";
import {
  createInstagramContext,
  hasInstagramCredentials,
  sendDirectMessage,
} from "@/lib/instagram/provider";
import { nextSdrTurn, type SdrTurnMessage } from "./agent";

/**
 * A lead wrote a DM that no campaign answered. If the account has SDR Reply
 * switched on, store the message and write the next reply: sent straight away
 * in AUTO mode, kept as a draft for a person to approve in DRAFT mode.
 *
 * Never throws: a failure here must not make the queue retry the whole job,
 * which could answer a campaign keyword twice.
 */
export async function handleLeadMessage({
  instagramId,
  workspaceId,
  senderId,
  messageId,
  messageText,
}: {
  instagramId: string;
  workspaceId?: string;
  senderId: string;
  messageId: string;
  messageText: string;
}): Promise<void> {
  try {
    const text = messageText.trim();
    if (!text || senderId === instagramId) return;

    const agent = await prisma.sdrAgent.findFirst({
      where: {
        enabled: true,
        instagramAccount: { instagramId, ...(workspaceId ? { workspaceId } : {}) },
      },
      include: { instagramAccount: true },
    });
    if (!agent) return;

    const conversation = await prisma.sdrConversation.upsert({
      where: { agentId_igUserId: { agentId: agent.id, igUserId: senderId } },
      create: { workspaceId: agent.workspaceId, agentId: agent.id, igUserId: senderId },
      update: {},
    });

    const stored = await prisma.sdrMessage.createMany({
      data: [{ conversationId: conversation.id, role: "LEAD", text, externalId: messageId }],
      skipDuplicates: true,
    });
    if (stored.count === 0) return; // a retry of a message already handled

    await prisma.sdrConversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    });

    // A person took over, the talk is finished, or the agent has said enough.
    if (conversation.status !== "ACTIVE" || conversation.replies >= agent.maxReplies) return;

    // A draft the person never approved is out of date once the lead writes again.
    await prisma.sdrMessage.updateMany({
      where: { conversationId: conversation.id, status: "DRAFT" },
      data: { status: "DISCARDED" },
    });

    const history = await prisma.sdrMessage.findMany({
      where: { conversationId: conversation.id, status: { in: ["RECEIVED", "SENT"] } },
      orderBy: { createdAt: "asc" },
      select: { role: true, text: true },
    });

    const turn = await nextSdrTurn({
      workspaceId: agent.workspaceId,
      settings: agent,
      history: history as SdrTurnMessage[],
      repliesLeft: agent.maxReplies - conversation.replies,
    });

    const reply = await prisma.sdrMessage.create({
      data: { conversationId: conversation.id, role: "SDR", text: turn.reply, status: "DRAFT" },
    });
    await prisma.sdrConversation.update({
      where: { id: conversation.id },
      data: { summary: turn.summary, answers: turn.answers, status: turn.status },
    });

    if (agent.mode === "AUTO") await deliverSdrMessage(reply.id);
  } catch (error) {
    console.error("[sdr] could not handle lead message", error);
  }
}

/** Send a drafted reply to the lead. Returns what went wrong, or null. */
export async function deliverSdrMessage(messageId: string): Promise<string | null> {
  const message = await prisma.sdrMessage.findUnique({
    where: { id: messageId },
    include: { conversation: { include: { agent: { include: { instagramAccount: true } } } } },
  });
  if (!message || message.role !== "SDR") return "not-found";
  if (message.status === "SENT") return null;

  const { conversation } = message;
  const account = conversation.agent.instagramAccount;
  try {
    if (!hasInstagramCredentials(account)) throw new Error("No Instagram access token available");
    const context = await createInstagramContext(account, `sdr:${message.id}`);
    await sendDirectMessage({
      context,
      instagramAccountId: account.instagramId,
      userId: conversation.igUserId,
      message: message.text,
    });
    await prisma.$transaction([
      prisma.sdrMessage.update({ where: { id: message.id }, data: { status: "SENT", error: null } }),
      prisma.sdrConversation.update({
        where: { id: conversation.id },
        data: { replies: { increment: 1 }, lastMessageAt: new Date() },
      }),
    ]);
    return null;
  } catch (error) {
    const reason = error instanceof Error ? error.message.slice(0, 300) : "send failed";
    await prisma.sdrMessage.update({ where: { id: message.id }, data: { status: "FAILED", error: reason } });
    return reason;
  }
}
