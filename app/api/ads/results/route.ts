import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { adsResults } from "@/lib/ads/results";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/**
 * The ads screen: results per ad and campaign, the open recommendations and
 * the actions of the last days.
 */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const instagramAccountId = params.get("instagramAccountId") || null;
  const days = Math.min(90, Math.max(1, Number(params.get("days")) || 30));
  const results = await adsResults({ workspaceId: context.workspaceId, instagramAccountId, days });
  const links = await prisma.adAccountLink.findMany({
    where: { workspaceId: context.workspaceId, ...(instagramAccountId ? { instagramAccountId } : {}) },
    select: { id: true, name: true, adAccountId: true, mode: true, syncedAt: true, syncError: true, currency: true },
  });
  const linkIds = links.map((link) => link.id);
  const [recommendations, actions] = await Promise.all([
    prisma.adRecommendation.findMany({ where: { linkId: { in: linkIds }, status: "OPEN" }, orderBy: { createdAt: "desc" } }),
    prisma.adAction.findMany({
      where: { linkId: { in: linkIds }, createdAt: { gte: new Date(Date.now() - 14 * 86_400_000) } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  const names = new Map(
    (
      await prisma.adObject.findMany({
        where: { id: { in: recommendations.map((item) => item.objectId) } },
        select: { id: true, name: true, linkId: true },
      })
    ).map((object) => [object.id, object]),
  );
  const modeOf = new Map(links.map((link) => [link.id, link.mode]));
  return NextResponse.json({
    success: true,
    data: {
      ...results,
      canManage: canManageWorkspace(context.role),
      links: links.map((link) => ({ ...link, syncedAt: link.syncedAt?.toISOString() ?? null })),
      recommendations: recommendations.map((item) => ({
        id: item.id,
        linkId: item.linkId,
        mode: modeOf.get(item.linkId) ?? "RECOMMEND",
        objectId: item.objectId,
        name: names.get(item.objectId)?.name ?? item.objectId,
        level: item.level,
        kind: item.kind,
        action: item.action,
        params: item.params,
        evidence: item.evidence,
        createdAt: item.createdAt.toISOString(),
        managerUrl: managerUrl(links.find((link) => link.id === item.linkId)?.adAccountId, item.level, item.objectId),
      })),
      actions: actions.map((action) => ({
        id: action.id,
        objectName: action.objectName,
        action: action.action,
        before: action.before,
        after: action.after,
        actor: action.actor,
        status: action.status,
        error: action.error,
        canUndo: action.status === "DONE" && Boolean(action.undoUntil && action.undoUntil > new Date()),
        createdAt: action.createdAt.toISOString(),
      })),
    },
  });
}

/** A link to the object in Meta's Ads Manager. */
function managerUrl(adAccountId: string | undefined, level: string, objectId: string): string {
  const account = (adAccountId ?? "").replace(/^act_/, "");
  const tab = level === "campaign" ? "campaigns" : level === "adset" ? "adsets" : "ads";
  const filter = level === "campaign" ? "selected_campaign_ids" : level === "adset" ? "selected_adset_ids" : "selected_ad_ids";
  return `https://adsmanager.facebook.com/adsmanager/manage/${tab}?act=${account}&${filter}=${objectId}`;
}
