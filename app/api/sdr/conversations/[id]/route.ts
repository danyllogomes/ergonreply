import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const schema = z.object({ status: z.enum(["ACTIVE", "PAUSED", "QUALIFIED", "NOT_INTERESTED"]) });

/** Take a conversation over (pause the agent), hand it back, or close it. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  const changed = await prisma.sdrConversation.updateMany({
    where: { id, workspaceId: context.workspaceId },
    data: { status: parsed.data.status },
  });
  if (changed.count === 0) {
    return NextResponse.json({ success: false, error: "not-found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
