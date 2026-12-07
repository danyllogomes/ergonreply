import { prisma } from "@/lib/db/client";

/**
 * Where a lead stands, from the first message to the sale:
 * NEW → QUALIFIED → IN_CRM → NEGOTIATING → WON or LOST.
 */
export const LEAD_STAGES = ["NEW", "QUALIFIED", "IN_CRM", "NEGOTIATING", "WON", "LOST"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

const ORDER: Record<LeadStage, number> = { NEW: 0, QUALIFIED: 1, IN_CRM: 2, NEGOTIATING: 3, WON: 4, LOST: 4 };

/** The words the CRM uses in its return, and the stage each one means. */
export const CRM_STATUS: Record<string, LeadStage> = {
  novo: "NEW",
  qualificado: "QUALIFIED",
  no_crm: "IN_CRM",
  em_negociacao: "NEGOTIATING",
  cliente: "WON",
  perdido: "LOST",
};

export const CRM_WORD: Record<LeadStage, string> = {
  NEW: "novo",
  QUALIFIED: "qualificado",
  IN_CRM: "no_crm",
  NEGOTIATING: "em_negociacao",
  WON: "cliente",
  LOST: "perdido",
};

export function isLeadStage(value: unknown): value is LeadStage {
  return typeof value === "string" && (LEAD_STAGES as readonly string[]).includes(value);
}

/** Whether moving from `from` to `to` is a step forward. A closed lead (won or lost) only moves when told to. */
export function movesForward(from: string, to: LeadStage): boolean {
  if (!isLeadStage(from)) return true;
  if (from === "WON" || from === "LOST") return false;
  return ORDER[to] > ORDER[from];
}

/**
 * Move a lead to a stage. Automatic moves (`force` false) only go forward;
 * the CRM and the team can set any stage. Sends the matching event to Meta
 * when the stage is one Meta learns from.
 */
export async function setLeadStage(
  contactId: string,
  stage: LeadStage,
  {
    force = false,
    dealValue,
    lostReason,
  }: { force?: boolean; dealValue?: number | null; lostReason?: string | null } = {},
): Promise<boolean> {
  const contact = await prisma.contact.findUnique({ where: { id: contactId }, select: { stage: true } });
  if (!contact) return false;
  const changes = contact.stage !== stage && (force || movesForward(contact.stage, stage));
  if (!changes && dealValue === undefined && lostReason === undefined) return false;
  await prisma.contact.update({
    where: { id: contactId },
    data: {
      ...(changes ? { stage, stageAt: new Date() } : {}),
      ...(dealValue !== undefined ? { dealValue } : {}),
      ...(lostReason !== undefined ? { lostReason } : {}),
    },
  });
  const now = changes ? stage : contact.stage;
  if (now === "QUALIFIED" || now === "WON") {
    const { queueConversion } = await import("@/lib/ads/conversions");
    await queueConversion(contactId, now === "WON" ? "Purchase" : "QualifiedLead");
  }
  return changes;
}
