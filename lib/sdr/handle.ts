import { prisma } from "@/lib/db/client";
import {
  createInstagramContext,
  hasInstagramCredentials,
  sendDirectMessage,
  sendPrivateReply,
} from "@/lib/instagram/provider";
import { isSampleAccount } from "@/lib/instagram/sample-data";
import { rememberButtons } from "@/lib/inbox/sent-buttons";
import { notifyCrm } from "@/lib/crm/outbound";
import { setLeadStage } from "@/lib/leads/stage";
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
    if (await isAiBlocked(instagramId, senderId)) return;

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
        status: "ACTIVE",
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
    // The SDR answers every lead: one left waiting by the old manual trigger
    // is picked up at their next message.
    const status = conversation.status === "WAITING" ? "ACTIVE" : conversation.status;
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

/** Whether the workspace set this person apart from the AI. */
export async function isAiBlocked(instagramId: string, igUserId: string): Promise<boolean> {
  const blocked = await prisma.contact.findFirst({
    where: { igUserId, aiBlocked: true, instagramAccount: { instagramId } },
    select: { id: true },
  });
  return blocked !== null;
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
  // People the workspace set apart: the AI never writes to them.
  const contact = await prisma.contact.findUnique({
    where: {
      instagramAccountId_igUserId: { instagramAccountId: agent.instagramAccountId, igUserId: conversation.igUserId },
    },
    select: { aiBlocked: true },
  });
  if (contact?.aiBlocked) return;
  if (conversation.replies >= agent.maxReplies) return;

  const history = await prisma.sdrMessage.findMany({
    where: { conversationId, status: { in: ["RECEIVED", "SENT"] } },
    orderBy: { createdAt: "asc" },
    select: { role: true, text: true, createdAt: true },
  });
  if (history.length === 0 && moment !== "offer") return;

  // The topic the conversation is on, or the one of the campaign whose offer
  // the lead asked for lately.
  const topics = await prisma.sdrTopic.findMany({
    where: { agentId: agent.id },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  let topicId = conversation.topicId;
  if (!topicId && topics.length > 0) {
    const asked = await prisma.dmLog.findFirst({
      where: {
        instagramAccountId: agent.instagramAccountId,
        commenterId: conversation.igUserId,
        status: "SENT",
        createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
        automation: { sdrTopicId: { not: null } },
      },
      orderBy: { createdAt: "desc" },
      select: { automation: { select: { sdrTopicId: true } } },
    });
    topicId = asked?.automation.sdrTopicId ?? null;
  }

  const turn = await nextSdrTurn({
    topics,
    topic: topics.findIndex((topic) => topic.id === topicId) + 1,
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
        topicId: topics[turn.topic - 1]?.id ?? null,
        summary: turn.summary,
        answers: turn.answers,
        status: turn.status === "ACTIVE" && previousStatus ? previousStatus : turn.status,
      },
    });
    await afterTurn(agent.instagramAccountId, conversation.igUserId, previousStatus ?? conversation.status, turn);
    return;
  }

  const reply = await prisma.sdrMessage.create({
    data: {
      conversationId,
      role: "SDR",
      text: turn.reply,
      quickReplies: turn.quickReplies,
      status: "DRAFT",
      origin: moment === "comment" && commentId ? `comment:${commentId}` : moment === "reply" ? null : moment,
    },
  });
  await prisma.sdrConversation.update({
    where: { id: conversationId },
    data: {
      summary: turn.summary,
      answers: turn.answers,
      status: turn.status,
      topicId: topics[turn.topic - 1]?.id ?? null,
    },
  });
  await afterTurn(agent.instagramAccountId, conversation.igUserId, previousStatus ?? conversation.status, turn);

  const problem = await deliverSdrMessage(reply.id);
  // A message nobody was waiting for that did not go out needs no person.
  if (problem && moment === "reply") {
    await prisma.sdrConversation.update({ where: { id: conversationId }, data: { status: "NEEDS_HUMAN" } });
  }
}

/**
 * What a turn means for the lead outside the conversation: the phone they
 * gave, a qualified lead, a lead that needs a person. The CRM hears of the
 * last two. Never throws.
 */
async function afterTurn(
  instagramAccountId: string,
  igUserId: string,
  before: string,
  turn: { status: string; phone: string },
): Promise<void> {
  try {
    const contact = await prisma.contact.findUnique({
      where: { instagramAccountId_igUserId: { instagramAccountId, igUserId } },
      select: { id: true, phone: true },
    });
    if (!contact) return;
    const phone = turn.phone.trim();
    if (phone && phone.replace(/\D/g, "").length >= 8 && phone !== contact.phone) {
      await prisma.contact.update({ where: { id: contact.id }, data: { phone } });
    }
    if (turn.status === before) return;
    if (turn.status === "QUALIFIED") {
      await setLeadStage(contact.id, "QUALIFIED");
      await notifyCrm(contact.id, "QUALIFIED");
    } else if (turn.status === "NEEDS_HUMAN") {
      await notifyCrm(contact.id, "NEEDS_HUMAN");
    }
  } catch (error) {
    console.error("[sdr] could not record what the turn means for the lead", error);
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
          quickReplies: message.quickReplies,
        });
        await rememberButtons(account.instagramId, conversation.igUserId, message.text, message.quickReplies);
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
