import { commentShowsBuyingIntent } from "@/lib/ai/intent";
import { prisma } from "@/lib/db/client";
import { TRACKED_LINK_ORDER } from "@/lib/tracking/link-order";
import { buildTrackedUrl } from "@/lib/tracking/message";
import { hashRecipientId } from "@/lib/tracking/server";
import { isAiBlocked, writeSdrReply } from "./handle";
import { nudgeDue, startOfLocalDay } from "./nudge";

/**
 * The proactive SDR: what it does without anyone asking, on accounts that
 * turned it on.
 *
 *  1. Starts on leads who wrote and are still waiting for someone.
 *  2. Follows up once on a lead who stopped answering, before Instagram's
 *     24-hour window closes.
 *  3. Reminds once, in the same hours, whoever asked for an offer and never
 *     opened it.
 *  4. Answers comments that show buying intent and that no campaign answered
 *     (handleCommentForSdr, called as each comment arrives).
 *
 * At most one message nobody asked for per visit of a lead, never to someone
 * who said no, and never at night.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** How many people one sweep writes to, per account and kind. */
const PER_SWEEP = 25;

export interface SweepResult {
  started: number;
  nudged: number;
  reminded: number;
}

/** One pass over every proactive account. Runs every few minutes in the worker. */
export async function runProactiveSweep(now = new Date()): Promise<SweepResult> {
  const result: SweepResult = { started: 0, nudged: 0, reminded: 0 };
  const agents = await prisma.sdrAgent.findMany({ where: { enabled: true, proactive: true } });

  for (const agent of agents) {
    try {
      result.started += await startWaitingLeads(agent, now);
      result.nudged += await nudgeSilentLeads(agent, now);
      result.reminded += await remindUnopenedOffers(agent, now);
      await considerRecentComments(agent, now);
    } catch (error) {
      console.error(`[sdr] proactive sweep failed for agent ${agent.id}`, error);
    }
  }
  return result;
}

type Agent = { id: string; workspaceId: string; instagramAccountId: string; maxReplies: number };

/** Leads who wrote before the SDR was proactive and can still be answered. */
async function startWaitingLeads(agent: Agent, now: Date): Promise<number> {
  const waiting = await prisma.sdrConversation.findMany({
    where: { agentId: agent.id, status: "WAITING", lastMessageAt: { gte: new Date(now.getTime() - 23 * HOUR) } },
    orderBy: { lastMessageAt: "asc" },
    take: PER_SWEEP,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { role: true, origin: true } } },
  });
  // People whose conversation the AI read as chat or shared content only.
  const chatting = new Set(
    (
      await prisma.contact.findMany({
        where: {
          instagramAccountId: agent.instagramAccountId,
          igUserId: { in: waiting.map((conversation) => conversation.igUserId) },
          intent: { in: ["casual", "content"] },
        },
        select: { igUserId: true },
      })
    ).map((contact) => contact.igUserId),
  );
  let started = 0;
  for (const conversation of waiting) {
    if (chatting.has(conversation.igUserId)) continue;
    const last = conversation.messages[0];
    if (!last || last.role !== "LEAD" || last.origin) continue;
    const claimed = await prisma.sdrConversation.updateMany({
      where: { id: conversation.id, status: "WAITING" },
      data: { status: "ACTIVE" },
    });
    if (claimed.count === 0) continue;
    await writeSdrReply(conversation.id, "background");
    started += 1;
  }
  return started;
}

/** Leads the SDR is talking to who did not answer its last message. */
async function nudgeSilentLeads(agent: Agent, now: Date): Promise<number> {
  const open = await prisma.sdrConversation.findMany({
    where: { agentId: agent.id, status: "ACTIVE", lastMessageAt: { gte: new Date(now.getTime() - DAY) } },
    include: {
      messages: {
        where: { status: { in: ["RECEIVED", "SENT"] } },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { role: true, origin: true, createdAt: true },
      },
    },
  });
  let nudged = 0;
  for (const conversation of open) {
    if (nudged >= PER_SWEEP) break;
    if (conversation.replies >= agent.maxReplies) continue;
    const last = conversation.messages[0];
    if (!last || last.role !== "SDR") continue;
    // Only a direct message opens the window; a comment does not.
    const wrote = conversation.messages.find((message) => message.role === "LEAD" && !message.origin)?.createdAt;
    if (!wrote || !nudgeDue(wrote, now)) continue;
    if (!(await claimNudge(conversation.id, wrote, now))) continue;
    await writeSdrReply(conversation.id, "background", undefined, { moment: "nudge" });
    nudged += 1;
  }
  return nudged;
}

