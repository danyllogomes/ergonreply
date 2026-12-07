import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { getBaseUrl } from "@/lib/env";
import { fetchDataset } from "@/lib/ads/conversions";
import { cleanNumbers, ensureBusinessNumbers } from "@/lib/leads/numbers";
import { encryptToken } from "@/lib/meta/oauth";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

async function accountOf(workspaceId: string, id: string | null) {
  if (!id) return null;
  return prisma.instagramAccount.findFirst({ where: { id, workspaceId }, select: { id: true, username: true } });
}

async function view(instagramAccountId: string) {
  const numbers = await ensureBusinessNumbers(instagramAccountId);
  const base = getBaseUrl().replace(/\/$/, "");
  const sent = await prisma.conversionEvent.groupBy({
    by: ["ok"],
    where: { contact: { instagramAccountId } },
    _count: true,
  });
  const lastError = await prisma.conversionEvent.findFirst({
    where: { contact: { instagramAccountId }, ok: false },
    orderBy: { createdAt: "desc" },
    select: { error: true, createdAt: true },
  });
  return {
    averageTicket: numbers.averageTicket,
    marginPct: numbers.marginPct,
    maxCostPerClient: numbers.maxCostPerClient,
    currency: numbers.currency,
    updatedBy: numbers.updatedBy,
    updatedAt: numbers.updatedAt.toISOString(),
    numbersUrl: `${base}/numeros/${numbers.numbersSlug}`,
    resultsUrl: `${base}/resultados/${numbers.resultsSlug}`,
    conversions: {
      enabled: numbers.conversionsEnabled,
      datasetId: numbers.datasetId,
      hasToken: Boolean(numbers.datasetToken),
      sent: sent.find((group) => group.ok)?._count ?? 0,
      failed: sent.find((group) => !group.ok)?._count ?? 0,
      lastError: lastError?.error ?? null,
    },
  };
}

/** What a sale is worth to one account, its two client links and its Conversions API setup. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const account = await accountOf(context.workspaceId, request.nextUrl.searchParams.get("instagramAccountId"));
  if (!account) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  return NextResponse.json({ success: true, data: await view(account.id) });
}

const save = z.object({
  instagramAccountId: z.string(),
  averageTicket: z.union([z.number(), z.string(), z.null()]).optional(),
  marginPct: z.union([z.number(), z.string(), z.null()]).optional(),
  maxCostPerClient: z.union([z.number(), z.string(), z.null()]).optional(),
  currency: z.string().trim().length(3).optional(),
  conversions: z
    .object({
      enabled: z.boolean(),
      datasetId: z.string().trim().max(40).regex(/^\d*$/).nullable(),
      /** A new token; empty keeps the saved one, null removes it. */
      token: z.string().trim().max(1000).nullable().optional(),
    })
    .optional(),
});

export async function PUT(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const parsed = save.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  const account = await accountOf(context.workspaceId, parsed.data.instagramAccountId);
  if (!account) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  await ensureBusinessNumbers(account.id);
  const { conversions } = parsed.data;
  if (conversions && !canManageWorkspace(context.role)) {
    return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  }
  await prisma.businessNumbers.update({
    where: { instagramAccountId: account.id },
    data: {
      ...cleanNumbers(parsed.data),
      ...(parsed.data.currency ? { currency: parsed.data.currency.toUpperCase() } : {}),
      updatedBy: "team",
      ...(conversions
        ? {
            conversionsEnabled: conversions.enabled,
            datasetId: conversions.datasetId || null,
            ...(conversions.token === null ? { datasetToken: null } : conversions.token ? { datasetToken: encryptToken(conversions.token) } : {}),
          }
        : {}),
    },
  });
  return NextResponse.json({ success: true, data: await view(account.id) });
}

/** { action: "dataset" }: ask Meta for the account's dataset. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!canManageWorkspace(context.role)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { instagramAccountId?: string; action?: string };
  const account = await accountOf(context.workspaceId, body.instagramAccountId ?? null);
  if (!account || body.action !== "dataset") return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  try {
    await ensureBusinessNumbers(account.id);
    const datasetId = await fetchDataset(account.id, context.workspaceId);
    await prisma.businessNumbers.update({ where: { instagramAccountId: account.id }, data: { datasetId } });
    return NextResponse.json({ success: true, data: await view(account.id) });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Meta refused" },
      { status: 502 },
    );
  }
}
