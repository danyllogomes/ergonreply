import { prisma } from "@/lib/db/client";
import {
  createInstagramContext,
  hasInstagramCredentials,
  sendDirectMessage,
} from "@/lib/instagram/provider";
import { isSampleAccount, SAMPLE_SEND_ERROR } from "@/lib/instagram/sample-data";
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
      create: {
        workspaceId: agent.workspaceId,
        agentId: agent.id,
        igUserId: senderId,
        // With a manual trigger the lead waits until a person starts the SDR.
        status: agent.trigger === "AUTO" ? "ACTIVE" : "WAITING",
      },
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

    // Waiting for a person to start it, taken over, or finished.
    if (conversation.status !== "ACTIVE") return;
    await writeSdrReply(conversation.id);
  } catch (error) {
    console.error("[sdr] could not handle lead message", error);
  }
}

/**
 * Write the agent's next reply in a conversation: a draft, or sent at once
 * when the agent answers on its own. Throws when the model cannot be reached,
 * so a person who asked for it sees why.
 */
export async function writeSdrReply(
  conversationId: string,
  budget: "background" | "interactive" = "background",
): Promise<void> {
  const conversation = await prisma.sdrConversation.findUnique({
    where: { id: conversationId },
    include: { agent: true },
  });
  if (!conversation || conversation.status !== "ACTIVE") return;
  const { agent } = conversation;
  if (conversation.replies >= agent.maxReplies) return;

  // A draft the person never approved is out of date once the lead writes again.
  await prisma.sdrMessage.updateMany({
    where: { conversationId, status: "DRAFT" },
    data: { status: "DISCARDED" },
  });

  const history = await prisma.sdrMessage.findMany({
    where: { conversationId, status: { in: ["RECEIVED", "SENT"] } },
    orderBy: { createdAt: "asc" },
    select: { role: true, text: true },
  });
  if (history.length === 0) return;

  const turn = await nextSdrTurn({
    workspaceId: agent.workspaceId,
    settings: agent,
    history: history as SdrTurnMessage[],
    repliesLeft: agent.maxReplies - conversation.replies,
    budget,
  });

  const reply = await prisma.sdrMessage.create({
    data: { conversationId, role: "SDR", text: turn.reply, status: "DRAFT" },
  });
  await prisma.sdrConversation.update({
    where: { id: conversationId },
    data: { summary: turn.summary, answers: turn.answers, status: turn.status },
  });

  if (agent.mode === "AUTO") await deliverSdrMessage(reply.id);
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
    if (isSampleAccount(account)) throw new Error(SAMPLE_SEND_ERROR);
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
