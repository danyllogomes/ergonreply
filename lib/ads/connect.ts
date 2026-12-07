import { getMetaGraphApiVersion, requireEnv } from "@/lib/env";
import { graphGet, graphList } from "./graph";

/**
 * Connecting ad accounts: a Facebook login that asks for the ads
 * permissions. Separate from the Instagram connection, so an account can use
 * Tessera without ever touching ads.
 *
 * META_ADS_LOGIN_CONFIG_ID, when set, is a Facebook Login for Business
 * configuration that carries the permissions; otherwise they are asked for in
 * the scope. Until Meta grants the app full access, only people with a role in
 * the app can log in this way, on the ad accounts they have.
 */
export const ADS_SCOPES = ["ads_read", "ads_management", "business_management"];

export function adsRedirectUri(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, "")}/api/ads/callback`;
}

export function adsAuthorizationUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: requireEnv("META_APP_ID"),
    redirect_uri: redirectUri,
    response_type: "code",
    state,
  });
  const config = process.env.META_ADS_LOGIN_CONFIG_ID;
  if (config) params.set("config_id", config);
  else params.set("scope", ADS_SCOPES.join(","));
  return `https://www.facebook.com/${getMetaGraphApiVersion()}/dialog/oauth?${params.toString()}`;
}

/** The code for a token, made long-lived (about 60 days) when Meta allows it. */
export async function exchangeAdsCode(code: string, redirectUri: string): Promise<{ token: string; expiresAt: Date | null }> {
  const short = await graphGet<{ access_token: string; expires_in?: number }>("oauth/access_token", "", {
    client_id: requireEnv("META_APP_ID"),
    client_secret: requireEnv("FACEBOOK_APP_SECRET"),
    redirect_uri: redirectUri,
    code,
  }).catch((error) => {
    throw new Error(`Could not finish the Facebook login: ${error instanceof Error ? error.message : error}`);
  });
  try {
    const long = await graphGet<{ access_token: string; expires_in?: number }>("oauth/access_token", "", {
      grant_type: "fb_exchange_token",
      client_id: requireEnv("META_APP_ID"),
      client_secret: requireEnv("FACEBOOK_APP_SECRET"),
      fb_exchange_token: short.access_token,
    });
    return { token: long.access_token, expiresAt: long.expires_in ? new Date(Date.now() + long.expires_in * 1000) : null };
  } catch {
    // A business system user token is already long-lived and cannot be exchanged.
    return { token: short.access_token, expiresAt: short.expires_in ? new Date(Date.now() + short.expires_in * 1000) : null };
  }
}

export interface AdAccountChoice {
  id: string;
  name: string;
  currency: string;
  timezone: string | null;
  /** 1 is active; anything else is disabled, unsettled or closed. */
  status: number;
  business: string | null;
}

/** The ad accounts the login can see. */
export async function listAdAccounts(token: string): Promise<AdAccountChoice[]> {
  const accounts = await graphList<{
    id: string;
    name?: string;
    currency?: string;
    timezone_name?: string;
    account_status?: number;
    business?: { name?: string };
  }>("me/adaccounts", token, { fields: "id,name,currency,timezone_name,account_status,business{name}" }, 500);
  return accounts.map((account) => ({
    id: account.id,
    name: account.name || account.id,
    currency: account.currency || "BRL",
    timezone: account.timezone_name ?? null,
    status: account.account_status ?? 1,
    business: account.business?.name ?? null,
  }));
}
