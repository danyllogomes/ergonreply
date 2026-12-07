import { after, NextRequest, NextResponse } from "next/server";
import { backfillAccount } from "@/lib/engagement/backfill";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { getBaseUrl } from "@/lib/env";
import { loadMetaApp } from "@/lib/meta/app-settings";
import { canConnectInstagramAccount } from "@/lib/instagram-accounts";
import {
  getAssignedInstagramAccounts,
  getLongLivedToken,
  getUnifiedTokenExpiry,
  getUserInfo,
  subscribeInstagramAccountToWebhooks,
} from "@/lib/meta/client";
import {
  encryptToken,
  exchangeCodeForToken,
  verifyOAuthState,
} from "@/lib/meta/oauth";
import { canManageWorkspace } from "@/lib/workspace-access";
import { getWorkspaceAccess } from "@/lib/workspace";
import { metaAppValue, workspaceMetaApp } from "@/lib/meta/workspace-app";

/**
 * Every way a connection can end without an account is written to the
 * operational events, so "nothing happened" always leaves a trace to read.
 */
async function record(workspaceId: string | null, outcome: string, reason?: string) {
  console.warn(`[Instagram Callback] ${outcome}${reason ? `: ${reason}` : ""}`);
  await prisma.operationalEvent
    .create({
      data: {
        source: "SYSTEM",
        level: "WARNING",
        workspaceId,
        message: `Instagram connection not completed: ${outcome}`,
        payload: reason ? { reason } : undefined,
      },
    })
    .catch(() => {});
}

