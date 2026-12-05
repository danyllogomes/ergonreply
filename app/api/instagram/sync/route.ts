import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { backfillAccount, isSyncing } from "@/lib/engagement/backfill";
import { getUserInfo, type MetaAuth } from "@/lib/meta/client";
import { decryptToken } from "@/lib/meta/oauth";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The fill-in runs after the answer, in the same function.
export const maxDuration = 300;

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

export interface SyncAccount {
  id: string;
  username: string;
  picture: string | null;
  syncing: boolean;
  syncedAt: string | null;
  /** The last sync stopped early because Meta was limiting the app. */
  limited: boolean;
}

/** The workspace's accounts, their photo, and whether the 30-day fill-in is running. */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { connectedAt: "asc" },
    select: { id: true, username: true, profilePictureUrl: true, syncStartedAt: true, syncedAt: true, syncLimited: true },
  });
  const data: SyncAccount[] = accounts.map((account) => ({
    id: account.id,
    username: account.username,
    picture: account.profilePictureUrl,
    syncing: isSyncing(account),
    syncedAt: account.syncedAt?.toISOString() ?? null,
    limited: account.syncLimited,
  }));
  return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
}

const schema = z.object({
  instagramAccountId: z.string().min(1).optional(),
  /** Only ask Instagram for a new photo link: the stored one stopped loading. */
  picture: z.boolean().optional(),
});

/** Fill in the last 30 days again, or refresh the profile photo. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return fail("unauthorized", 401);
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail("invalid", 400);
  const accounts = await prisma.instagramAccount.findMany({
    where: {
      workspaceId: context.workspaceId,
      provider: "META",
      ...(parsed.data.instagramAccountId ? { id: parsed.data.instagramAccountId } : {}),
    },
  });
  if (!accounts.length) return fail("not-found", 404);

  if (parsed.data.picture) {
    for (const account of accounts) {
      try {
        const auth: MetaAuth = { accessToken: decryptToken(account.accessToken), unifiedLogin: account.metaLogin === "UNIFIED" };
        const profile = await getUserInfo(auth, account.metaLogin === "UNIFIED" ? account.instagramId : undefined);
        await prisma.instagramAccount.update({
          where: { id: account.id },
          data: { profilePictureUrl: profile.profile_picture_url ?? null },
        });
      } catch {
        // Keep the initial letter.
      }
    }
    return NextResponse.json({ success: true });
  }

  if (!canManageWorkspace(context.role)) return fail("forbidden", 403);
  const idle = accounts.filter((account) => !isSyncing(account));
  if (!idle.length) return NextResponse.json({ success: true, data: { started: 0 } });
  // Marked now, so the header shows it at once.
  await prisma.instagramAccount.updateMany({
    where: { id: { in: idle.map((account) => account.id) } },
    data: { syncStartedAt: new Date() },
  });
  after(async () => {
    for (const account of idle) {
      await backfillAccount(account.id).catch((error) => console.error("[sync] fill-in failed:", error));
    }
  });
  return NextResponse.json({ success: true, data: { started: idle.length } });
}
