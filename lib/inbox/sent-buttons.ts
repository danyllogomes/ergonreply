import { getRedisConnection } from "@/lib/queue/client";

/**
 * The quick-reply buttons sent under direct messages. Meta does not hand them
 * back when a conversation is read, so the inbox keeps them to show them again.
 * Kept per account for 30 days, by the text they went under. Redis down: the
 * message is still shown, without its buttons.
 */
const DAYS = 30;
const key = (instagramId: string) => `sent-buttons:${instagramId}`;

function fieldOf(recipientId: string, text: string): string {
  return `${recipientId}\n${text.trim()}`;
}

export async function rememberButtons(
  instagramId: string,
  recipientId: string,
  text: string,
  options: string[],
): Promise<void> {
  if (!options.length) return;
  const redis = getRedisConnection();
  await redis
    .multi()
    .hset(key(instagramId), fieldOf(recipientId, text), JSON.stringify(options))
    .expire(key(instagramId), DAYS * 86_400)
    .exec()
    .catch(() => undefined);
}

/** The buttons sent with each of these texts to this person, by text. */
export async function buttonsSent(
  instagramId: string,
  recipientId: string,
  texts: string[],
): Promise<Map<string, string[]>> {
  const found = new Map<string, string[]>();
  if (!texts.length) return found;
  const values = await getRedisConnection()
    .hmget(key(instagramId), ...texts.map((text) => fieldOf(recipientId, text)))
    .catch(() => [] as Array<string | null>);
  texts.forEach((text, index) => {
    try {
      const value = values[index];
      if (value) found.set(text, JSON.parse(value) as string[]);
    } catch {
      // unreadable: shown without buttons
    }
  });
  return found;
}
