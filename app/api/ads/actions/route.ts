import { NextRequest, NextResponse } from "next/server";
import { ActionRefused, undoAction } from "@/lib/ads/execute";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** { id }: undo an action made in the last 24 hours. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  try {
    await undoAction(body.id ?? "", context.workspaceId, context.userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    const status = error instanceof ActionRefused ? 409 : 502;
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "failed" }, { status });
  }
}
