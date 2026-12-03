import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { deliverSdrMessage } from "@/lib/sdr/handle";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const schema = z.object({
  action: z.enum(["send", "discard"]),
  text: z.string().trim().min(1).max(900).optional(),
});

/** Approve (optionally after editing) or discard a reply the agent drafted. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }

  const message = await prisma.sdrMessage.findFirst({
    where: {
      id,
      role: "SDR",
      status: { in: ["DRAFT", "FAILED"] },
      conversation: { workspaceId: context.workspaceId },
    },
    select: { id: true },
  });
  if (!message) {
    return NextResponse.json({ success: false, error: "not-found" }, { status: 404 });
  }

  if (parsed.data.action === "discard") {
    await prisma.sdrMessage.update({ where: { id }, data: { status: "DISCARDED" } });
    return NextResponse.json({ success: true });
  }

  if (parsed.data.text) {
    await prisma.sdrMessage.update({ where: { id }, data: { text: parsed.data.text } });
  }
  const problem = await deliverSdrMessage(id);
  if (problem) {
    return NextResponse.json({ success: false, error: "send-failed", detail: problem }, { status: 502 });
  }
  return NextResponse.json({ success: true });
}