/**
 * Comments of the last day that nobody answered: the ones left before the
 * SDR became proactive, or that arrived while the day's ceiling was reached.
 * handleCommentForSdr decides, as it does for a comment that just arrived.
 */
async function considerRecentComments(agent: Agent, now: Date): Promise<void> {
  const account = await prisma.instagramAccount.findUnique({
    where: { id: agent.instagramAccountId },
    select: { instagramId: true, workspaceId: true },
  });
  if (!account) return;
  const comments = await prisma.contactEvent.findMany({
    where: {
      kind: "comment",
      text: { not: null },
      createdAt: { gte: new Date(now.getTime() - DAY) },
      contact: { instagramAccountId: agent.instagramAccountId },
    },
    orderBy: { createdAt: "desc" },
    take: PER_SWEEP,
    select: { externalId: true, text: true, contact: { select: { igUserId: true, username: true } } },
  });
  for (const comment of comments) {
    await handleCommentForSdr({
      instagramId: account.instagramId,
      workspaceId: account.workspaceId,
      commentId: comment.externalId,
      commentText: comment.text ?? "",
      commenterId: comment.contact.igUserId,
      commenterName: comment.contact.username,
    });
  }
}

/** Mark the one proactive message of this visit as taken. False if it was. */
async function claimNudge(conversationId: string, since: Date, now: Date): Promise<boolean> {
  const claimed = await prisma.sdrConversation.updateMany({
    where: { id: conversationId, OR: [{ nudgedAt: null }, { nudgedAt: { lt: since } }] },
    data: { nudgedAt: now },
  });
  return claimed.count > 0;
}

/** People a campaign sent an offer to, who wrote lately and never opened it. */
async function remindUnopenedOffers(agent: Agent, now: Date): Promise<number> {
  const wrote = await prisma.contactEvent.groupBy({
    by: ["contactId"],
    where: {
      kind: "message",
      createdAt: { gte: new Date(now.getTime() - DAY) },
      contact: { instagramAccountId: agent.instagramAccountId },
    },
    _max: { createdAt: true },
  });
  const due = wrote.filter((row) => row._max.createdAt && nudgeDue(row._max.createdAt, now));
  if (due.length === 0) return 0;

  const contacts = await prisma.contact.findMany({
    where: { id: { in: due.map((row) => row.contactId) } },
    select: { id: true, igUserId: true, username: true, aiBlocked: true },
  });
  let reminded = 0;
  for (const contact of contacts) {
    if (reminded >= PER_SWEEP) break;
    if (contact.aiBlocked) continue;
    // Someone the SDR already knows is its conversation to follow up, above.
    const known = await prisma.sdrConversation.findUnique({
      where: { agentId_igUserId: { agentId: agent.id, igUserId: contact.igUserId } },
      select: { id: true },
    });
    if (known) continue;

    const offer = await prisma.dmLog.findFirst({
      where: {
        instagramAccountId: agent.instagramAccountId,
        commenterId: contact.igUserId,
        status: "SENT",
        createdAt: { gte: new Date(now.getTime() - 7 * DAY) },
      },
      orderBy: { createdAt: "desc" },
      select: {
        automationId: true,
        createdAt: true,
        automation: { select: { isActive: true, trackedLinks: { select: { slug: true }, orderBy: TRACKED_LINK_ORDER, take: 1 } } },
      },
    });
    const slug = offer?.automation.trackedLinks[0]?.slug;
    if (!offer || !slug || !offer.automation.isActive) continue;
    const hash = hashRecipientId(contact.igUserId);
    const opened = await prisma.linkClick.findFirst({
      where: { automationId: offer.automationId, recipientHash: hash, createdAt: { gte: offer.createdAt } },
      select: { id: true },
    });
    if (opened) continue;

    // The unique key makes this safe against two sweeps at once.
    const created = await prisma.sdrConversation.createMany({
      data: [
        {
          workspaceId: agent.workspaceId,
          agentId: agent.id,
          igUserId: contact.igUserId,
          username: contact.username,
          status: "ACTIVE",
          nudgedAt: now,
        },
      ],
      skipDuplicates: true,
    });
    if (created.count === 0) continue;
    const conversation = await prisma.sdrConversation.findUnique({
      where: { agentId_igUserId: { agentId: agent.id, igUserId: contact.igUserId } },
      select: { id: true },
    });
    if (!conversation) continue;
    await writeSdrReply(conversation.id, "background", undefined, {
      moment: "offer",
      offerLink: buildTrackedUrl(slug, undefined, hash),
    });
    reminded += 1;
  }
  return reminded;
}

