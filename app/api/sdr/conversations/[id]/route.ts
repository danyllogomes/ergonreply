import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { aiErrorCode } from "@/lib/sdr/errors";
import { writeSdrReply } from "@/lib/sdr/handle";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const maxDuration = 60;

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
  const current = await prisma.sdrConversation.findFirst({
    where: { id, workspaceId: context.workspaceId },
    select: { status: true },
  });
  if (!current) {
    return NextResponse.json({ success: false, error: "not-found" }, { status: 404 });
  }
  await prisma.sdrConversation.update({ where: { id }, data: { status: parsed.data.status } });

  // A person started the SDR on a waiting lead: write its first reply now.
  if (parsed.data.status === "ACTIVE" && current.status === "WAITING") {
    try {
      await writeSdrReply(id, "interactive");
    } catch (error) {
      await prisma.sdrConversation.update({ where: { id }, data: { status: "WAITING" } });
      const { code, status } = aiErrorCode(error);
      if (code === "unavailable") console.error("[sdr] start failed:", error);
      return NextResponse.json({ success: false, error: code }, { status });
    }
  }
  return NextResponse.json({ success: true });
}
