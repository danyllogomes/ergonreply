import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

async function account(workspaceId: string, instagramAccountId: string) {
  return prisma.instagramAccount.findFirst({
    where: { id: instagramAccountId, workspaceId },
    select: { id: true },
  });
}

/** Whether a person of an account is marked as a friend. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  const instagramAccountId = request.nextUrl.searchParams.get("instagramAccountId") ?? "";
  const igUserId = request.nextUrl.searchParams.get("igUserId") ?? "";
  if (!(await account(context.workspaceId, instagramAccountId))) return fail("not_found", 404);
  const contact = await prisma.contact.findUnique({
    where: { instagramAccountId_igUserId: { instagramAccountId, igUserId } },
    select: { aiBlocked: true, intent: true, intentNote: true },
  });
  return NextResponse.json({
    success: true,
    data: { friend: contact?.aiBlocked ?? false, intent: contact?.intent ?? null, intentNote: contact?.intentNote ?? null },
  });
}

const schema = z.object({
  instagramAccountId: z.string().min(1),
  igUserId: z.string().min(1).max(64),
  username: z.string().max(64).nullish(),
  friend: z.boolean(),
});

/**
 * Mark a person as a friend, or not. A friend is never written to by the SDR
 * (on its own or when started) and is left out of the leads in Engagement.
 * Campaigns that answer a keyword still answer them.
 */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("invalid", 400);
  const { instagramAccountId, igUserId, username, friend } = parsed.data;
  if (!(await account(context.workspaceId, instagramAccountId))) return fail("not_found", 404);

  await prisma.contact.upsert({
    where: { instagramAccountId_igUserId: { instagramAccountId, igUserId } },
    create: { workspaceId: context.workspaceId, instagramAccountId, igUserId, username: username ?? null, aiBlocked: friend },
    update: { aiBlocked: friend },
  });
  // A conversation the SDR is holding stops with it.
  if (friend) {
    await prisma.sdrConversation.updateMany({
      where: { workspaceId: context.workspaceId, igUserId, status: { in: ["ACTIVE", "WAITING"] }, agent: { instagramAccountId } },
      data: { status: "PAUSED" },
    });
  }
  return NextResponse.json({ success: true, data: { friend } });
}
