import { prisma } from "@/lib/db/client";
import { createInstagramContext, hasInstagramCredentials } from "@/lib/instagram/provider";
import { isSampleAccount } from "@/lib/instagram/sample-data";
import * as meta from "@/lib/meta/client";
import { hashRecipientId } from "@/lib/tracking/server";

/**
 * What an account already knows about a lead before the SDR answers.
 *
 * Instagram does not let a business read a person's bio, posts or interests.
 * What it does have is everything that person did with the account: what
 * they commented, which offers they asked for, which links they opened. That
 * says more about what they want than a profile would.
 */

export interface LeadFacts {
  name: string | null;
  username: string | null;
  followers: number | null;
  follows: boolean | null;
  verified: boolean | null;
  firstSeenAt: Date | null;
  comments: number;
  messages: number;
  /** What they commented lately, newest first. */
  recentComments: Array<{ text: string; at: Date }>;
  /** Offers a campaign sent them. */
  offers: Array<{ campaign: string; goal: string | null; said: string; at: Date; opened: boolean }>;
  /** Links they opened. */
  clicks: Array<{ campaign: string; label: string | null; url: string; at: Date }>;
}

const DAY = 24 * 60 * 60 * 1000;

function ago(date: Date, now: Date): string {
  const days = Math.floor((now.getTime() - date.getTime()) / DAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

const clip = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

/** The notes handed to the agent. Empty when nothing is known. */
export function formatBrief(facts: LeadFacts, now: Date): string {
  const lines: string[] = [];

  const who = [
    facts.name ? `name ${clip(facts.name, 60)}` : null,
    facts.username ? `@${facts.username}` : null,
    facts.followers !== null ? `${facts.followers} followers` : null,
    facts.verified ? "verified account" : null,
    facts.follows === true ? "follows the business" : facts.follows === false ? "does not follow the business" : null,
  ].filter(Boolean);
  if (who.length) lines.push(`Profile: ${who.join(", ")}.`);

  if (facts.firstSeenAt && (facts.comments > 0 || facts.messages > 1)) {
    lines.push(
      `History: first seen ${ago(facts.firstSeenAt, now)}; ${facts.comments} comment${facts.comments === 1 ? "" : "s"} and ${facts.messages} direct message${facts.messages === 1 ? "" : "s"} so far.`,
    );
  }
  for (const offer of facts.offers.slice(0, 4)) {
    lines.push(
      `Asked for the offer "${clip(offer.campaign, 80)}"${offer.goal ? ` (${clip(offer.goal, 120)})` : ""} ${ago(offer.at, now)} by writing "${clip(offer.said, 120)}". ${
        offer.opened ? "Opened its link." : "Received it and has not opened the link."
      }`,
    );
  }
  for (const click of facts.clicks.slice(0, 4)) {
    lines.push(
      `Opened the link "${clip(click.label || click.url, 80)}" of "${clip(click.campaign, 80)}" ${ago(click.at, now)}.`,
    );
  }
  const comments = facts.recentComments.slice(0, 5);
  if (comments.length) {
    lines.push("Recent comments on the business's posts:");
    for (const comment of comments) lines.push(`- ${ago(comment.at, now)}: "${clip(comment.text, 160)}"`);
  }
  return lines.join("\n");
}

/** Gather what the account knows about one person. */
export async function loadLeadFacts({
  account,
  igUserId,
  reference,
}: {
  account: Parameters<typeof createInstagramContext>[0] & { id: string };
  igUserId: string;
  reference: string;
}): Promise<LeadFacts> {
  const hash = hashRecipientId(igUserId);
  const [contact, logs, clicks] = await Promise.all([
    prisma.contact.findUnique({
      where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId } },
      include: {
        events: {
          where: { kind: "comment", text: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { text: true, createdAt: true },
        },
      },
    }),
    prisma.dmLog.findMany({
      where: { instagramAccountId: account.id, commenterId: igUserId, status: "SENT" },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { automationId: true, commentText: true, createdAt: true, automation: { select: { name: true, goal: true } } },
    }),
    prisma.linkClick.findMany({
      where: { instagramAccountId: account.id, recipientHash: hash },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        automationId: true,
        createdAt: true,
        automation: { select: { name: true } },
        trackedLink: { select: { id: true, label: true, destinationUrl: true } },
      },
    }),
  ]);

  // The same link opened five times is one fact.
  const seen = new Set<string>();
  const distinctClicks = clicks.filter((click) => !seen.has(click.trackedLink.id) && seen.add(click.trackedLink.id));

  let profile: Awaited<ReturnType<typeof meta.getUserProfile>> = null;
  try {
    if (!isSampleAccount(account) && hasInstagramCredentials(account)) {
      const context = await createInstagramContext(account, reference);
      if (context.provider === "META") profile = await meta.getUserProfile(context, igUserId);
    }
  } catch {
    // The profile is a nicety: a brief without it is still a brief.
  }

  return {
    name: profile?.name ?? null,
    username: profile?.username ?? contact?.username ?? null,
    followers: profile?.followers ?? null,
    follows: profile?.follows ?? null,
    verified: profile?.verified ?? null,
    firstSeenAt: contact?.firstSeenAt ?? null,
    comments: contact?.comments ?? 0,
    messages: contact?.messages ?? 0,
    recentComments: (contact?.events ?? []).map((event) => ({ text: event.text ?? "", at: event.createdAt })),
    offers: logs.map((log) => ({
      campaign: log.automation.name,
      goal: log.automation.goal,
      said: log.commentText,
      at: log.createdAt,
      opened: clicks.some((click) => click.automationId === log.automationId && click.createdAt >= log.createdAt),
    })),
    clicks: distinctClicks.map((click) => ({
      campaign: click.automation.name,
      label: click.trackedLink.label,
      url: click.trackedLink.destinationUrl,
      at: click.createdAt,
    })),
  };
}

/** How long a brief is good for before the lead's activity is read again. */
const FRESH_FOR_MS = 6 * 60 * 60 * 1000;

/**
 * The brief of one SDR conversation, read again when it has gone stale.
 * Never throws: the SDR answers without notes rather than not at all.
 */
export async function conversationBrief(conversationId: string, now = new Date()): Promise<string> {
  try {
    const conversation = await prisma.sdrConversation.findUnique({
      where: { id: conversationId },
      include: { agent: { include: { instagramAccount: true } } },
    });
    if (!conversation) return "";
    if (conversation.briefAt && now.getTime() - conversation.briefAt.getTime() < FRESH_FOR_MS) {
      return conversation.brief ?? "";
    }
    const facts = await loadLeadFacts({
      account: conversation.agent.instagramAccount,
      igUserId: conversation.igUserId,
      reference: `sdr-brief:${conversation.id}`,
    });
    const brief = formatBrief(facts, now);
    await prisma.sdrConversation.update({
      where: { id: conversation.id },
      data: {
        brief,
        briefAt: now,
        ...(facts.username && !conversation.username ? { username: facts.username } : {}),
      },
    });
    return brief;
  } catch (error) {
    console.error("[sdr] could not build the lead brief", error);
    return "";
  }
}
