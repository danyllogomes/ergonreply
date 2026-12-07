import { decryptToken } from "@/lib/meta/oauth";

export type InstagramContext = {
  provider: "META";
  accessToken: string;
  instagramId: string;
  // The token came from Unified login, so calls go to graph.facebook.com.
  unifiedLogin: boolean;
};

export type ProviderAccount = {
  metaLogin: "INSTAGRAM" | "UNIFIED";
  instagramId: string;
  accessToken: string;
};

export function hasInstagramCredentials(account: Pick<ProviderAccount, "accessToken">) {
  return Boolean(account.accessToken);
}

export async function createInstagramContext(
  account: ProviderAccount,
  // Kept for callers that pass an operation id; the Graph API does not use it.
  _operationId?: string
): Promise<InstagramContext> {
  return {
    provider: "META",
    accessToken: decryptToken(account.accessToken),
    instagramId: account.instagramId,
    unifiedLogin: account.metaLogin === "UNIFIED",
  };
}
