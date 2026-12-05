/** What a conversation is about. Kept apart from intent.ts so client code can import it. */
export const INTENTS = ["buying", "question", "business", "casual", "content"] as const;
export type Intent = (typeof INTENTS)[number];

export function isIntent(value: string | null | undefined): value is Intent {
  return (INTENTS as readonly string[]).includes(value ?? "");
}
