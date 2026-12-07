import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { CRM_SEND_EVENTS, crmKey, crmReturnUrl, ensureCrm, rotateCrmKey } from "@/lib/crm/config";
import { postToCrm, sampleLeadPayload } from "@/lib/crm/outbound";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

async function view(workspaceId: string, showKey: boolean) {
  const crm = await ensureCrm(workspaceId);
  const deliveries = await prisma.crmDelivery.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { contact: { select: { username: true } } },
  });
  return {
    enabled: crm.enabled,
    outboundUrl: crm.outboundUrl,
    sendOn: crm.sendOn,
    key: showKey ? crmKey(crm) : null,
    returnUrl: crmReturnUrl(),
    deliveries: deliveries.map((delivery) => ({
      id: delivery.id,
      direction: delivery.direction,
      event: delivery.event,
      ok: delivery.ok,
      httpStatus: delivery.httpStatus,
      response: delivery.response,
      username: delivery.contact?.username ?? null,
      payload: delivery.payload,
      createdAt: delivery.createdAt.toISOString(),
    })),
  };
}

/** The workspace's CRM integration and its last deliveries. The key is shown to admins only. */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ success: true, data: await view(context.workspaceId, canManageWorkspace(context.role)) });
}

const settings = z.object({
  enabled: z.boolean(),
  outboundUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((value) => value === "" || /^https:\/\//i.test(value), "https only"),
  sendOn: z.array(z.enum(CRM_SEND_EVENTS)).max(3),
});

export async function PUT(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const parsed = settings.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "The address must start with https://" }, { status: 400 });
  await ensureCrm(context.workspaceId);
  await prisma.crmIntegration.update({ where: { workspaceId: context.workspaceId }, data: parsed.data });
  return NextResponse.json({ success: true, data: await view(context.workspaceId, true) });
}

/** { action: "test" } sends a made-up lead; { action: "rotate" } makes a new key. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (body.action === "rotate") {
    await rotateCrmKey(context.workspaceId);
    return NextResponse.json({ success: true, data: await view(context.workspaceId, true) });
  }
  if (body.action === "test") {
    const crm = await ensureCrm(context.workspaceId);
    if (!crm.outboundUrl) return NextResponse.json({ success: false, error: "Save the CRM address first." }, { status: 400 });
    const payload = sampleLeadPayload();
    const result = await postToCrm(crm.outboundUrl, crmKey(crm), payload);
    await prisma.crmDelivery.create({
      data: {
        workspaceId: context.workspaceId,
        direction: "OUT",
        event: payload.evento,
        ok: result.ok,
        httpStatus: result.status,
        payload,
        response: result.response,
      },
    });
    return NextResponse.json({ success: true, data: { ...(await view(context.workspaceId, true)), test: result } });
  }
  return NextResponse.json({ success: false, error: "unknown action" }, { status: 400 });
}
