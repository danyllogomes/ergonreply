import { NextRequest, NextResponse } from "next/server";
import { learningsFor } from "@/lib/leads/learnings";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** What works in the account: groups of leads that do much better or worse than the rest. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const days = Math.min(365, Math.max(14, Number(params.get("days")) || 90));
  const data = await learningsFor({
    workspaceId: context.workspaceId,
    instagramAccountId: params.get("instagramAccountId") || null,
    days,
  });
  return NextResponse.json({ success: true, data });
}
