import { prisma } from "@/lib/db/client";
import { getBaseUrl } from "@/lib/env";
import { setLeadStage, CRM_WORD, isLeadStage } from "@/lib/leads/stage";
import { queueIntegration, type CrmEvent } from "@/lib/queue/integrations";
import { crmKey, crmReturnUrl, signCrmBody } from "./config";

const EVENT_NAME: Record<CrmEvent | "TEST", string> = {
  NEW: "lead.novo",
  QUALIFIED: "lead.qualificado",
  NEEDS_HUMAN: "lead.precisa_humano",
  TEST: "teste",
};

/**
 * A lead reached a moment the CRM may want (a new conversation, qualified,
 * needs a person). Queues the delivery when the workspace's CRM asks for it.
 * Never throws.
 */
export async function notifyCrm(contactId: string, event: CrmEvent): Promise<void> {
  try {
    const contact = await prisma.contact.findUnique({ where: { id: contactId }, select: { workspaceId: true } });
    if (!contact) return;
    const crm = await prisma.crmIntegration.findUnique({ where: { workspaceId: contact.workspaceId } });
    if (!crm?.enabled || !crm.outboundUrl || !crm.sendOn.includes(event)) return;
    // The same news once a day at most: a lead who says "obrigado" after the
    // handoff is not sent again.
    const recent = await prisma.crmDelivery.findFirst({
      where: { contactId, direction: "OUT", event: EVENT_NAME[event], ok: true, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
      select: { id: true },
    });
    if (recent) return;
    await queueIntegration({ kind: "crm-send", contactId, event }, `crm_${contactId}_${event}_${Math.floor(Date.now() / 60_000)}`);
  } catch (error) {
    console.error("[crm] could not queue the lead", error);
  }
}

/** Find the SDR conversation of a contact, by the agent of their account. */
async function conversationOf(instagramAccountId: string, igUserId: string) {
  return prisma.sdrConversation.findFirst({
    where: { igUserId, agent: { instagramAccountId } },
    include: { topic: { select: { name: true } } },
  });
}

/** Where the lead came from, as the CRM sees it. */
async function originOf(contact: {
  instagramAccountId: string;
  igUserId: string;
  adId: string | null;
  adTitle: string | null;
  adRef: string | null;
  comments: number;
}) {
  const campaign = await prisma.dmLog.findFirst({
    where: { instagramAccountId: contact.instagramAccountId, commenterId: contact.igUserId, status: "SENT" },
    orderBy: { createdAt: "asc" },
    select: { automation: { select: { name: true, postId: true } } },
  });
  const type = contact.adId ? "anuncio" : campaign ? "campanha" : contact.adRef ? "link" : contact.comments > 0 ? "comentario" : "direct";
  return {
    tipo: type,
    anuncio_id: contact.adId,
    anuncio_titulo: contact.adTitle,
    ref: contact.adRef,
    campanha: campaign?.automation.name ?? null,
    post_id: campaign?.automation.postId ?? null,
  };
}

/** What is sent to the CRM about one lead. */
export async function buildLeadPayload(contactId: string, event: CrmEvent | "TEST") {
  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
    include: { instagramAccount: { select: { username: true, instagramId: true } } },
  });
  if (!contact) return null;
  const conversation = await conversationOf(contact.instagramAccountId, contact.igUserId);
  const answers = Array.isArray(conversation?.answers)
    ? (conversation.answers as Array<{ question?: string; answer?: string }>).map((item) => ({
        pergunta: item.question ?? "",
        resposta: item.answer ?? "",
      }))
    : [];
  const stage = isLeadStage(contact.stage) ? contact.stage : "NEW";
  return {
    evento: EVENT_NAME[event],
    lead_id: contact.id,
    instagram: contact.username ? `@${contact.username}` : null,
    instagram_id: contact.igUserId,
    telefone: contact.phone,
    status: CRM_WORD[stage],
    resumo: conversation?.summary ?? null,
    respostas: answers,
    assunto: conversation?.topic?.name ?? null,
    origem: await originOf(contact),
    conta_instagram: `@${contact.instagramAccount.username}`,
    link_conversa: `${getBaseUrl().replace(/\/$/, "")}/inbox?account=${contact.instagramAccountId}&lead=${encodeURIComponent(contact.igUserId)}`,
    primeiro_contato: contact.firstSeenAt.toISOString(),
    enviado_em: new Date().toISOString(),
    retorno: {
      url: crmReturnUrl(),
      exemplo: { lead_id: contact.id, status: "cliente", valor: 0, motivo: "" },
    },
  };
}

