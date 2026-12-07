import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/app/generated/prisma/client";
import { getBaseUrl } from "@/lib/env";
import { sendEmail, workspaceManagers } from "@/lib/email";
import { decryptToken } from "@/lib/meta/oauth";
import { graphPost } from "./graph";
import { toMinor } from "./money";
import { closeRecommendation } from "./recommend";

export const AD_MODES = ["RECOMMEND", "APPROVE", "AUTO"] as const;
export type AdMode = (typeof AD_MODES)[number];

/** How long an action can be undone. */
export const UNDO_MS = 24 * 60 * 60 * 1000;

/** What the automatic mode may do by itself. Copying an ad set always waits for a person. */
const AUTOMATIC = new Set(["PAUSE", "BUDGET_UP", "BUDGET_DOWN"]);

type Link = NonNullable<Awaited<ReturnType<typeof prisma.adAccountLink.findUnique>>>;

export class ActionRefused extends Error {}

async function objectOf(link: Link, objectId: string) {
  const object = await prisma.adObject.findFirst({ where: { id: objectId, linkId: link.id } });
  if (!object) throw new ActionRefused("This ad, ad set or campaign is not in the connected account.");
  return object;
}

/** The sum of the daily budgets that are running now. */
async function runningDailyBudgets(linkId: string): Promise<number> {
  const objects = await prisma.adObject.findMany({
    where: { linkId, level: { in: ["campaign", "adset"] }, dailyBudget: { not: null } },
    select: { level: true, dailyBudget: true, effectiveStatus: true, status: true, campaignId: true },
  });
  const campaignActive = new Map(
    objects.filter((object) => object.level === "campaign").map((object) => [object.campaignId, (object.effectiveStatus ?? object.status) === "ACTIVE"]),
  );
  return objects
    .filter((object) => (object.effectiveStatus ?? object.status) === "ACTIVE" && (object.level === "campaign" || campaignActive.get(object.campaignId) !== false))
    .reduce((sum, object) => sum + (object.dailyBudget ?? 0), 0);
}

/**
 * Checks the automatic mode makes before acting: the campaign is one it may
 * change, a budget grows at most maxIncreasePct in a day, and the running
 * budgets stay under the account's daily cap.
 */
async function automaticAllows(link: Link, objectId: string, action: string, newBudget?: number): Promise<string | null> {
  if (!AUTOMATIC.has(action)) return "needs a person";
  const object = await objectOf(link, objectId);
  if (!object.campaignId || !link.autoCampaignIds.includes(object.campaignId)) return "campaign not allowed";
  if (action === "BUDGET_UP") {
    if (!newBudget || !object.dailyBudget) return "no budget";
    const today = await prisma.adAction.findFirst({
      where: { linkId: link.id, objectId, action: { in: ["BUDGET_UP", "BUDGET_DOWN"] }, status: "DONE", createdAt: { gte: new Date(Date.now() - 86_400_000) } },
      orderBy: { createdAt: "asc" },
      select: { before: true },
    });
    const startOfDay = Number((today?.before as { dailyBudget?: number } | null)?.dailyBudget) || object.dailyBudget;
    if (newBudget > startOfDay * (1 + link.maxIncreasePct / 100) + 0.01) return "daily increase limit";
    if (link.dailySpendCap !== null && link.dailySpendCap !== undefined) {
      const running = await runningDailyBudgets(link.id);
      if (running - object.dailyBudget + newBudget > link.dailySpendCap) return "daily spend cap";
    }
  }
  return null;
}

/** Make the change in Meta and record it. */
export async function performAction(
  link: Link,
  {
    objectId,
    action,
    newBudget,
    recommendationId,
  }: { objectId: string; action: string; newBudget?: number; recommendationId?: string | null },
  actor: string,
) {
  const object = await objectOf(link, objectId);
  const token = decryptToken(link.accessToken);
  let before: Record<string, unknown>;
  let after: Record<string, unknown>;
  try {
    if (action === "PAUSE") {
      before = { status: object.status };
      await graphPost(objectId, token, { status: "PAUSED" });
      after = { status: "PAUSED" };
      await prisma.adObject.update({ where: { id: objectId }, data: { status: "PAUSED", effectiveStatus: "PAUSED" } });
    } else if (action === "RESUME") {
      before = { status: object.status };
      await graphPost(objectId, token, { status: "ACTIVE" });
      after = { status: "ACTIVE" };
      await prisma.adObject.update({ where: { id: objectId }, data: { status: "ACTIVE", effectiveStatus: "ACTIVE" } });
    } else if (action === "BUDGET_UP" || action === "BUDGET_DOWN" || action === "SET_BUDGET") {
      if (!object.dailyBudget || !newBudget || newBudget <= 0) throw new ActionRefused("This one has no daily budget to change.");
      before = { dailyBudget: object.dailyBudget };
      await graphPost(objectId, token, { daily_budget: toMinor(newBudget, link.currency) });
      after = { dailyBudget: newBudget };
      await prisma.adObject.update({ where: { id: objectId }, data: { dailyBudget: newBudget } });
    } else if (action === "DUPLICATE") {
      if (object.level !== "adset") throw new ActionRefused("Only an ad set can be copied.");
      before = {};
      const copy = await graphPost<{ copied_adset_id?: string }>(`${objectId}/copies`, token, {
        deep_copy: true,
        status_option: "ACTIVE",
      });
      after = { copyId: copy.copied_adset_id ?? null };
    } else {
      throw new ActionRefused("Unknown action.");
    }
  } catch (error) {
    if (error instanceof ActionRefused) throw error;
    const failed = await prisma.adAction.create({
      data: {
        linkId: link.id,
        recommendationId: recommendationId ?? null,
        objectId,
        objectName: object.name,
        action,
        before: {},
        after: {},
        actor,
        status: "FAILED",
        error: error instanceof Error ? error.message.slice(0, 300) : "failed",
      },
    });
    return failed;
  }
  const done = await prisma.adAction.create({
    data: {
      linkId: link.id,
      recommendationId: recommendationId ?? null,
      objectId,
      objectName: object.name,
      action,
      before: before as Prisma.InputJsonValue,
      after: after as Prisma.InputJsonValue,
      actor,
      status: "DONE",
      undoUntil: new Date(Date.now() + UNDO_MS),
    },
  });
  if (recommendationId) await closeRecommendation(recommendationId, "APPLIED");
  return done;
}

