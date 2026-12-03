import { readFileSync } from "node:fs";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { getRedisConnection } from "@/lib/queue/client";

/**
 * One place for every model call. Requests go through the Vercel AI Gateway,
 * which authenticates the deployment itself, so there is no provider key here.
 */

// Writing that a customer will read gets the stronger model; sorting and
// yes/no questions get the cheaper, faster one.
export const WRITER_MODEL = process.env.AI_WRITER_MODEL || "anthropic/claude-sonnet-5.5";
export const FAST_MODEL = process.env.AI_FAST_MODEL || "anthropic/claude-haiku-5.5";

export class AiLimitError extends Error {
  constructor() {
    super("AI usage limit reached");
    this.name = "AiLimitError";
  }
}

// The background worker gets its deployment token as a file that is rewritten
// as it rotates, while the gateway client reads an environment variable.
function loadWorkerToken(): void {
  const file = process.env.VERCEL_OIDC_TOKEN_FILE;
  if (!file || process.env.AI_GATEWAY_API_KEY) return;
  try {
    process.env.VERCEL_OIDC_TOKEN = readFileSync(file, "utf8").trim();
  } catch {
    // Without the file the call fails with the gateway's own error.
  }
}

const REDIS_TIMEOUT_MS = 1500;

async function redisOr<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work.catch(() => fallback),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), REDIS_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export type AiBudget = "interactive" | "background";

// Calls allowed per workspace. "interactive" is someone pressing a button;
// "background" is the worker reading comments, which has no person pacing it.
const BUDGETS: Record<AiBudget, { max: number; windowSeconds: number }> = {
  interactive: { max: Number(process.env.AI_MAX_PER_HOUR) || 120, windowSeconds: 60 * 60 },
  background: { max: Number(process.env.AI_MAX_BACKGROUND_PER_DAY) || 3000, windowSeconds: 24 * 60 * 60 },
};

async function spend(workspaceId: string, budget: AiBudget): Promise<void> {
  const { max, windowSeconds } = BUDGETS[budget];
  const key = `ai-usage:${budget}:${workspaceId}`;
  const redis = getRedisConnection();
  // If Redis does not answer the call goes ahead: the gateway's own spending
  // limit is the backstop.
  const count = await redisOr(redis.incr(key), 0);
  if (count === 1) await redisOr(redis.expire(key, windowSeconds), 0);
  if (count > max) throw new AiLimitError();
}

export async function readCache(key: string): Promise<string | null> {
  return redisOr(getRedisConnection().get(`ai-cache:${key}`), null);
}

export async function writeCache(key: string, value: string, seconds: number): Promise<void> {
  await redisOr(getRedisConnection().set(`ai-cache:${key}`, value, "EX", seconds), null);
}

export async function askModel<T>({
  workspaceId,
  feature,
  schema,
  instructions,
  prompt,
  model = WRITER_MODEL,
  budget = "interactive",
  timeoutMs = 45_000,
}: {
  workspaceId: string;
  /** Short name of the feature, shown in the gateway's usage report. */
  feature: string;
  schema: z.ZodType<T>;
  instructions: string;
  prompt: string;
  model?: string;
  budget?: AiBudget;
  timeoutMs?: number;
}): Promise<T> {
  await spend(workspaceId, budget);
  loadWorkerToken();
  const { output } = await generateText({
    model,
    instructions,
    prompt,
    output: Output.object({ schema }),
    timeout: timeoutMs,
    providerOptions: { gateway: { user: workspaceId, tags: [feature] } },
  });
  return output;
}

/**
 * Text written by commenters and customers goes to the model as quoted data.
 * This keeps a comment from closing the block it is quoted in.
 */
export function quote(text: string, max = 600): string {
  return text.replace(/[<>]/g, " ").slice(0, max);
}

const LANGUAGES: Record<string, string> = {
  "pt-BR": "Brazilian Portuguese",
  en: "English",
  es: "Spanish",
  ru: "Russian",
  "zh-TW": "Traditional Chinese (Taiwan)",
};

export function languageName(locale: string): string {
  return LANGUAGES[locale] ?? LANGUAGES["pt-BR"];
}