// Filling in 30 days of comments and messages runs after the redirect.
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  await loadMetaApp({ fresh: true });
  const code = request.nextUrl.searchParams.get("code");
  const error = request.nextUrl.searchParams.get("error");
  const state = verifyOAuthState(request.nextUrl.searchParams.get("state"));
  const baseUrl = getBaseUrl();

  if (error) {
    // Meta says why in error_description; show it instead of guessing.
    const why =
      request.nextUrl.searchParams.get("error_description") ??
      request.nextUrl.searchParams.get("error_reason") ??
      error;
    await record(state?.workspaceId ?? null, "denied", why);
    return NextResponse.redirect(
      `${baseUrl}/settings?instagram=denied&reason=${encodeURIComponent(why.slice(0, 200))}`
    );
  }

  if (!code || !state) {
    await record(null, "invalid", !code ? "no code" : "state missing or expired");
    return NextResponse.redirect(`${baseUrl}/settings?instagram=invalid`);
  }

  const session = await auth();
  if (!session?.user?.id) {
    await record(state.workspaceId, "signed out");
    return NextResponse.redirect(`${baseUrl}/login`);
  }

  const membership = await getWorkspaceAccess(session.user.id, state.workspaceId);

  if (!membership || !canManageWorkspace(membership.role)) {
    await record(state.workspaceId, "forbidden");
    return NextResponse.redirect(`${baseUrl}/settings?instagram=forbidden`);
  }

  try {
    const redirectUri = `${baseUrl}/api/instagram/callback`;
    // The platform's app, or the agency's own when it chose to use one.
    const app = await workspaceMetaApp(state.workspaceId);
    const unifiedLogin = app.unified;
    const { accessToken: codeToken } = await exchangeCodeForToken(
      code,
      redirectUri,
      app
    );

    let accessToken: string;
    let tokenExpiresAt: Date | null;
    let accountIds: (string | undefined)[];
    if (unifiedLogin) {
      // The code already yields the final token. Its lifetime comes from the
      // login configuration, so read it rather than assume one; failing to
      // read it only costs the expiry date shown in Settings.
      accessToken = codeToken;
      tokenExpiresAt = await getUnifiedTokenExpiry(
        accessToken,
        metaAppValue(app, "META_APP_ID"),
        metaAppValue(app, "FACEBOOK_APP_SECRET")
      ).catch((expiryError) => {
        console.warn("[Instagram Callback] Token expiry unknown:", expiryError);
        return null;
      });
      // One Unified login can grant several Instagram accounts; connect each.
      accountIds = (await getAssignedInstagramAccounts(accessToken)).map(
        (account) => account.id
      );
    } else {
      // Instagram Login, unchanged: swap for a 60-day token, one account (me).
      const longLived = await getLongLivedToken(
        codeToken,
        metaAppValue(app, "INSTAGRAM_APP_SECRET")
      );
      accessToken = longLived.accessToken;
      tokenExpiresAt = new Date(Date.now() + longLived.expiresIn * 1000);
      accountIds = [undefined];
    }

    const auth = { accessToken, unifiedLogin };
    const metaLogin = unifiedLogin ? "UNIFIED" : "INSTAGRAM";
    const encryptedToken = encryptToken(accessToken);
    // What the page shows after connecting: each account and whether its
    // webhook subscription, the last step of the check, went through.
    const done: string[] = [];
    const connectedIds: string[] = [];
    let limited = false;

    for (const accountId of accountIds) {
      const userInfo = await getUserInfo(auth, accountId);
      // Webhooks and the messaging API key off the professional account ID
      // (user_id), not the app-scoped `id`. Store user_id so comment webhooks
      // can be matched back to this account. Fall back to id if user_id is
      // ever absent.
      const instagramId = userInfo.user_id ?? userInfo.id;
      const connection = await canConnectInstagramAccount({
        workspaceId: state.workspaceId,
        instagramId,
      });
      if (!connection.allowed) {
        if (connection.reason === "account_limit") limited = true;
        continue;
      }

      let webhookSubscribed = false;
      try {
        const subscription = await subscribeInstagramAccountToWebhooks(
          instagramId,
          auth
        );
        webhookSubscribed = Boolean(subscription.success);
      } catch (subscriptionError) {
        console.warn(
          "[Instagram Callback] Webhook subscription failed:",
          subscriptionError
        );
      }

      const data = {
        username: userInfo.username,
        name: userInfo.name,
        profilePictureUrl: userInfo.profile_picture_url ?? null,
        // The 30-day fill-in starts right after this; the header shows it.
        syncStartedAt: new Date(),
        accessToken: encryptedToken,
        tokenExpiresAt,
        webhookSubscribed,
        // Reconnecting an Instagram Login account through Unified login (or
        // back) moves it to the new token's host.
        metaLogin,
        // Which app issued the token, so its events are taken from that app.
        ownMetaApp: app.own,
      } as const;
      const existing = await prisma.instagramAccount.findUnique({ where: { instagramId } });
      if (existing) {
        const updated = await prisma.instagramAccount.updateMany({
          where: { id: existing.id, workspaceId: state.workspaceId, provider: 'META' }, data,
        });
        if (!updated.count) continue;
        connectedIds.push(existing.id);
      } else {
        const created = await prisma.instagramAccount.create({ data: { ...data, workspaceId: state.workspaceId, instagramId, provider: 'META' } });
        connectedIds.push(created.id);
      }
      done.push(`${userInfo.username}:${webhookSubscribed ? 1 : 0}`);
    }

    if (!done.length && limited) {
      await record(state.workspaceId, "account limit");
      return NextResponse.redirect(`${baseUrl}/settings?instagram=account_limit`);
    }

    if (!done.length) {
      await record(state.workspaceId, "already connected elsewhere");
      return NextResponse.redirect(
        `${baseUrl}/settings?instagram=already_connected`
      );
    }

    // Webhooks only bring what happens from now on; fill in the last 30 days.
    after(async () => {
      for (const id of connectedIds) {
        await backfillAccount(id).catch((backfillError) =>
          console.error("[Instagram Callback] History fill failed:", backfillError)
        );
      }
    });

    // Reaching here means the token was exchanged and each profile was read
    // with it: the connection is proven, not assumed.
    return NextResponse.redirect(
      `${baseUrl}/dashboard?connected=${encodeURIComponent(done.join(","))}`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[Instagram Callback] Error:", err);
    // The message is the only diagnostic a self-hoster gets for a failed
    // connect, so persist it alongside the other operational events rather
    // than leaving it in server logs they may not be able to reach.
    await prisma.operationalEvent
      .create({
        data: {
          source: "SYSTEM",
          level: "ERROR",
          workspaceId: state.workspaceId,
          message: "Instagram connection failed",
          payload: { reason: message },
        },
      })
      .catch(() => {});

    return NextResponse.redirect(
      `${baseUrl}/settings?instagram=failed&reason=${encodeURIComponent(
        message.slice(0, 200)
      )}`
    );
  }
}
