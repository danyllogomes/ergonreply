import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { getRedisConnection } from "@/lib/queue/client";
import { getClaudeKey } from "@/lib/ai/key";

/**
 * One place for every model call. Requests go straight to Anthropic with the
 * Claude API key the administrator saved in Settings.
 */

// Writing that a customer will read gets the stronger model; sorting and
// yes/no questions get the cheaper, faster one.
export const WRITER_MODEL = process.env.AI_WRITER_MODEL || "claude-sonnet-5-5";
export const FAST_MODEL = process.env.AI_FAST_MODEL || "claude-haiku-5-5";

export class AiLimitError extends Error {
  constructor() {
    super("AI usage limit reached");
    this.name = "AiLimitError";
  }
}

/** No Claude key has been saved, so there is nothing to call. */
export class AiNotEnabledError extends Error {
  constructor() {
    super("No Claude API key configured");
    this.name = "AiNotEnabledError";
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
  // If Redis does not answer the call goes ahead: the spending
  // limit on the Anthropic account is the backstop.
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
  /** Short name of the feature, for logs. */
  feature: string;
  schema: z.ZodType<T>;
  instructions: string;
  prompt: string;
  model?: string;
  budget?: AiBudget;
  timeoutMs?: number;
}): Promise<T> {
  const apiKey = await getClaudeKey();
  if (!apiKey) throw new AiNotEnabledError();
  await spend(workspaceId, budget);
  const { output } = await generateText({
    model: createAnthropic({ apiKey })(model),
    instructions,
    prompt,
    output: Output.object({ schema }),
    timeout: timeoutMs,
  });
  void feature;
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
