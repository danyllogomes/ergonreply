import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { ActionRefused, applyRecommendation } from "@/lib/ads/execute";
import { closeRecommendation } from "@/lib/ads/recommend";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** { id, decision: "apply" | "dismiss" } */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { id?: string; decision?: string };
  const recommendation = await prisma.adRecommendation.findFirst({
    where: { id: body.id ?? "", link: { workspaceId: context.workspaceId } },
    select: { id: true },
  });
  if (!recommendation) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  if (body.decision === "dismiss") {
    await closeRecommendation(recommendation.id, "DISMISSED");
    return NextResponse.json({ success: true });
  }
  if (body.decision !== "apply") return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  try {
    const action = await applyRecommendation(recommendation.id, context.workspaceId, context.userId);
    if (action.status !== "DONE") return NextResponse.json({ success: false, error: action.error ?? "Meta refused" }, { status: 502 });
    return NextResponse.json({ success: true, data: { actionId: action.id } });
  } catch (error) {
    const status = error instanceof ActionRefused ? 409 : 502;
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "failed" }, { status });
  }
}
