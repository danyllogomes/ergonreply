import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdminUserId } from "@/lib/auth";
import { getBaseUrl } from "@/lib/env";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";
import { metaAppStatus, removeMetaApp, saveMetaApp } from "@/lib/meta/app-settings";
import { getInstagramAccountLimit } from "@/lib/instagram-accounts";
import { metaAppReady, workspaceMetaApp } from "@/lib/meta/workspace-app";

const forbidden = () =>
  NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });

async function status() {
  const base = getBaseUrl();
  return {
    ...(await metaAppStatus()),
    // What the administrator pastes into Meta's dashboard.
    redirectUri: `${base}/api/instagram/callback`,
    webhookUrl: `${base}/api/webhook`,
  };
}

/**
 * The Meta app's credentials, for administrators; secrets never leave the
 * server. Any other member only learns whether a connection can start, which
 * is what the Connect Instagram dialog needs to know.
 */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  // A workspace that is not an agency and already has its one account can
  // only reconnect that account.
  const accountLimitReached = context
    ? (await getInstagramAccountLimit(context.workspaceId)).full
    : false;
  // An agency on its own app: whether that app is ready, and nothing about
  // the platform's.
  const app = context ? await workspaceMetaApp(context.workspaceId) : null;
  if (app?.own) {
    return NextResponse.json({
      success: true,
      data: { ready: metaAppReady(app), admin: false, ownApp: true, accountLimitReached },
    });
  }
  if (await getCurrentAdminUserId()) {
    return NextResponse.json({
      success: true,
      data: { ...(await status()), admin: true, accountLimitReached },
    });
  }
  if (!context) return forbidden();
  const { ready } = await metaAppStatus();
  return NextResponse.json({ success: true, data: { ready, admin: false, accountLimitReached } });
}

const id = z.string().trim().regex(/^\d{5,25}$/);
const secret = z.string().trim().regex(/^[a-f0-9]{16,64}$/i);
const blank = z.literal("");

const saveSchema = z.discriminatedUnion("login", [
  z.object({
    login: z.literal("instagram"),
    INSTAGRAM_APP_ID: id,
    INSTAGRAM_APP_SECRET: secret.or(blank),
  }),
  z.object({
    login: z.literal("unified"),
    META_LOGIN_CONFIG_ID: id,
    META_APP_ID: id,
    FACEBOOK_APP_SECRET: secret.or(blank),
  }),
]);

export async function PUT(request: NextRequest) {
  if (!(await getCurrentAdminUserId())) return forbidden();
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  const { login, ...values } = parsed.data;
  await saveMetaApp(login, values);
  const data = { ...(await status()), admin: true };
  // A blank secret keeps the saved one; with none saved, the form is incomplete.
  if (!data.ready) {
    return NextResponse.json({ success: false, error: "secret", data }, { status: 400 });
  }
  return NextResponse.json({ success: true, data });
}

export async function DELETE() {
  if (!(await getCurrentAdminUserId())) return forbidden();
  await removeMetaApp();
  return NextResponse.json({ success: true, data: { ...(await status()), admin: true } });
}
