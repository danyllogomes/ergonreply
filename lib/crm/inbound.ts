import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/app/generated/prisma/client";
import { CRM_STATUS, setLeadStage } from "@/lib/leads/stage";
import { hashCrmKey, parseMoney } from "./config";

export interface InboundResult {
  lead_id: string | null;
  ok: boolean;
  error?: string;
}

/**
 * What the CRM sends back, in Tessera's fixed format:
 *   { "lead_id": "...", "status": "cliente", "valor": 189000, "motivo": "" }
 * One update, a list of them, or { "leads": [...] }. `status` is one of
 * novo, qualificado, no_crm, em_negociacao, cliente, perdido.
 */
export async function handleCrmReturn(key: string, body: unknown): Promise<{ status: number; results: InboundResult[]; error?: string }> {
  if (!key) return { status: 401, results: [], error: "missing key" };
  const crm = await prisma.crmIntegration.findUnique({ where: { keyHash: hashCrmKey(key) } });
  if (!crm) return { status: 401, results: [], error: "invalid key" };

  const list: unknown[] = Array.isArray(body)
    ? body
    : body && typeof body === "object" && Array.isArray((body as { leads?: unknown }).leads)
      ? ((body as { leads: unknown[] }).leads)
      : [body];
  if (list.length === 0 || list.length > 200) return { status: 400, results: [], error: "send between 1 and 200 updates" };

  const results: InboundResult[] = [];
  for (const item of list) {
    const result = await applyOne(crm.workspaceId, item);
    results.push(result);
    await prisma.crmDelivery.create({
      data: {
        workspaceId: crm.workspaceId,
        contactId: result.ok ? result.lead_id : null,
        direction: "IN",
        event: typeof (item as { status?: unknown })?.status === "string" ? String((item as { status: string }).status).slice(0, 40) : "?",
        ok: result.ok,
        payload: (item ?? {}) as Prisma.InputJsonValue,
        response: result.error ?? null,
      },
    });
  }
  const anyOk = results.some((result) => result.ok);
  return { status: anyOk ? 200 : 422, results };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

async function applyOne(workspaceId: string, item: unknown): Promise<InboundResult> {
  if (!item || typeof item !== "object") return { lead_id: null, ok: false, error: "each update must be an object" };
  const data = item as Record<string, unknown>;
  const leadId = text(data.lead_id ?? data.leadId ?? data.id);
  const statusWord = text(data.status ?? data.etapa).toLowerCase().replace(/[\s-]+/g, "_").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const stage = CRM_STATUS[statusWord];
  if (!stage) return { lead_id: leadId || null, ok: false, error: `unknown status "${statusWord}"` };

  let contact = leadId
    ? await prisma.contact.findFirst({ where: { id: leadId, workspaceId }, select: { id: true, phone: true } })
    : null;
  // A CRM that could not keep the code: the Instagram handle or the phone.
  if (!contact) {
    const handle = text(data.instagram).replace(/^@/, "").toLowerCase();
    const phone = text(data.telefone ?? data.phone).replace(/\D/g, "");
    if (handle) {
      contact = await prisma.contact.findFirst({
        where: { workspaceId, username: { equals: handle, mode: "insensitive" } },
        orderBy: { lastSeenAt: "desc" },
        select: { id: true, phone: true },
      });
    }
    if (!contact && phone.length >= 8) {
      const candidates = await prisma.contact.findMany({
        where: { workspaceId, phone: { not: null } },
        select: { id: true, phone: true },
      });
      contact = candidates.find((candidate) => (candidate.phone ?? "").replace(/\D/g, "").endsWith(phone.slice(-8))) ?? null;
    }
  }
  if (!contact) return { lead_id: leadId || null, ok: false, error: "lead not found" };

  const value = parseMoney(data.valor ?? data.value);
  const reason = text(data.motivo ?? data.reason).slice(0, 300);
  await setLeadStage(contact.id, stage, {
    force: true,
    ...(value !== null ? { dealValue: value } : {}),
    ...(stage === "LOST" ? { lostReason: reason || null } : {}),
  });
  const phone = text(data.telefone ?? data.phone);
  if (phone && !contact.phone) await prisma.contact.update({ where: { id: contact.id }, data: { phone: phone.slice(0, 40) } });
  return { lead_id: contact.id, ok: true };
}
