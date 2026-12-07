import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/lib/auth";
import {
  getWorkspaceAccess,
  getWorkspaceMembership,
  listAccessibleWorkspaces,
  WORKSPACE_COOKIE,
} from "@/lib/workspace";

export const runtime = "nodejs";

const switchSchema = z.object({ workspaceId: z.string().min(1) });

/** The workspaces the signed-in person can switch to, and the current one. */
export async function GET() {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const [workspaces, current] = await Promise.all([
    listAccessibleWorkspaces(userId),
    getWorkspaceMembership(userId),
  ]);
  return NextResponse.json({
    success: true,
    data: { workspaces, currentWorkspaceId: current?.workspace.id ?? null },
  });
}

/** Switches to another workspace the person may open. */
export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const parsed = switchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  if (!(await getWorkspaceAccess(userId, parsed.data.workspaceId))) {
    return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(WORKSPACE_COOKIE, parsed.data.workspaceId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}