/**
 * A comment no campaign answered. If the account's SDR is proactive and the
 * comment shows buying intent, the SDR opens a conversation with the one
 * private reply Instagram allows to it.
 *
 * Never throws: it runs inside the job that delivers campaign DMs.
 */
export async function handleCommentForSdr({
  instagramId,
  workspaceId,
  commentId,
  commentText,
  commenterId,
  commenterName,
}: {
  instagramId: string;
  workspaceId?: string;
  commentId: string;
  commentText: string;
  commenterId: string;
  commenterName?: string | null;
}): Promise<void> {
  try {
    const text = commentText.trim();
    if (!text || commenterId === instagramId) return;
    if (await isAiBlocked(instagramId, commenterId)) return;

    const agent = await prisma.sdrAgent.findFirst({
      where: {
        enabled: true,
        proactive: true,
        instagramAccount: { instagramId, ...(workspaceId ? { workspaceId } : {}) },
      },
    });
    if (!agent || agent.commentRepliesPerDay <= 0) return;

    const marker = `comment:${commentId}`;
    // A comment allows one private reply, ever, from anyone.
    const [seen, usedByCampaign, known] = await Promise.all([
      prisma.sdrMessage.findUnique({ where: { externalId: marker }, select: { id: true } }),
      prisma.dmLog.findFirst({
        where: { commentId, status: { in: ["PENDING", "SENT"] } },
        select: { id: true },
      }),
      prisma.sdrConversation.findUnique({
        where: { agentId_igUserId: { agentId: agent.id, igUserId: commenterId } },
        select: { status: true, lastMessageAt: true },
      }),
    ]);
    if (seen || usedByCampaign) return;
    if (known) {
      // Whoever said no is left alone, and whoever is already being talked
      // to, by the SDR or a person, does not get a second conversation.
      if (known.status === "NOT_INTERESTED") return;
      if (known.status !== "WAITING" && Date.now() - known.lastMessageAt.getTime() < 7 * DAY) return;
    }

    const today = await prisma.sdrMessage.count({
      where: {
        role: "SDR",
        origin: { startsWith: "comment:" },
        status: { in: ["DRAFT", "SENT"] },
        createdAt: { gte: startOfLocalDay(new Date()) },
        conversation: { agentId: agent.id },
      },
    });
    if (today >= agent.commentRepliesPerDay) return;

    if (!(await commentShowsBuyingIntent(agent.workspaceId, agent.businessContext, { id: commentId, text }))) return;

    const conversation = await prisma.sdrConversation.upsert({
      where: { agentId_igUserId: { agentId: agent.id, igUserId: commenterId } },
      create: {
        workspaceId: agent.workspaceId,
        agentId: agent.id,
        igUserId: commenterId,
        username: commenterName ?? null,
        status: "ACTIVE",
      },
      update: { status: "ACTIVE", replies: 0, lastMessageAt: new Date() },
    });
    const stored = await prisma.sdrMessage.createMany({
      data: [{ conversationId: conversation.id, role: "LEAD", text, externalId: marker, origin: marker }],
      skipDuplicates: true,
    });
    if (stored.count === 0) return; // another job got to this comment first
    await writeSdrReply(conversation.id, "background", known?.status, { moment: "comment", commentId });
  } catch (error) {
    console.error("[sdr] could not handle comment", error);
  }
}
