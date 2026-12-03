import { prisma } from "@/lib/db/client";
import { decryptToken, encryptToken } from "@/lib/meta/oauth";

/**
 * The Claude API key the installation's administrator saved in Settings.
 * Stored encrypted; never sent back to the browser.
 */
const SETTING = "claude-api-key";

// The worker and the web app each keep the key for a minute, so a new key
// reaches every process without a restart.
const KEEP_MS = 60_000;
let kept: { key: string | null; at: number } | null = null;

export async function getClaudeKey(): Promise<string | null> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.key;
  const row = await prisma.instanceSetting.findUnique({ where: { key: SETTING } });
  let key: string | null = null;
  if (row) {
    try {
      key = decryptToken(row.value);
    } catch {
      console.error("[AI] The saved Claude key could not be decrypted.");
    }
  }
  kept = { key, at: Date.now() };
  return key;
}

export async function saveClaudeKey(key: string): Promise<void> {
  const value = encryptToken(key);
  await prisma.instanceSetting.upsert({
    where: { key: SETTING },
    create: { key: SETTING, value },
    update: { value },
  });
  kept = { key, at: Date.now() };
}

export async function removeClaudeKey(): Promise<void> {
  await prisma.instanceSetting.deleteMany({ where: { key: SETTING } });
  kept = { key: null, at: Date.now() };
}

/** Enough of the key to recognise it, never enough to use it. */
export function keyHint(key: string): string {
  return `…${key.slice(-4)}`;
}
