import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { prisma } from "@/lib/db/client";
import {
  getConversationMessages,
  MetaApiError,
} from "@/lib/instagram/provider";
import { createInstagramContext } from "@/lib/instagram/provider";
import { getSampleMessages, isSampleAccount } from "@/lib/instagram/sample-data";

export interface ThreadMessage {
  id: string;
  text: string;
  fromMe: boolean;
  fromUsername: string | null;
  createdTime: string | null;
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
    const raw = await getConversationMessages({
      context: accessToken,
      conversationId: conversationId,
    });

    // The API returns newest-first; reverse to read top-to-bottom.
    const messages: ThreadMessage[] = raw
      .map((m) => ({
        id: m.id,
        text: m.message ?? "",
        fromMe: m.from?.id === account.instagramId,
        fromUsername: m.from?.username ?? null,
        createdTime: m.created_time ?? null,
      }))
      .reverse();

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
