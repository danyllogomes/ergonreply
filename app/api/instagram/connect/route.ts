import { NextResponse } from "next/server";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";
import { getBaseUrl, getMissingInstagramOAuthEnv } from "@/lib/env";
import { loadMetaApp } from "@/lib/meta/app-settings";
import { createOAuthState, getAuthorizationUrl } from "@/lib/meta/oauth";
import { metaAppReady, workspaceMetaApp } from "@/lib/meta/workspace-app";

export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.redirect(`${getBaseUrl()}/login`);
  }
  if (!canManageWorkspace(context.role)) {
    return NextResponse.redirect(`${getBaseUrl()}/settings?instagram=forbidden`);
  }

  // getAuthorizationUrl and createOAuthState throw on a missing value. Without
  // this check an incomplete setup surfaces as a 500 on a plain <a>
  // navigation, which reads to the user as the button doing nothing at all.
  await loadMetaApp({ fresh: true });
  const app = await workspaceMetaApp(context.workspaceId);
  const missingEnv = getMissingInstagramOAuthEnv().filter(
    // An agency's own app brings its own app values; the server still needs
    // its encryption and session keys.
    (name) => !app.own || name === "ENCRYPTION_KEY" || name === "NEXTAUTH_SECRET"
  );
  if (missingEnv.length > 0 || (app.own && !metaAppReady(app))) {
    return NextResponse.redirect(
      `${getBaseUrl()}/settings?tab=instagram&instagram=misconfigured&missing=${encodeURIComponent(
        missingEnv.join(",")
      )}`
    );
  }

  const redirectUri = `${getBaseUrl()}/api/instagram/callback`;
  const state = createOAuthState(context.workspaceId);

  return NextResponse.redirect(getAuthorizationUrl(redirectUri, state, app));
}
