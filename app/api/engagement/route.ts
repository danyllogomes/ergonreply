import { NextRequest, NextResponse } from "next/server";
import { periodFromQuery } from "@/lib/reports/period";
import { getEngagement } from "@/lib/engagement/data";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** Everyone who interacted with the workspace's accounts, ranked, with their stage. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ success: true, data: await getEngagement(context.workspaceId, new Date(), periodFromQuery(request.nextUrl.searchParams)) });
}
