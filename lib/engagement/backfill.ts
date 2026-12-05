import { prisma } from "@/lib/db/client";
import { decryptToken } from "@/lib/meta/oauth";
import {
  getAllUserMedia,
  getConversationMessages,
  listConversationIdsSince,
  getRecentMediaComments,
  getUserInfo,
  type MetaAuth,
} from "@/lib/meta/client";
import { createInstagramContext } from "@/lib/instagram/provider";
import { ensureFollowerHistory } from "@/lib/reports/follower-history";
import { classifyPendingContacts } from "@/lib/engagement/intent";

/** How far back a freshly connected account is filled in. */
export const BACKFILL_DAYS = 30;

export interface BackfillResult {
  /** Stopped early: Meta was limiting the app's calls. */
  limited?: boolean;
  posts: number;
  comments: number;
  conversations: number;
  messages: number;
  contacts: number;
  followerDays: number | null;
  /** What could not be read; the rest is still saved. */
  problems: string[];
}

interface Interaction {
  igUserId: string;
  username?: string | null;
  kind: "comment" | "message";
  externalId: string;
  text?: string | null;
  mediaId?: string | null;
  attachment?: string | null;
  at: Date;
}

function reason(error: unknown) {
  return error instanceof Error ? error.message.slice(0, 200) : String(error);
}

/** Meta is holding back the app's calls: asking more only keeps it there. */
export function isRateLimited(error: unknown): boolean {
  return /\(#4\)|\(#17\)|\(#32\)|\(#613\)|request limit/i.test(reason(error));
}

/**
 * Save past interactions as contacts and contact events, dated when they
 * happened. Safe to run twice: an event already stored is skipped, and a
 * contact's counts only grow by what was actually added.
 */
async function store(
  account: { id: string; workspaceId: string; instagramId: string },
  items: Interaction[],
): Promise<number> {
  const byUser = new Map<string, Interaction[]>();
  for (const item of items) {
    // The account's own replies and messages are not a contact.
    if (!item.igUserId || item.igUserId === account.instagramId) continue;
    const list = byUser.get(item.igUserId) ?? [];
    list.push(item);
    byUser.set(item.igUserId, list);
  }

  for (const [igUserId, list] of byUser) {
    const times = list.map((item) => item.at.getTime());
    const first = new Date(Math.min(...times));
    const last = new Date(Math.max(...times));
    const username = list.find((item) => item.username)?.username ?? null;
    const contact = await prisma.contact.upsert({
      where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId } },
      create: {
        workspaceId: account.workspaceId,
        instagramAccountId: account.id,
        igUserId,
        username,
        firstSeenAt: first,
        lastSeenAt: last,
      },
      update: username ? { username } : {},
      select: { id: true, firstSeenAt: true, lastSeenAt: true },
    });
    const existing = await prisma.contactEvent.findMany({
      where: { contactId: contact.id, externalId: { in: list.map((item) => item.externalId) } },
      select: { kind: true, externalId: true },
    });
    const known = new Set(existing.map((event) => `${event.kind}:${event.externalId}`));
    const fresh = list.filter((item) => !known.has(`${item.kind}:${item.externalId}`));
    if (!fresh.length) continue;
    await prisma.contactEvent.createMany({
      data: fresh.map((item) => ({
        contactId: contact.id,
        kind: item.kind,
        externalId: item.externalId,
        text: item.text?.trim().slice(0, 500) || null,
        mediaId: item.mediaId ?? null,
        attachment: item.attachment ?? null,
        createdAt: item.at,
      })),
      skipDuplicates: true,
    });
    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        comments: { increment: fresh.filter((item) => item.kind === "comment").length },
        messages: { increment: fresh.filter((item) => item.kind === "message").length },
        firstSeenAt: first < contact.firstSeenAt ? first : contact.firstSeenAt,
        lastSeenAt: last > contact.lastSeenAt ? last : contact.lastSeenAt,
      },
    });
  }
  return byUser.size;
}

/**
 * Fill in the last 30 days of an account: comments on its posts, its direct
 * messages, and the follower history. Instagram only keeps about this much
 * reachable, and webhooks only deliver what happens after connecting, so
 * without this a new account starts empty.
 */
export async function backfillAccount(instagramAccountId: string): Promise<BackfillResult> {
  await prisma.instagramAccount.update({ where: { id: instagramAccountId }, data: { syncStartedAt: new Date() } });
  let limited = false;
  try {
    const result = await fillIn(instagramAccountId);
    limited = Boolean(result.limited);
    return result;
  } finally {
    await prisma.instagramAccount
      .update({ where: { id: instagramAccountId }, data: { syncedAt: new Date(), syncLimited: limited } })
      .catch(() => {});
  }
}

