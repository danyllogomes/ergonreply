import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { getBaseUrl } from "@/lib/env";
import { decryptToken, encryptToken } from "@/lib/meta/oauth";

export const CRM_SEND_EVENTS = ["QUALIFIED", "NEEDS_HUMAN", "NEW"] as const;

export function hashCrmKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function newKey(): string {
  return `tsk_${randomBytes(24).toString("base64url")}`;
}

/** The workspace's CRM integration, created (switched off) the first time it is asked for. */
export async function ensureCrm(workspaceId: string) {
  const existing = await prisma.crmIntegration.findUnique({ where: { workspaceId } });
  if (existing) return existing;
  const key = newKey();
  return prisma.crmIntegration.upsert({
    where: { workspaceId },
    create: { workspaceId, secret: encryptToken(key), keyHash: hashCrmKey(key) },
    update: {},
  });
}

export async function rotateCrmKey(workspaceId: string) {
  await ensureCrm(workspaceId);
  const key = newKey();
  return prisma.crmIntegration.update({
    where: { workspaceId },
    data: { secret: encryptToken(key), keyHash: hashCrmKey(key) },
  });
}

export function crmKey(integration: { secret: string }): string {
  return decryptToken(integration.secret);
}

/** Where the CRM sends what became of a lead. */
export function crmReturnUrl(): string {
  return `${getBaseUrl().replace(/\/$/, "")}/api/crm/inbound`;
}

/** The signature sent with each lead: HMAC-SHA256 of the body, with the key. */
export function signCrmBody(key: string, body: string): string {
  return `sha256=${createHmac("sha256", key).update(body).digest("hex")}`;
}

/** "R$ 189.000,50", "189000.5", 189000 → 189000.5. */
export function parseMoney(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let text = value.replace(/[^\d,.-]/g, "");
  if (!text) return null;
  const comma = text.lastIndexOf(",");
  const dot = text.lastIndexOf(".");
  if (comma > dot) text = text.replace(/\./g, "").replace(",", ".");
  else if (dot > comma && comma >= 0) text = text.replace(/,/g, "");
  else if (comma < 0 && dot >= 0 && text.length - dot - 1 === 3 && text.split(".").length >= 2) text = text.replace(/\./g, "");
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}
