import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db/client";
import { adsRedirectUri, exchangeAdsCode, listAdAccounts } from "@/lib/ads/connect";
import { getBaseUrl } from "@/lib/env";
import { loadMetaApp } from "@/lib/meta/app-settings";
import { encryptToken, verifyOAuthState } from "@/lib/meta/oauth";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/**
 * Back from the Facebook login: keep the token for half an hour and send the
 * person to pick which ad accounts to connect.
 */
export async function GET(request: NextRequest) {
  const back = new URL("/settings?tab=integrations", getBaseUrl());
  const params = request.nextUrl.searchParams;
  const state = verifyOAuthState(params.get("state"));
  const context = await getCurrentWorkspaceContext();
  if (!state || !context || state.workspaceId !== context.workspaceId) {
    back.searchParams.set("ads", "expired");
    return NextResponse.redirect(back);
  }
  const code = params.get("code");
  if (!code) {
    back.searchParams.set("ads", params.get("error") === "access_denied" ? "denied" : "failed");
    return NextResponse.redirect(back);
  }
  try {
    await loadMetaApp();
    const { token, expiresAt } = await exchangeAdsCode(code, adsRedirectUri(getBaseUrl()));
    const accounts = await listAdAccounts(token);
    const session = await prisma.adLoginSession.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        accessToken: encryptToken(token),
        expiresAt: new Date(Date.now() + 30 * 60_000),
        accounts: { list: accounts, tokenExpiresAt: expiresAt?.toISOString() ?? null } as unknown as Prisma.InputJsonValue,
      },
    });
    back.searchParams.set("adsLogin", session.id);
  } catch (error) {
    console.error("[ads] login failed", error);
    back.searchParams.set("ads", "failed");
    back.searchParams.set("reason", error instanceof Error ? error.message.slice(0, 200) : "");
  }
  return NextResponse.redirect(back);
}