/** Whether an account's fill-in is running. One left unfinished for 15 minutes was cut off. */
export function isSyncing(account: { syncStartedAt: Date | null; syncedAt: Date | null }, now = Date.now()): boolean {
  const started = account.syncStartedAt?.getTime();
  if (!started || now - started > 15 * 60_000) return false;
  return !account.syncedAt || account.syncedAt.getTime() < started;
}

async function fillIn(instagramAccountId: string): Promise<BackfillResult> {
  const account = await prisma.instagramAccount.findUniqueOrThrow({
    where: { id: instagramAccountId },
  });
  const result: BackfillResult = {
    posts: 0,
    comments: 0,
    conversations: 0,
    messages: 0,
    contacts: 0,
    followerDays: null,
    problems: [],
  };
  if (account.provider !== "META" || !account.accessToken) {
    result.problems.push("Only accounts connected through Meta can be filled in.");
    return result;
  }

  const auth: MetaAuth = {
    accessToken: decryptToken(account.accessToken),
    unifiedLogin: account.metaLogin === "UNIFIED",
  };
  const igUserId = account.metaLogin === "UNIFIED" ? account.instagramId : undefined;
  const since = Date.now() - BACKFILL_DAYS * 86_400_000;
  const items: Interaction[] = [];

  // A fresh profile photo link: Instagram's expire after some days.
  try {
    const profile = await getUserInfo(auth, igUserId);
    if (profile.profile_picture_url) {
      await prisma.instagramAccount.update({ where: { id: account.id }, data: { profilePictureUrl: profile.profile_picture_url } });
    }
  } catch {
    // Not worth stopping the fill-in for.
  }

  // Comments. A comment from the last 30 days can sit on an older post, so
  // read every post that still gets comments, not only the recent ones.
  try {
    const media = await getAllUserMedia(auth, 200, igUserId);
    for (const post of media) {
      if (!post.comments_count) continue;
      try {
        const comments = await getRecentMediaComments(auth, post.id, since, 2000);
        if (comments.length) result.posts++;
        for (const comment of comments) {
          if (!comment.from?.id) continue;
          items.push({
            igUserId: comment.from.id,
            username: comment.from.username,
            kind: "comment",
            externalId: comment.id,
            text: comment.text,
            mediaId: post.id,
            at: new Date(comment.timestamp),
          });
          result.comments++;
        }
      } catch (error) {
        result.problems.push(`Comments on post ${post.id}: ${reason(error)}`);
        if (isRateLimited(error)) {
          result.limited = true;
          break;
        }
      }
    }
  } catch (error) {
    result.problems.push(`Posts: ${reason(error)}`);
  }

  // Direct messages: every conversation active in the window, and the last
  // 20 messages of each (all Meta returns with content).
  try {
    const conversations = await listConversationIdsSince(auth, account.instagramId, since);
    for (const conversation of conversations) {
      if (result.limited) break;
      try {
        const messages = await getConversationMessages(auth, conversation.id);
        let counted = false;
        for (const message of messages) {
          const at = message.created_time ? new Date(message.created_time) : null;
          if (!at || at.getTime() < since || !message.from?.id) continue;
          if (message.from.id === account.instagramId) continue;
          items.push({
            igUserId: message.from.id,
            username: message.from.username,
            kind: "message",
            externalId: message.id,
            text: message.message,
            // No text: something shared (a reel, a post...); read later.
            attachment: message.message?.trim() ? null : "unsupported",
            at,
          });
          result.messages++;
          counted = true;
        }
        if (counted) result.conversations++;
      } catch (error) {
        result.problems.push(`Conversation ${conversation.id}: ${reason(error)}`);
        if (isRateLimited(error)) result.limited = true;
      }
    }
  } catch (error) {
    result.problems.push(`Direct messages: ${reason(error)}`);
    if (isRateLimited(error)) result.limited = true;
  }

  result.contacts = await store(account, items);

  try {
    const context = await createInstagramContext(account);
    await ensureFollowerHistory(account, context);
    result.followerDays = await prisma.followerSnapshot.count({
      where: { instagramAccountId: account.id },
    });
  } catch (error) {
    result.problems.push(`Followers: ${reason(error)}`);
  }

  // Read what each new contact's conversation is about.
  await classifyPendingContacts(200, account.id).catch(() => 0);

  await prisma.operationalEvent
    .create({
      data: {
        source: "SYSTEM",
        level: result.problems.length ? "WARNING" : "INFO",
        workspaceId: account.workspaceId,
        message: `History filled in for @${account.username}: ${result.comments} comments, ${result.messages} messages, ${result.contacts} contacts`,
        payload: { ...result },
      },
    })
    .catch(() => {});

  return result;
}
