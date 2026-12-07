import { prisma } from "@/lib/db/client";
import { decryptToken } from "@/lib/meta/oauth";
import { queueIntegration } from "@/lib/queue/integrations";
import { GraphError, graphPost } from "./graph";

/**
 * Meta's Conversions API for business messaging: Tessera tells Meta which
 * Instagram conversations became a qualified lead or a sale, so Meta can
 * measure the ads by them. Each event goes once per lead.
 *
 * Needs the account's dataset and a token with instagram_manage_events: the
 * account's own (Unified login) or one pasted in the settings.
 */
export const CONVERSION_EVENTS = ["QualifiedLead", "Purchase"] as const;

/** Queue an event for a lead, when its account sends events and it was not sent yet. Never throws. */
export async function queueConversion(contactId: string, eventName: string): Promise<void> {
  try {
    const contact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: { messages: true, instagramAccount: { select: { businessNumbers: { select: { conversionsEnabled: true, datasetId: true } } } } },
    });
    const numbers = contact?.instagramAccount.businessNumbers;
    // Only a Direct conversation can be matched by Meta.
    if (!contact || contact.messages === 0 || !numbers?.conversionsEnabled || !numbers.datasetId) return;
    const sent = await prisma.conversionEvent.findUnique({ where: { contactId_eventName: { contactId, eventName } } });
    if (sent?.ok) return;
    await queueIntegration({ kind: "capi-send", contactId, eventName }, `capi_${contactId}_${eventName}`);
  } catch (error) {
    console.error("[conversions] could not queue", error);
  }
}

function tokenFor(numbers: { datasetToken: string | null }, account: { accessToken: string }): string {
  return decryptToken(numbers.datasetToken ?? account.accessToken);
}

/** Send one event. Run by the integrations queue. */
export async function sendConversion(contactId: string, eventName: string): Promise<"ok" | "retry" | "failed" | "skip"> {
  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
    include: { instagramAccount: { include: { businessNumbers: true } } },
  });
  const account = contact?.instagramAccount;
  const numbers = account?.businessNumbers;
  if (!contact || !account || !numbers?.conversionsEnabled || !numbers.datasetId) return "skip";
  const sent = await prisma.conversionEvent.findUnique({ where: { contactId_eventName: { contactId, eventName } } });
  if (sent?.ok) return "skip";

  const event = {
    event_name: eventName,
    event_time: Math.floor((contact.stageAt ?? new Date()).getTime() / 1000),
    action_source: "business_messaging",
    messaging_channel: "instagram",
    user_data: { instagram_business_account_id: account.instagramId, ig_sid: contact.igUserId },
    ...(eventName === "Purchase" && contact.dealValue
      ? { custom_data: { currency: numbers.currency, value: contact.dealValue } }
      : {}),
  };
  try {
    await graphPost(`${numbers.datasetId}/events`, tokenFor(numbers, account), { data: [event], partner_agent: "tessera" });
    await prisma.conversionEvent.upsert({
      where: { contactId_eventName: { contactId, eventName } },
      create: { contactId, eventName, ok: true },
      update: { ok: true, error: null },
    });
    return "ok";
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 300) : "failed";
    await prisma.conversionEvent.upsert({
      where: { contactId_eventName: { contactId, eventName } },
      create: { contactId, eventName, ok: false, error: message },
      update: { ok: false, error: message },
    });
    return error instanceof GraphError && (error.throttled || (error.status ?? 0) >= 500) ? "retry" : "failed";
  }
}

/** Ask Meta for the account's dataset (it creates one when there is none). */
export async function fetchDataset(instagramAccountId: string, workspaceId: string): Promise<string> {
  const account = await prisma.instagramAccount.findFirst({
    where: { id: instagramAccountId, workspaceId },
    include: { businessNumbers: true },
  });
  if (!account) throw new Error("Account not found");
  const token = account.businessNumbers?.datasetToken ? decryptToken(account.businessNumbers.datasetToken) : decryptToken(account.accessToken);
  const result = await graphPost<{ id?: string }>(`${account.instagramId}/dataset`, token, {});
  if (!result.id) throw new Error("Meta did not return a dataset");
  return result.id;
}
