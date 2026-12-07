import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { getWorkspaceMembership } from "@/lib/workspace";

export const runtime = "nodejs";

const schema = z.object({ feature: z.enum(["results"]) });

/** Someone wants to buy a feature: the instance administrators are told. */
export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  const kind = `${parsed.data.feature}_interest`;

  // One note a day per person is enough, however many times they click.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.adminNotification.findFirst({
    where: { kind, userId, createdAt: { gte: since } },
    select: { id: true },
  });
  if (!recent) {
    const [user, membership] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      getWorkspaceMembership(userId),
    ]);
    await prisma.adminNotification.create({
      data: {
        kind,
        userId,
        userEmail: user?.email ?? null,
        workspaceId: membership?.workspace.id ?? null,
        workspaceName: membership?.workspace.name ?? null,
      },
    });
  }
  return NextResponse.json({ success: true });
}
