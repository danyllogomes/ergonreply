import { prisma } from "@/lib/db/client";
import {
  createInstagramContext,
  hasInstagramCredentials,
  sendDirectMessage,
  sendPrivateReply,
} from "@/lib/instagram/provider";
import { isSampleAccount } from "@/lib/instagram/sample-data";
import { nextSdrTurn, type SdrMoment, type SdrTurnMessage } from "./agent";
import { conversationBrief } from "./brief";
import { decideResume } from "./resume";

/**
 * A lead wrote a DM that no campaign answered. If the account has SDR Reply
 * switched on, store the message and, when the conversation is the SDR's,
 * write and send the next reply.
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
        // With a manual trigger the lead waits until a person starts the SDR,
        // unless the SDR is proactive and starts by itself.
        status: agent.trigger === "AUTO" || agent.proactive ? "ACTIVE" : "WAITING",
      },
      update: {},
    });

    const stored = await prisma.sdrMessage.createMany({
      data: [{ conversationId: conversation.id, role: "LEAD", text, externalId: messageId }],
      skipDuplicates: true,
    });
    if (stored.count === 0) return; // a retry of a message already handled

    // A lead the SDR already knows: continue, start a new visit, or stay out
    // because a person is handling them.
    const silentHours = (Date.now() - conversation.lastMessageAt.getTime()) / 3_600_000;
    // A proactive SDR does not wait to be started on a lead.
    const status = conversation.status === "WAITING" && agent.proactive ? "ACTIVE" : conversation.status;
    const decision = decideResume(status, silentHours);
    await prisma.sdrConversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: new Date(),
        ...(decision.reply ? { status: "ACTIVE" } : {}),
        ...(decision.reply && decision.fresh ? { replies: 0 } : {}),
      },
    });
    if (!decision.reply) return;
    await writeSdrReply(conversation.id, "background", status);
  } catch (error) {
    console.error("[sdr] could not handle lead message", error);
  }
}

/**
 * Write the agent's next reply in a conversation and send it. If it cannot be
 * sent, the conversation is left for a person. Throws when the model cannot
 * be reached, so a person who asked for it sees why.
 */
export async function writeSdrReply(
  conversationId: string,
  budget: "background" | "interactive" = "background",
  /** What the conversation was marked as before it was reopened. */
  previousStatus?: string,
  /** Set when the SDR writes first. `commentId` is the comment it answers. */
  { moment = "reply", commentId, offerLink }: { moment?: SdrMoment; commentId?: string; offerLink?: string } = {},
): Promise<void> {
  const conversation = await prisma.sdrConversation.findUnique({
    where: { id: conversationId },
    include: { agent: true },
  });
  if (!conversation || conversation.status !== "ACTIVE") return;
  const { agent } = conversation;
  if (conversation.replies >= agent.maxReplies) return;

  const history = await prisma.sdrMessage.findMany({
    where: { conversationId, status: { in: ["RECEIVED", "SENT"] } },
    orderBy: { createdAt: "asc" },
    select: { role: true, text: true, createdAt: true },
  });
  if (history.length === 0 && moment !== "offer") return;

  const turn = await nextSdrTurn({
    brief: await conversationBrief(conversationId),
    moment,
    offerLink,
    workspaceId: agent.workspaceId,
    settings: agent,
    history: history as SdrTurnMessage[],
    repliesLeft: agent.maxReplies - conversation.replies,
    budget,
    previousStatus,
  });

  // Nothing worth saying (a thank-you after the handoff): the conversation
  // goes back to what it was, unless the agent decided otherwise.
  if (!turn.reply.trim()) {
    // Asked to write first and it chose not to: nothing changes.
    if (moment !== "reply") return;
    await prisma.sdrConversation.update({
      where: { id: conversationId },
      data: {
        summary: turn.summary,
        answers: turn.answers,
        status: turn.status === "ACTIVE" && previousStatus ? previousStatus : turn.status,
      },
    });
    return;
  }

  const reply = await prisma.sdrMessage.create({
    data: {
      conversationId,
      role: "SDR",
      text: turn.reply,
      status: "DRAFT",
      origin: moment === "comment" && commentId ? `comment:${commentId}` : moment === "reply" ? null : moment,
    },
  });
  await prisma.sdrConversation.update({
    where: { id: conversationId },
    data: { summary: turn.summary, answers: turn.answers, status: turn.status },
  });

  const problem = await deliverSdrMessage(reply.id);
  // A message nobody was waiting for that did not go out needs no person.
  if (problem && moment === "reply") {
    await prisma.sdrConversation.update({ where: { id: conversationId }, data: { status: "NEEDS_HUMAN" } });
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
    // A sample account has nobody on the other side: the reply is recorded
    // as sent so the product can be tried end to end.
    if (!isSampleAccount(account)) {
      if (!hasInstagramCredentials(account)) throw new Error("No Instagram access token available");
      const context = await createInstagramContext(account, `sdr:${message.id}`);
      const commentId = message.origin?.startsWith("comment:") ? message.origin.slice("comment:".length) : null;
      if (commentId) {
        // The lead only commented: the one way to reach them is the private
        // reply to that comment.
        const comment = await prisma.contactEvent.findFirst({
          where: { kind: "comment", externalId: commentId },
          select: { mediaId: true },
        });
        await sendPrivateReply({
          context,
          instagramAccountId: account.instagramId,
          commentId,
          message: message.text,
          postId: comment?.mediaId ?? undefined,
        });
      } else {
        await sendDirectMessage({
          context,
          instagramAccountId: account.instagramId,
          userId: conversation.igUserId,
          message: message.text,
        });
      }
    }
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
