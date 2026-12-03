import { createHash } from "node:crypto";
import { getRedisConnection } from "@/lib/queue/client";

// Failed sign-ins allowed per email and client address before further
// attempts are refused for the rest of the window.
const MAX_FAILURES = 8;
const WINDOW_SECONDS = 15 * 60;
const REDIS_TIMEOUT_MS = 1500;

function keyFor(email: string, clientAddress: string): string {
  const digest = createHash("sha256")
    .update(`${email.toLowerCase()}|${clientAddress}`)
    .digest("hex");
  return `login-failures:${digest}`;
}

// The limiter must never be the reason nobody can sign in: if Redis is slow or
// down, the check is skipped rather than blocking every login.
async function withTimeout<T>(work: Promise<T>, fallback: T): Promise<T> {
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

export async function isLoginBlocked(
  email: string,
  clientAddress: string
): Promise<boolean> {
  const count = await withTimeout(
    getRedisConnection().get(keyFor(email, clientAddress)),
    null
  );
  return Number(count ?? 0) >= MAX_FAILURES;
}

export async function recordLoginFailure(
  email: string,
  clientAddress: string
): Promise<void> {
  const key = keyFor(email, clientAddress);
  await withTimeout(
    getRedisConnection()
      .multi()
      .incr(key)
      .expire(key, WINDOW_SECONDS, "NX")
      .exec(),
    null
  );
}

export async function clearLoginFailures(
  email: string,
  clientAddress: string
): Promise<void> {
  await withTimeout(getRedisConnection().del(keyFor(email, clientAddress)), 0);
}
