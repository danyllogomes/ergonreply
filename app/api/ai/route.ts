import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { APICallError } from "ai";
import { AiLimitError, AiNotEnabledError } from "@/lib/ai/client";
import {
  draftCampaign,
  REWRITE_STYLES,
  rewriteMessage,
  suggestKeywords,
  writeReplyVariations,
  type RewriteStyle,
} from "@/lib/ai/writing";
import {
  classifyComments,
  COMMENT_CATEGORIES,
  explainFailure,
  recommendNextSteps,
  summarizeCampaign,
} from "@/lib/ai/insights";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import {
  createInstagramContext,
  getRecentMediaComments,
} from "@/lib/instagram/provider";
import { getSampleComments, isSampleAccount } from "@/lib/instagram/sample-data";

export const maxDuration = 60;

const text = (max: number) => z.string().trim().max(max);
const context = {
  goal: text(600).optional(),
  postCaption: text(2200).optional(),
};

const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("campaign"),
    goal: text(600).min(8),
    postCaption: context.postCaption,
    username: text(60).optional(),
  }),
  z.object({
    action: z.literal("keywords"),
    ...context,
    existing: z.array(text(60)).max(20).default([]),
  }),
  z.object({
    action: z.literal("replies"),
    ...context,
    existing: z.array(text(1000)).max(10).default([]),
    count: z.number().int().min(1).max(10).default(5),
  }),
  z.object({
    action: z.literal("rewrite"),
    text: text(1000).min(1),
    style: z.enum(Object.keys(REWRITE_STYLES) as [RewriteStyle, ...RewriteStyle[]]),
    maxLength: z.number().int().min(10).max(1000).default(1000),
  }),
  z.object({ action: z.literal("campaign-summary"), automationId: text(60).min(1) }),
  z.object({ action: z.literal("explain-failure"), logId: text(60).min(1) }),
  z.object({ action: z.literal("recommendations"), refresh: z.boolean().default(false) }),
  z.object({
    action: z.literal("comments"),
    instagramAccountId: text(60).min(1),
    mediaId: text(120).min(1),
  }),
]);

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const COMMENTS_SHOWN = 100;
const COMMENT_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;

async function loadComments(workspaceId: string, instagramAccountId: string, mediaId: string) {
  const account = await getWorkspaceInstagramAccount(workspaceId, instagramAccountId);
  if (!account) return null;

  if (isSampleAccount(account)) return getSampleComments(mediaId);

  const instagram = await createInstagramContext(account);
  const comments = await getRecentMediaComments({
    context: instagram,
    mediaId,
    sinceMs: Date.now() - COMMENT_WINDOW_MS,
    max: COMMENTS_SHOWN,
  });
  return comments
    .filter((c) => c.from?.id !== account.instagramId)
    .slice(0, COMMENTS_SHOWN)
    .map((c) => ({
      id: c.id,
      text: c.text ?? "",
      username: c.from?.username ?? "",
      timestamp: c.timestamp,
    }));
}

export async function POST(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) return fail("Unauthorized", 401);

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid request", 400);
  const input = parsed.data;
  const { locale } = await getI18n();

  try {
    switch (input.action) {
      case "campaign":
        return NextResponse.json({
          success: true,
          data: await draftCampaign({ workspaceId, locale, ...input }),
        });
      case "keywords":
        if (!input.goal && !input.postCaption) return fail("Nothing to go on", 400);
        return NextResponse.json({
          success: true,
          data: { keywords: await suggestKeywords({ workspaceId, locale, ...input }) },
        });
      case "replies":
        return NextResponse.json({
          success: true,
          data: { replies: await writeReplyVariations({ workspaceId, locale, ...input }) },
        });
      case "rewrite":
        return NextResponse.json({
          success: true,
          data: { text: await rewriteMessage({ workspaceId, ...input }) },
        });
      case "campaign-summary": {
        const data = await summarizeCampaign({ workspaceId, locale, automationId: input.automationId });
        return data ? NextResponse.json({ success: true, data }) : fail("Campaign not found", 404);
      }
      case "explain-failure": {
        const data = await explainFailure({ workspaceId, locale, logId: input.logId });
        return data ? NextResponse.json({ success: true, data }) : fail("Nothing to explain", 404);
      }
      case "recommendations":
        return NextResponse.json({
          success: true,
          data: await recommendNextSteps({ workspaceId, locale, refresh: input.refresh }),
        });
      case "comments": {
        const comments = await loadComments(workspaceId, input.instagramAccountId, input.mediaId);
        if (!comments) return fail("Instagram account not found", 404);
        const categories = await classifyComments({ workspaceId, comments });
        const counts = Object.fromEntries(COMMENT_CATEGORIES.map((c) => [c, 0]));
        const rows = comments.map((comment) => {
          const category = categories.get(comment.id) ?? "other";
          counts[category] += 1;
          return { ...comment, category };
        });
        return NextResponse.json({ success: true, data: { comments: rows, counts } });
      }
    }
  } catch (error) {
    if (error instanceof AiLimitError) return fail("limit", 429);
    if (error instanceof AiNotEnabledError) return fail("not-enabled", 402);
    // Anthropic refused the saved key, or the account behind it has no credit.
    // Both are for the administrator to fix, not something to retry.
    if (
      APICallError.isInstance(error) &&
      (error.statusCode === 401 ||
        error.statusCode === 403 ||
        /credit balance/i.test(error.message))
    ) {
      console.error(`[AI] ${input.action} refused by Anthropic:`, error.message.slice(0, 200));
      return fail("key-refused", 402);
    }
    console.error(`[AI] ${input.action} failed:`, error);
    return fail("unavailable", 502);
  }
}
