import { NextRequest, NextResponse } from "next/server";
import { adsAuthorizationUrl, adsRedirectUri } from "@/lib/ads/connect";
import { getBaseUrl } from "@/lib/env";
import { loadMetaApp } from "@/lib/meta/app-settings";
import { createOAuthState } from "@/lib/meta/oauth";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** Start the Facebook login that grants access to the ad accounts. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.redirect(new URL("/login", request.url));
  const back = new URL("/settings?tab=integrations", getBaseUrl());
  if (!canManageWorkspace(context.role)) {
    back.searchParams.set("ads", "forbidden");
    return NextResponse.redirect(back);
  }
  await loadMetaApp();
  if (!process.env.META_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
    back.searchParams.set("ads", "no-app");
    return NextResponse.redirect(back);
  }
  return NextResponse.redirect(adsAuthorizationUrl(adsRedirectUri(getBaseUrl()), createOAuthState(context.workspaceId)));
}