/** Apply a recommendation for a person. The account must not be in "only recommend". */
export async function applyRecommendation(recommendationId: string, workspaceId: string, userId: string) {
  const recommendation = await prisma.adRecommendation.findFirst({
    where: { id: recommendationId, status: "OPEN", link: { workspaceId } },
    include: { link: true },
  });
  if (!recommendation) throw new ActionRefused("This recommendation is no longer open.");
  if (recommendation.link.mode === "RECOMMEND") throw new ActionRefused("This ad account only gets recommendations. Change its mode to apply them.");
  if (!recommendation.action) throw new ActionRefused("This recommendation is advice only.");
  const params = (recommendation.params ?? {}) as { newBudget?: number };
  return performAction(
    recommendation.link,
    { objectId: recommendation.objectId, action: recommendation.action, newBudget: params.newBudget, recommendationId },
    `user:${userId}`,
  );
}

/** Undo an action within a day: resume what was paused, put the budget back, pause the copy. */
export async function undoAction(actionId: string, workspaceId: string, userId: string) {
  const action = await prisma.adAction.findFirst({ where: { id: actionId, link: { workspaceId } }, include: { link: true } });
  if (!action || action.status !== "DONE") throw new ActionRefused("This action cannot be undone.");
  if (!action.undoUntil || action.undoUntil < new Date()) throw new ActionRefused("The time to undo this action has passed.");
  const before = action.before as { status?: string; dailyBudget?: number };
  const after = action.after as { copyId?: string | null };
  const token = decryptToken(action.link.accessToken);
  if (action.action === "PAUSE" || action.action === "RESUME") {
    const status = before.status === "PAUSED" ? "PAUSED" : "ACTIVE";
    await graphPost(action.objectId, token, { status });
    await prisma.adObject.updateMany({ where: { id: action.objectId }, data: { status, effectiveStatus: status } });
  } else if (["BUDGET_UP", "BUDGET_DOWN", "SET_BUDGET"].includes(action.action)) {
    if (!before.dailyBudget) throw new ActionRefused("The earlier budget is not known.");
    await graphPost(action.objectId, token, { daily_budget: toMinor(before.dailyBudget, action.link.currency) });
    await prisma.adObject.updateMany({ where: { id: action.objectId }, data: { dailyBudget: before.dailyBudget } });
  } else if (action.action === "DUPLICATE") {
    if (!after.copyId) throw new ActionRefused("The copy is not known.");
    await graphPost(after.copyId, token, { status: "PAUSED" });
  }
  return prisma.adAction.update({ where: { id: action.id }, data: { status: "UNDONE", undoneAt: new Date(), actor: `${action.actor} · undo:user:${userId}` } });
}

/**
 * The automatic mode: apply the open recommendations the rules allow, then
 * tell the workspace's managers what was done.
 */
export async function runAutomatic(linkId: string): Promise<number> {
  const link = await prisma.adAccountLink.findUnique({ where: { id: linkId } });
  if (!link || link.mode !== "AUTO" || link.autoCampaignIds.length === 0) return 0;
  const open = await prisma.adRecommendation.findMany({ where: { linkId, status: "OPEN", action: { not: null } } });
  const done: string[] = [];
  for (const recommendation of open) {
    const params = (recommendation.params ?? {}) as { newBudget?: number };
    const blocked = await automaticAllows(link, recommendation.objectId, recommendation.action!, params.newBudget);
    if (blocked) continue;
    const action = await performAction(
      link,
      { objectId: recommendation.objectId, action: recommendation.action!, newBudget: params.newBudget, recommendationId: recommendation.id },
      "auto",
    ).catch(() => null);
    if (action?.status === "DONE") done.push(describe(action.action, action.objectName ?? action.objectId, params.newBudget, link.currency));
  }
  if (done.length > 0) {
    await sendEmail({
      to: await workspaceManagers(link.workspaceId),
      subject: `Tessera: ${done.length} ajuste(s) automático(s) em ${link.name}`,
      text: `A Tessera fez estes ajustes na conta de anúncios ${link.name}:\n\n${done.map((line) => `• ${line}`).join("\n")}\n\nVocê pode desfazer qualquer um deles por 24 horas em ${getBaseUrl().replace(/\/$/, "")}/ads`,
    });
  }
  return done.length;
}

function describe(action: string, name: string, budget: number | undefined, currency: string): string {
  const money = budget ? budget.toLocaleString("pt-BR", { style: "currency", currency }) : "";
  if (action === "PAUSE") return `Pausou "${name}"`;
  if (action === "BUDGET_UP") return `Aumentou a verba diária de "${name}" para ${money}`;
  if (action === "BUDGET_DOWN") return `Reduziu a verba diária de "${name}" para ${money}`;
  return `${action} em "${name}"`;
}
