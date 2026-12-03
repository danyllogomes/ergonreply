import { createAnthropic } from "@ai-sdk/anthropic";
import { APICallError, generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdminUserId } from "@/lib/auth";
import { FAST_MODEL } from "@/lib/ai/client";
import { getClaudeKey, keyHint, removeClaudeKey, saveClaudeKey } from "@/lib/ai/key";

export const maxDuration = 30;

const forbidden = () =>
  NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });

async function status() {
  const key = await getClaudeKey();
  return { configured: Boolean(key), hint: key ? keyHint(key) : null };
}

/** Whether a key is saved. Administrators only; the key itself never leaves the server. */
export async function GET() {
  if (!(await getCurrentAdminUserId())) return forbidden();
  return NextResponse.json({ success: true, data: await status() });
}

const saveSchema = z.object({ key: z.string().trim().min(20).max(300) });

/** Save a key, after one tiny request to Anthropic proves it works. */
export async function POST(request: NextRequest) {
  if (!(await getCurrentAdminUserId())) return forbidden();

  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  const { key } = parsed.data;

  try {
    await generateText({
      model: createAnthropic({ apiKey: key })(FAST_MODEL),
      prompt: "Reply with the single word: ok",
      maxOutputTokens: 5,
      timeout: 20_000,
    });
  } catch (error) {
    if (APICallError.isInstance(error)) {
      if (/credit balance/i.test(error.message)) {
        return NextResponse.json({ success: false, error: "no-credit" }, { status: 400 });
      }
      if (error.statusCode === 401 || error.statusCode === 403) {
        return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
      }
    }
    console.error("[AI] Key check failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: "unavailable" }, { status: 502 });
  }

  await saveClaudeKey(key);
  return NextResponse.json({ success: true, data: await status() });
}

export async function DELETE() {
  if (!(await getCurrentAdminUserId())) return forbidden();
  await removeClaudeKey();
  return NextResponse.json({ success: true, data: await status() });
}
