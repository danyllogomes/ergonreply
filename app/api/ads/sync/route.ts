import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { syncAdAccount } from "@/lib/ads/sync";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Read an ad account again now. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  const link = await prisma.adAccountLink.findFirst({ where: { id: body.id ?? "", workspaceId: context.workspaceId }, select: { id: true } });
  if (!link) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  try {
    const result = await syncAdAccount(link.id);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "sync failed" }, { status: 502 });
  }
}
