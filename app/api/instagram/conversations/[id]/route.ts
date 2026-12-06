import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { prisma } from "@/lib/db/client";
import { buttonsSent } from "@/lib/inbox/sent-buttons";
import {
  getConversationMessages,
  MetaApiError,
} from "@/lib/instagram/provider";
import { createInstagramContext } from "@/lib/instagram/provider";
import { getSampleMessages, isSampleAccount } from "@/lib/instagram/sample-data";
import { getMessagesMedia, type MessageMediaData } from "@/lib/instagram/message-media";
import { inboxVersion, metaCached } from "@/lib/meta/cache";

export interface ThreadMessage {
  id: string;
  text: string;
  fromMe: boolean;
  fromUsername: string | null;
  createdTime: string | null;
  /** Reels, posts, images, audio, stickers and reactions the message carried. */
  media?: MessageMediaData;
  /** The buttons the SDR sent under it, which Meta does not hand back. */
  quickReplies?: string[];
}

export interface ThreadResponse {
  messages: ThreadMessage[];
}

type RouteProps = { params: Promise<{ id: string }> };

// Message history for a single conversation (20 most recent, chronological).
export async function GET(request: NextRequest, { params }: RouteProps) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const { id: conversationId } = await params;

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

  // A conversation only SDR Reply holds: its own record is the history.
  if (conversationId.startsWith("sdr:")) {
    const stored = await prisma.sdrMessage.findMany({
      where: {
        status: { in: ["RECEIVED", "SENT"] },
        conversation: {
          id: conversationId.slice(4),
          workspaceId,
          agent: { instagramAccountId: account.id },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    const data: ThreadResponse = {
      messages: stored.map((message) => ({
        id: message.id,
        text: message.text,
        fromMe: message.role === "SDR",
        fromUsername: null,
        createdTime: message.createdAt.toISOString(),
      })),
    };
    return NextResponse.json({ success: true, data });
  }

  if (isSampleAccount(account)) {
    const data: ThreadResponse = {
      messages: getSampleMessages(conversationId, account.username),
    };
    return NextResponse.json({ success: true, data });
  }

  try {
    const accessToken = await createInstagramContext(account);
    // Same as the list: read again only after a message came or went.
    const version = await inboxVersion(account.instagramId);
    const raw = await metaCached(`thread:${conversationId}:${version}`, 120, () =>
      getConversationMessages({ context: accessToken, conversationId })
    );

    // What the messages without text carried. Never fails the thread.
    const media =
      accessToken.provider === "META"
        ? await getMessagesMedia(
            accessToken,
            raw.map((m) => ({ id: m.id, text: m.message ?? "", unsupported: m.is_unsupported }))
          ).catch(() => new Map<string, MessageMediaData>())
        : new Map<string, MessageMediaData>();

    // The API returns newest-first; reverse to read top-to-bottom.
    const messages: ThreadMessage[] = raw
      .map((m) => ({
        id: m.id,
        text: m.message ?? "",
        fromMe: m.from?.id === account.instagramId,
        fromUsername: m.from?.username ?? null,
        createdTime: m.created_time ?? null,
        media: media.get(m.id) ?? (m.is_unsupported || !m.message ? { items: [], reactions: [], unsupported: true } : undefined),
      }))
      .reverse();

    // Meta does not return the quick replies a message carried: they are
    // taken from what the SDR recorded when it sent them.
    const mine = messages.filter((m) => m.fromMe && m.text).map((m) => m.text);
    if (mine.length) {
      const withButtons = await prisma.sdrMessage.findMany({
        where: {
          role: "SDR",
          status: "SENT",
          text: { in: mine },
          NOT: { quickReplies: { isEmpty: true } },
          conversation: { agent: { instagramAccountId: account.id } },
        },
        select: { text: true, quickReplies: true },
      });
      const buttons = new Map(withButtons.map((m) => [m.text, m.quickReplies]));
      // And the ones a person sent by hand from the inbox.
      const person = raw.find((m) => m.from?.id && m.from.id !== account.instagramId)?.from?.id;
      if (person) {
        for (const [text, options] of await buttonsSent(account.instagramId, person, mine)) buttons.set(text, options);
      }
      for (const m of messages) {
        if (m.fromMe && buttons.has(m.text)) m.quickReplies = buttons.get(m.text);
      }
    }

    const data: ThreadResponse = { messages };
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[Conversation Messages] Error:", err);
    const message =
      err instanceof MetaApiError ? err.message : "Failed to load messages";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
