import { getRedisConnection } from "@/lib/queue/client";

/**
 * A short-lived copy of something read from Instagram. Meta limits how much
 * time an app spends calling it per hour, and most screens ask the same thing
 * again within minutes. Redis down or slow: the call simply runs.
 */
const REDIS_TIMEOUT_MS = 400;

async function quick<T>(work: Promise<T>, fallback: T): Promise<T> {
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

export async function metaCached<T>(key: string, seconds: number, read: () => Promise<T>): Promise<T> {
  const stored = await quick(getRedisConnection().get(`meta-cache:${key}`), null);
  if (stored) {
    try {
      return JSON.parse(stored) as T;
    } catch {
      // read again
    }
  }
  const value = await read();
  if (value !== null && value !== undefined) {
    await quick(getRedisConnection().set(`meta-cache:${key}`, JSON.stringify(value), "EX", seconds), null);
  }
  return value;
}

/** Forget a cached read, after something changed it. */
export async function forgetMetaCache(key: string): Promise<void> {
  await quick(getRedisConnection().del(`meta-cache:${key}`), 0);
}

/**
 * A counter per Instagram account that moves whenever its direct messages
 * change (a webhook arrived, a reply was sent). Inbox reads are cached under
 * it, so they are asked of Meta again only when something actually changed.
 */
export async function inboxVersion(instagramId: string): Promise<string> {
  return (await quick(getRedisConnection().get(`inbox-version:${instagramId}`), null)) ?? "0";
}

export async function bumpInboxVersion(instagramId: string): Promise<void> {
  await quick(getRedisConnection().incr(`inbox-version:${instagramId}`), 0);
}
