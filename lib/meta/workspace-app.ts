import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import {
  loadMetaApp,
  META_APP_FIELDS,
  type MetaAppField,
  type MetaAppValues,
  type MetaLoginKind,
} from "@/lib/meta/app-settings";
import { decryptToken, encryptToken } from "@/lib/meta/oauth";

/**
 * The Meta app an Instagram connection goes through. Every workspace uses the
 * platform's app, except an agency that chose to use its own: then its
 * accounts log in, exchange tokens and send their events through that app.
 */
export interface MetaApp {
  /** The agency's own app, not the platform's. */
  own: boolean;
  unified: boolean;
  values: MetaAppValues;
}

/** The platform's app, as loadMetaApp() left it in the environment. */
export function platformMetaApp(): MetaApp {
  const values: MetaAppValues = {};
  for (const name of META_APP_FIELDS) {
    const value = process.env[name];
    if (value) values[name] = value;
  }
  return { own: false, unified: Boolean(values.META_LOGIN_CONFIG_ID), values };
}

/** Whether a connection can start with this app: every value its login needs exists. */
export function metaAppReady(app: MetaApp): boolean {
  const v = app.values;
  return app.unified
    ? Boolean(v.META_APP_ID && v.FACEBOOK_APP_SECRET && v.META_LOGIN_CONFIG_ID)
    : Boolean(v.INSTAGRAM_APP_ID && v.INSTAGRAM_APP_SECRET);
}

/** One of the app's values, or an error naming what is missing. */
export function metaAppValue(app: MetaApp, name: MetaAppField): string {
  const value = app.values[name];
  if (!value) {
    throw new Error(
      app.own
        ? `The agency's Meta app is missing ${name}. Fill it in under Settings > Instagram.`
        : `Missing required environment variable: ${name}`
    );
  }
  return value;
}

export function readWorkspaceMetaValues(encrypted: string | null): MetaAppValues {
  if (!encrypted) return {};
  try {
    const parsed = JSON.parse(decryptToken(encrypted)) as Record<string, unknown>;
    const values: MetaAppValues = {};
    for (const name of META_APP_FIELDS) {
      if (typeof parsed[name] === "string" && parsed[name]) values[name] = parsed[name] as string;
    }
    return values;
  } catch {
    console.error("[Meta] A workspace's saved app credentials could not be read.");
    return {};
  }
}

function agencyApp(values: MetaAppValues): MetaApp {
  return { own: true, unified: Boolean(values.META_LOGIN_CONFIG_ID), values };
}

/** The app a workspace connects through now. */
export async function workspaceMetaApp(workspaceId: string): Promise<MetaApp> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { isAgency: true, ownMetaApp: true, metaAppCredentials: true },
  });
  if (workspace?.isAgency && workspace.ownMetaApp) {
    return agencyApp(readWorkspaceMetaValues(workspace.metaAppCredentials));
  }
  await loadMetaApp({ fresh: true });
  return platformMetaApp();
}

/**
 * The agency app whose webhook a request came to. It is read even when the
 * agency went back to the platform's app: accounts it connected before still
 * send their events here until they reconnect.
 */
export async function agencyWebhookApp(workspaceId: string): Promise<MetaApp | null> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { metaAppCredentials: true },
  });
  const values = readWorkspaceMetaValues(workspace?.metaAppCredentials ?? null);
  return Object.keys(values).length ? agencyApp(values) : null;
}

/**
 * Save an agency's app, for one kind of login. A blank secret keeps the one
 * already saved; a webhook verify token is made the first time.
 */
export async function saveWorkspaceMetaApp(
  workspaceId: string,
  login: MetaLoginKind,
  input: MetaAppValues
): Promise<MetaAppValues> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { metaAppCredentials: true },
  });
  const before = readWorkspaceMetaValues(workspace?.metaAppCredentials ?? null);
  const keep = (name: MetaAppField) => input[name]?.trim() || before[name];
  const names: MetaAppField[] =
    login === "unified"
      ? ["META_LOGIN_CONFIG_ID", "META_APP_ID", "FACEBOOK_APP_SECRET"]
      : ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"];
  const next: MetaAppValues = {};
  for (const name of names) {
    const value = keep(name);
    if (value) next[name] = value;
  }
  next.WEBHOOK_VERIFY_TOKEN = before.WEBHOOK_VERIFY_TOKEN || randomBytes(18).toString("hex");
  await prisma.workspace.update({
    where: { id: workspaceId },
    data: { metaAppCredentials: encryptToken(JSON.stringify(next)) },
  });
  return next;
}
