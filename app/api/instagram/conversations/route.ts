import { after, NextRequest, NextResponse } from "next/server";
import { refreshPhotos, storedPhotos } from "@/lib/instagram/contact-photos";
import { bumpInboxVersion, inboxVersion, metaCached } from "@/lib/meta/cache";
import { rememberButtons } from "@/lib/inbox/sent-buttons";
import { getRedisConnection } from "@/lib/queue/client";
import type { MetaAuth } from "@/lib/meta/client";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { prisma } from "@/lib/db/client";
import { unreadPeople } from "@/lib/inbox/unread";
import {
  getConversations,
  sendDirectMessage,
  MetaApiError,
} from "@/lib/instagram/provider";
import { createInstagramContext } from "@/lib/instagram/provider";
import {
  getSampleConversations,
  isSampleAccount,
  SAMPLE_SEND_ERROR,
} from "@/lib/instagram/sample-data";

export interface ConversationListItem {
  id: string;
  detailsUnavailable?: boolean;
  contact: { id: string; username: string | null; picture?: string | null };
  updatedTime: string | null;
  lastMessage: {
    text: string;
    fromMe: boolean;
    createdTime: string | null;
    /** What a message with no text carried: "reel", "post", "image"... */
    kind?: string | null;
  } | null;
  /** They wrote after anyone on the team last opened the conversation. */
  unread?: boolean;
  /** Where SDR Reply stands with this person, when it knows them. */
  sdr?: { id: string; status: string } | null;
}

/**
 * Mark the conversations SDR Reply is part of, and add the ones it holds that
 * Instagram's list did not return, so every lead is reachable from the inbox.
 */
async function withSdr(
  accountId: string,
  conversations: ConversationListItem[]
): Promise<ConversationListItem[]> {
  const talks = await prisma.sdrConversation.findMany({
    where: { agent: { instagramAccountId: accountId } },
    orderBy: { lastMessageAt: "desc" },
    take: 300,
    include: {
      messages: {
        where: { status: { not: "DISCARDED" } },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: { role: true, text: true, status: true, createdAt: true },
      },
    },
  });
  if (talks.length === 0) return conversations;

  const byLead = new Map(talks.map((talk) => [talk.igUserId, talk]));
  const state = (talk: (typeof talks)[number]) => ({
    id: talk.id,
    status: talk.status,
  });
  const seen = new Set<string>();
  const merged = conversations.map((conversation) => {
    const talk = byLead.get(conversation.contact.id);
    if (!talk) return conversation;
    seen.add(talk.igUserId);
    return { ...conversation, sdr: state(talk) };
  });
  for (const talk of talks) {
    if (seen.has(talk.igUserId)) continue;
    const last = talk.messages.find(
      (message) => message.status === "SENT" || message.status === "RECEIVED"
    );
    merged.push({
      id: `sdr:${talk.id}`,
      contact: { id: talk.igUserId, username: talk.username },
      updatedTime: talk.lastMessageAt.toISOString(),
      lastMessage: last
        ? {
            text: last.text,
            fromMe: last.role === "SDR",
            createdTime: last.createdAt.toISOString(),
          }
        : null,
      sdr: state(talk),
    });
  }
  return merged.sort((a, b) =>
    (b.updatedTime ?? "").localeCompare(a.updatedTime ?? "")
  );
}

export interface ConversationsResponse {
  conversations: ConversationListItem[];
  account: { id: string; username: string; instagramId: string };
}

