import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import type { AdAccountChoice } from "@/lib/ads/connect";
import { AD_MODES } from "@/lib/ads/execute";
import { loadMetaApp } from "@/lib/meta/app-settings";
import { queueIntegration } from "@/lib/queue/integrations";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** The connected ad accounts, their campaigns (for the automatic mode) and a login waiting for a choice. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  await loadMetaApp();
  const links = await prisma.adAccountLink.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { createdAt: "asc" },
    include: {
      instagramAccount: { select: { username: true } },
      objects: { where: { level: "campaign" }, select: { id: true, name: true, effectiveStatus: true, status: true } },
    },
  });
  const loginId = request.nextUrl.searchParams.get("login");
  const login = loginId
    ? await prisma.adLoginSession.findFirst({
        where: { id: loginId, workspaceId: context.workspaceId, expiresAt: { gt: new Date() } },
      })
    : null;
  return NextResponse.json({
    success: true,
    data: {
      ready: Boolean(process.env.META_APP_ID && process.env.FACEBOOK_APP_SECRET),
      canManage: canManageWorkspace(context.role),
      links: links.map((link) => ({
        id: link.id,
        adAccountId: link.adAccountId,
        name: link.name,
        currency: link.currency,
        instagramAccountId: link.instagramAccountId,
        instagram: link.instagramAccount?.username ?? null,
        mode: link.mode,
        dailySpendCap: link.dailySpendCap,
        maxIncreasePct: link.maxIncreasePct,
        autoCampaignIds: link.autoCampaignIds,
        syncedAt: link.syncedAt?.toISOString() ?? null,
        syncError: link.syncError,
        tokenExpiresAt: link.tokenExpiresAt?.toISOString() ?? null,
        campaigns: link.objects
          .map((object) => ({ id: object.id, name: object.name, status: object.effectiveStatus ?? object.status }))
          .sort((a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") || a.name.localeCompare(b.name)),
      })),
      login: login
        ? {
            id: login.id,
            accounts: ((login.accounts as { list?: AdAccountChoice[] }).list ?? []).map((account) => ({
              ...account,
              connected: links.some((link) => link.adAccountId === account.id),
            })),
          }
        : null,
    },
  });
}

const connect = z.object({
  loginId: z.string(),
  accounts: z.array(z.object({ adAccountId: z.string().regex(/^act_\d+$/), instagramAccountId: z.string().nullable() })).min(1).max(50),
});

/** Connect the ad accounts picked after the login. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const parsed = connect.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  const login = await prisma.adLoginSession.findFirst({
    where: { id: parsed.data.loginId, workspaceId: context.workspaceId, expiresAt: { gt: new Date() } },
  });
  if (!login) return NextResponse.json({ success: false, error: "The Facebook login expired. Connect again." }, { status: 410 });
  const stored = login.accounts as { list?: AdAccountChoice[]; tokenExpiresAt?: string | null };
  const choices = new Map((stored.list ?? []).map((account) => [account.id, account]));
  const instagram = new Set(
    (await prisma.instagramAccount.findMany({ where: { workspaceId: context.workspaceId }, select: { id: true } })).map((account) => account.id),
  );
  for (const pick of parsed.data.accounts) {
    const choice = choices.get(pick.adAccountId);
    if (!choice) continue;
    const instagramAccountId = pick.instagramAccountId && instagram.has(pick.instagramAccountId) ? pick.instagramAccountId : null;
    const data = {
      name: choice.name,
      currency: choice.currency,
      timezone: choice.timezone,
      accessToken: login.accessToken,
      tokenExpiresAt: stored.tokenExpiresAt ? new Date(stored.tokenExpiresAt) : null,
      connectedById: context.userId,
      instagramAccountId,
      syncError: null,
    };
    const link = await prisma.adAccountLink.upsert({
      where: { workspaceId_adAccountId: { workspaceId: context.workspaceId, adAccountId: choice.id } },
      create: { workspaceId: context.workspaceId, adAccountId: choice.id, ...data },
      update: data,
    });
    await queueIntegration({ kind: "ads-sync", linkId: link.id }, `ads_${link.id}_connect_${Date.now()}`);
  }
  await prisma.adLoginSession.delete({ where: { id: login.id } });
  return NextResponse.json({ success: true });
}

const settings = z.object({
  id: z.string(),
  mode: z.enum(AD_MODES).optional(),
  instagramAccountId: z.string().nullable().optional(),
  dailySpendCap: z.number().min(0).max(1e9).nullable().optional(),
  maxIncreasePct: z.number().int().min(1).max(50).optional(),
  autoCampaignIds: z.array(z.string().regex(/^\d+$/)).max(500).optional(),
});

/** How Tessera may act on an ad account. */
export async function PATCH(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const parsed = settings.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  const { id, ...data } = parsed.data;
  const link = await prisma.adAccountLink.findFirst({ where: { id, workspaceId: context.workspaceId }, select: { id: true } });
  if (!link) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  if (data.instagramAccountId) {
    const owned = await prisma.instagramAccount.findFirst({ where: { id: data.instagramAccountId, workspaceId: context.workspaceId } });
    if (!owned) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  }
  await prisma.adAccountLink.update({ where: { id }, data });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  await prisma.adAccountLink.deleteMany({ where: { id, workspaceId: context.workspaceId } });
  return NextResponse.json({ success: true });
}
