import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * Switch the proactive SDR on for every account of the workspace at once.
 * The setting is per account, which is easy to miss with more than one.
 */
export async function POST() {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);

  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId: context.workspaceId },
    select: { id: true },
  });
  for (const account of accounts) {
    await prisma.sdrAgent.upsert({
      where: { instagramAccountId: account.id },
      create: { workspaceId: context.workspaceId, instagramAccountId: account.id, enabled: true, proactive: true },
      update: { enabled: true, proactive: true },
    });
  }
  return NextResponse.json({ success: true, data: { accounts: accounts.length } });
}