/** A lead as the test button sends it, with made-up data. */
export function sampleLeadPayload() {
  return {
    evento: EVENT_NAME.TEST,
    lead_id: "lead_de_teste",
    instagram: "@cliente.exemplo",
    instagram_id: "0",
    telefone: "+55 81 99999-0000",
    status: "qualificado",
    resumo: "Teste da Tessera: este lead não existe.",
    respostas: [{ pergunta: "Quando pretende comprar?", resposta: "Este mês" }],
    assunto: null,
    origem: { tipo: "anuncio", anuncio_id: "000", anuncio_titulo: "Anúncio de teste", ref: null, campanha: null, post_id: null },
    conta_instagram: "@sua.conta",
    link_conversa: `${getBaseUrl().replace(/\/$/, "")}/inbox`,
    primeiro_contato: new Date().toISOString(),
    enviado_em: new Date().toISOString(),
    retorno: { url: crmReturnUrl(), exemplo: { lead_id: "lead_de_teste", status: "cliente", valor: 0, motivo: "" } },
  };
}

export type PostResult = { ok: boolean; status: number | null; response: string; retry: boolean };

/** POST a JSON body to the CRM, signed with the workspace's key. */
export async function postToCrm(url: string, key: string, payload: unknown): Promise<PostResult> {
  const body = JSON.stringify(payload);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Tessera-CRM/1.0",
        "x-tessera-signature": signCrmBody(key, body),
        "x-tessera-event": (payload as { evento?: string }).evento ?? "",
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const text = (await response.text().catch(() => "")).slice(0, 1000);
    // A CRM that refuses the lead outright will refuse it again; one that is
    // down or overloaded may take it later.
    const retry = !response.ok && (response.status >= 500 || response.status === 408 || response.status === 429);
    return { ok: response.ok, status: response.status, response: text, retry };
  } catch (error) {
    return { ok: false, status: null, response: error instanceof Error ? error.message.slice(0, 300) : "failed", retry: true };
  }
}

/** Send one lead to the CRM. Run by the integrations queue. */
export async function deliverToCrm(contactId: string, event: CrmEvent): Promise<"ok" | "retry" | "failed" | "skip"> {
  const contact = await prisma.contact.findUnique({ where: { id: contactId }, select: { workspaceId: true } });
  if (!contact) return "skip";
  const crm = await prisma.crmIntegration.findUnique({ where: { workspaceId: contact.workspaceId } });
  if (!crm?.enabled || !crm.outboundUrl) return "skip";
  const payload = await buildLeadPayload(contactId, event);
  if (!payload) return "skip";
  const result = await postToCrm(crm.outboundUrl, crmKey(crm), payload);
  await prisma.crmDelivery.create({
    data: {
      workspaceId: contact.workspaceId,
      contactId,
      direction: "OUT",
      event: payload.evento,
      ok: result.ok,
      httpStatus: result.status,
      payload,
      response: result.response,
    },
  });
  if (result.ok) {
    await prisma.contact.update({ where: { id: contactId }, data: { crmSentAt: new Date() } });
    if (event !== "NEW") await setLeadStage(contactId, "IN_CRM");
    return "ok";
  }
  return result.retry ? "retry" : "failed";
}
