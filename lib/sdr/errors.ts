import { APICallError } from "ai";
import { AiLimitError, AiNotEnabledError } from "@/lib/ai/client";

/** The same error codes the other AI routes use, so the client words them the same way. */
export function aiErrorCode(error: unknown): { code: string; status: number } {
  if (error instanceof AiLimitError) return { code: "limit", status: 429 };
  if (error instanceof AiNotEnabledError) return { code: "not-enabled", status: 402 };
  if (
    APICallError.isInstance(error) &&
    (error.statusCode === 401 || error.statusCode === 403 || /credit balance/i.test(error.message))
  ) {
    return { code: "key-refused", status: 402 };
  }
  return { code: "unavailable", status: 502 };
}
