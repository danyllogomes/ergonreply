import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const person = { id: true, igUserId: true, username: true, aiBlocked: true, lastSeenAt: true } as const;

/**
 * The people of one account the AI never writes to, and, with `query`, the
 * people of that account whose handle matches, to add to that list.
 */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  const accountId = request.nextUrl.searchParams.get("accountId") ?? "";
  const query = (request.nextUrl.searchParams.get("query") ?? "").trim().replace(/^@/, "");
  const scope = { workspaceId: context.workspaceId, instagramAccountId: accountId };

  const [blocked, matches] = await Promise.all([
    prisma.contact.findMany({ where: { ...scope, aiBlocked: true }, orderBy: { username: "asc" }, take: 500, select: person }),
    query.length >= 2
      ? prisma.contact.findMany({
          where: { ...scope, aiBlocked: false, username: { contains: query, mode: "insensitive" } },
          orderBy: { lastSeenAt: "desc" },
          take: 8,
          select: person,
        })
      : [],
  ]);
  return NextResponse.json({ success: true, data: { blocked, matches } });
}

const saveSchema = z.object({
  contactIds: z.array(z.string().min(1)).min(1).max(200),
  blocked: z.boolean(),
});

/** Put people on the list, or take them off. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("invalid", 400);
  const changed = await prisma.contact.updateMany({
    where: { id: { in: parsed.data.contactIds }, workspaceId: context.workspaceId },
    data: { aiBlocked: parsed.data.blocked },
  });
  return NextResponse.json({ success: true, data: { changed: changed.count } });
}
