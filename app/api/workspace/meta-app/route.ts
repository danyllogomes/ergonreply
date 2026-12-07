import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { getBaseUrl } from "@/lib/env";
import { META_APP_FIELDS, type MetaAppField } from "@/lib/meta/app-settings";
import {
  metaAppReady,
  readWorkspaceMetaValues,
  saveWorkspaceMetaApp,
} from "@/lib/meta/workspace-app";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

const SECRETS: MetaAppField[] = ["INSTAGRAM_APP_SECRET", "FACEBOOK_APP_SECRET"];

/**
 * An agency's choice between the platform's Meta app and its own, and its own
 * app's details. Only an agency's owners and admins (and the instance
 * administrator, who acts as owner) reach it; anyone else gets 403.
 */
async function agencyContext() {
  const context = await getCurrentWorkspaceContext();
  if (!context || !context.workspace.isAgency || !canManageWorkspace(context.role)) return null;
  return context;
}

function forbidden() {
  return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
}

async function status(workspaceId: string) {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { ownMetaApp: true, metaAppCredentials: true },
  });
  const values = readWorkspaceMetaValues(workspace.metaAppCredentials);
  const unified = Boolean(values.META_LOGIN_CONFIG_ID);
  const fields = {} as Record<MetaAppField, { source: "saved" | null; shown: string | null }>;
  for (const name of META_APP_FIELDS) {
    const value = values[name];
    // A secret is never sent back, only its last characters.
    fields[name] = {
      source: value ? "saved" : null,
      shown: value ? (SECRETS.includes(name) ? `…${value.slice(-4)}` : value) : null,
    };
  }
  const base = getBaseUrl();
  return {
    ownApp: workspace.ownMetaApp,
    // The shape the Meta app form reads.
    admin: true,
    login: unified ? ("unified" as const) : ("instagram" as const),
    ready: metaAppReady({ own: true, unified, values }),
    fields,
    redirectUri: `${base}/api/instagram/callback`,
    webhookUrl: `${base}/api/webhook/${workspaceId}`,
  };
}

export async function GET() {
  const context = await agencyContext();
  if (!context) return forbidden();
  return NextResponse.json({ success: true, data: await status(context.workspaceId) });
}

const id = z.string().trim().regex(/^\d{5,25}$/);
const secret = z.string().trim().regex(/^[a-f0-9]{16,64}$/i);
const blank = z.literal("");

const saveSchema = z.union([
  z.object({ ownApp: z.boolean() }),
  z.discriminatedUnion("login", [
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
  ]),
]);

/** Switches between the two apps, or saves the agency's app details. */
export async function PUT(request: NextRequest) {
  const context = await agencyContext();
  if (!context) return forbidden();
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }

  if ("ownApp" in parsed.data) {
    await prisma.workspace.update({
      where: { id: context.workspaceId },
      data: { ownMetaApp: parsed.data.ownApp },
    });
    return NextResponse.json({ success: true, data: await status(context.workspaceId) });
  }

  const { login, ...values } = parsed.data;
  await saveWorkspaceMetaApp(context.workspaceId, login, values);
  const data = await status(context.workspaceId);
  // A blank secret keeps the saved one; with none saved, the form is incomplete.
  if (!data.ready) {
    return NextResponse.json({ success: false, error: "secret", data }, { status: 400 });
  }
  return NextResponse.json({ success: true, data });
}

/** Forgets the agency's app details and goes back to the platform's app. */
export async function DELETE() {
  const context = await agencyContext();
  if (!context) return forbidden();
  await prisma.workspace.update({
    where: { id: context.workspaceId },
    data: { ownMetaApp: false, metaAppCredentials: null },
  });
  return NextResponse.json({ success: true, data: await status(context.workspaceId) });
}
