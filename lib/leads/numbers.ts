import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { parseMoney } from "@/lib/crm/config";

/** The business numbers of an account, created empty (with its two links) the first time. */
export async function ensureBusinessNumbers(instagramAccountId: string) {
  const existing = await prisma.businessNumbers.findUnique({ where: { instagramAccountId } });
  if (existing) return existing;
  return prisma.businessNumbers.upsert({
    where: { instagramAccountId },
    create: {
      instagramAccountId,
      numbersSlug: randomBytes(12).toString("base64url"),
      resultsSlug: randomBytes(12).toString("base64url"),
    },
    update: {},
  });
}

/** What can be saved: a missing value clears it. */
export function cleanNumbers(input: { averageTicket?: unknown; marginPct?: unknown; maxCostPerClient?: unknown }) {
  const number = (value: unknown, max: number) => {
    if (value === null || value === undefined || value === "") return null;
    const parsed = parseMoney(value);
    return parsed !== null && parsed >= 0 && parsed <= max ? parsed : null;
  };
  return {
    averageTicket: number(input.averageTicket, 1e9),
    marginPct: number(input.marginPct, 100),
    maxCostPerClient: number(input.maxCostPerClient, 1e9),
  };
}