// List the account's DM conversations for the inbox.
export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const account = await getWorkspaceInstagramAccount(
    workspaceId,
    request.nextUrl.searchParams.get("instagramAccountId")
  );
  if (!account) {
    return NextResponse.json(
      { success: false, error: "Instagram account not connected." },
      { status: 400 }
    );
  }

  if (isSampleAccount(account)) {
    const data: ConversationsResponse = {
      conversations: await withSdr(account.id, getSampleConversations()),
      account: {
        id: account.id,
        username: account.username,
        instagramId: account.instagramId,
      },
    };
    return NextResponse.json({ success: true, data });
  }

  try {
    const accessToken = await createInstagramContext(account);
    // Asked of Meta again only when a message came or went (the webhook moves
    // the version), or after two minutes in case a webhook was missed.
    const version = await inboxVersion(account.instagramId);
    // The last list that did load is kept for a day: when Meta is slow or
    // refuses, the inbox shows it instead of an error.
    const lastKey = `meta-cache:conversations-last:${account.instagramId}`;
    const raw = await metaCached(`conversations:${account.instagramId}:${version}`, 120, async () => {
      const fresh = await getConversations({ context: accessToken, igUserId: account.instagramId });
      await getRedisConnection().set(lastKey, JSON.stringify(fresh), "EX", 86_400).catch(() => undefined);
      return fresh;
    }).catch(async (error) => {
      const last = await getRedisConnection().get(lastKey).catch(() => null);
      if (!last) throw error;
      console.warn("[Conversations] Meta did not answer; showing the last list that loaded.");
      return JSON.parse(last) as Awaited<ReturnType<typeof getConversations>>;
    });

    const conversations: ConversationListItem[] = raw.map((c) => {
      const participants = c.participants?.data ?? [];
      const contact =
        participants.find((p) => p.id !== account.instagramId) ?? null;
      const last = c.messages?.data?.[0] ?? null;

      return {
        id: c.id,
        detailsUnavailable: c.detailsUnavailable,
        contact: {
          id: contact?.id ?? "",
          username: contact?.username ?? null,
        },
        updatedTime: c.updated_time ?? null,
        lastMessage: last
          ? {
              text: last.message ?? "",
              fromMe: last.from?.id === account.instagramId,
              createdTime: last.created_time ?? null,
            }
          : null,
      };
    });

    // Photos and what a text-less last message carried, from what is stored.
    const ids = conversations.map((conversation) => conversation.contact.id);
    const lastIds = raw.map((c) => c.messages?.data?.[0]?.id).filter((id): id is string => Boolean(id));
    const [photos, unread, kinds] = await Promise.all([
      storedPhotos(account.id, ids),
      unreadPeople(workspaceId, account.id).then((rows) => new Set(rows.map((row) => row.igUserId))),
      lastIds.length
        ? prisma.contactEvent.findMany({ where: { externalId: { in: lastIds }, attachment: { not: null } }, select: { externalId: true, attachment: true } })
        : Promise.resolve([]),
    ]);
    const kindOf = new Map(kinds.map((row) => [row.externalId, row.attachment]));
    raw.forEach((c, index) => {
      const item = conversations[index];
      item.contact.picture = photos.get(item.contact.id)?.profilePic ?? null;
      item.unread = unread.has(item.contact.id);
      const lastId = c.messages?.data?.[0]?.id;
      if (item.lastMessage && !item.lastMessage.text) item.lastMessage.kind = (lastId && kindOf.get(lastId)) || "shared";
    });
    if (accessToken.provider === "META") {
      const people = conversations.map((conversation) => ({ igUserId: conversation.contact.id, username: conversation.contact.username }));
      after(() => refreshPhotos(account, accessToken as MetaAuth, people).catch(() => undefined));
    }

    const data: ConversationsResponse = {
      conversations: await withSdr(account.id, conversations),
      account: {
        id: account.id,
        username: account.username,
        instagramId: account.instagramId,
      },
    };
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[Conversations] Error:", err);
    const message =
      err instanceof MetaApiError
        ? err.message
        : "Failed to load conversations";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

// Send a direct message reply.
export async function POST(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: {
    instagramAccountId?: string;
    recipientId?: string;
    text?: string;
    /** Tap-to-answer buttons under the message (Instagram quick replies). */
    quickReplies?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body" },
      { status: 400 }
    );
  }

  const text = body.text?.trim();
  if (!body.recipientId || !text) {
    return NextResponse.json(
      { success: false, error: "A recipient and message are required." },
      { status: 400 }
    );
  }

  const quickReplies = Array.isArray(body.quickReplies)
    ? [...new Set(body.quickReplies.filter((o): o is string => typeof o === "string").map((o) => o.trim().slice(0, 20)).filter(Boolean))].slice(0, 13)
    : [];

  const account = await getWorkspaceInstagramAccount(
    workspaceId,
    body.instagramAccountId ?? null
  );
  if (!account) {
    return NextResponse.json(
      { success: false, error: "Instagram account not connected." },
      { status: 400 }
    );
  }

  if (isSampleAccount(account)) {
    return NextResponse.json(
      { success: false, error: SAMPLE_SEND_ERROR },
      { status: 400 }
    );
  }

  try {
    const accessToken = await createInstagramContext(account);
    const result = await sendDirectMessage({
      context: accessToken,
      instagramAccountId: account.instagramId,
      userId: body.recipientId,
      message: text,
      quickReplies,
    });
    await rememberButtons(account.instagramId, body.recipientId, text, quickReplies);
    await bumpInboxVersion(account.instagramId);
    // A person answered by hand: the SDR steps back from this conversation
    // and keeps the reply in its history, in case it is handed back later.
    const talk = await prisma.sdrConversation.findFirst({
      where: {
        igUserId: body.recipientId,
        agent: { instagramAccountId: account.id },
      },
      select: { id: true, status: true },
    });
    if (talk) {
      await prisma.$transaction([
        prisma.sdrMessage.create({
          data: {
            conversationId: talk.id,
            role: "SDR",
            text: text.slice(0, 900),
            quickReplies,
            status: "SENT",
          },
        }),
        prisma.sdrConversation.update({
          where: { id: talk.id },
          data: {
            lastMessageAt: new Date(),
            ...(talk.status === "PAUSED" ? {} : { status: "PAUSED" }),
          },
        }),
      ]);
    }
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error("[Conversations] Send error:", err);
    // Surface Meta's own message — the common case is the 24-hour messaging
    // window having closed, which the user needs to see explicitly.
    const message =
      err instanceof MetaApiError ? err.message : "Failed to send message";
    return NextResponse.json(
      { success: false, error: message },
      { status: 502 }
    );
  }
}
