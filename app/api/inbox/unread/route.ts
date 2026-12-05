import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { markRead, unreadPeople } from "@/lib/inbox/unread";

export const runtime = "nodejs";

const unauthorized = () => NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

/** How many conversations have a message nobody opened yet: the mark in the menu. */
export async function GET() {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) return unauthorized();
  return NextResponse.json({ success: true, data: { count: (await unreadPeople(workspaceId)).length } });
}

const body = z.object({ instagramAccountId: z.string().min(1), igUserId: z.string().min(1) });

/** A conversation was opened. */
export async function POST(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) return unauthorized();
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  await markRead(workspaceId, parsed.data.instagramAccountId, parsed.data.igUserId);
  return NextResponse.json({ success: true });
}
