import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { decryptToken, encryptToken } from "@/lib/meta/oauth";

/**
 * The Meta app's credentials, saved by the installation's administrator in
 * Settings instead of in the server's environment.
 *
 * The rest of the code reads these names from process.env, so loadMetaApp()
 * copies the saved values there. A name the server's own environment already
 * defines is left alone: the environment wins over what was saved.
 */
export const META_APP_FIELDS = [
  "INSTAGRAM_APP_ID",
  "INSTAGRAM_APP_SECRET",
  "META_LOGIN_CONFIG_ID",
  "META_APP_ID",
  "FACEBOOK_APP_SECRET",
  "WEBHOOK_VERIFY_TOKEN",
] as const;
export type MetaAppField = (typeof META_APP_FIELDS)[number];
export type MetaAppValues = Partial<Record<MetaAppField, string>>;

const SECRET_FIELDS: readonly MetaAppField[] = ["INSTAGRAM_APP_SECRET", "FACEBOOK_APP_SECRET"];
const SETTING = "meta-app";

// Each process re-reads the saved values after a minute, so a change reaches
// every one of them without a restart.
const KEEP_MS = 60_000;
let loadedAt = 0;
// Names the server's environment defined before anything was copied into it.
let fromServer: Set<MetaAppField> | null = null;
let applied = new Set<MetaAppField>();

function serverNames(): Set<MetaAppField> {
  if (!fromServer) {
    fromServer = new Set(META_APP_FIELDS.filter((name) => Boolean(process.env[name])));
  }
  return fromServer;
}

/** What the environment should hold, given what the server and the saved values define. */
export function mergeMetaApp(
  server: ReadonlySet<MetaAppField>,
  saved: MetaAppValues,
): MetaAppValues {
  const merged: MetaAppValues = {};
  for (const name of META_APP_FIELDS) {
    const value = saved[name];
    if (value && !server.has(name)) merged[name] = value;
  }
  return merged;
}

async function readSaved(): Promise<MetaAppValues> {
  const row = await prisma.instanceSetting.findUnique({ where: { key: SETTING } });
  if (!row) return {};
  try {
    const parsed = JSON.parse(decryptToken(row.value)) as Record<string, unknown>;
    const values: MetaAppValues = {};
    for (const name of META_APP_FIELDS) {
      if (typeof parsed[name] === "string" && parsed[name]) values[name] = parsed[name] as string;
    }
    return values;
  } catch {
    console.error("[Meta] The saved app credentials could not be read.");
    return {};
  }
}

function apply(saved: MetaAppValues) {
  const merged = mergeMetaApp(serverNames(), saved);
  for (const name of applied) {
    if (!(name in merged)) delete process.env[name];
  }
  applied = new Set();
  for (const name of META_APP_FIELDS) {
    const value = merged[name];
    if (value) {
      process.env[name] = value;
      applied.add(name);
    }
  }
  loadedAt = Date.now();
}

/**
 * Make the saved credentials visible to the code that reads process.env.
 * `fresh` skips the one-minute memory: starting or finishing a connection must
 * see what the administrator saved a moment ago, on whichever instance it lands.
 */
export async function loadMetaApp(options: { fresh?: boolean } = {}): Promise<void> {
  serverNames();
  if (!options.fresh && Date.now() - loadedAt < KEEP_MS) return;
  try {
    apply(await readSaved());
  } catch (error) {
    console.error("[Meta] Could not load the saved app credentials:", error);
  }
}

export type MetaLoginKind = "instagram" | "unified";

export interface MetaAppStatus {
  login: MetaLoginKind;
  /** True when a connection can start: every value the chosen login needs exists. */
  ready: boolean;
  fields: Record<MetaAppField, { source: "server" | "saved" | null; shown: string | null }>;
}

export async function metaAppStatus(): Promise<MetaAppStatus> {
  const server = serverNames();
  const saved = await readSaved();
  apply(saved);
  const fields = {} as MetaAppStatus["fields"];
  for (const name of META_APP_FIELDS) {
    const value = server.has(name) ? process.env[name] : saved[name];
    const source = server.has(name) ? "server" : saved[name] ? "saved" : null;
    // A secret is never sent back; an ID or the verify token is, so the
    // administrator can copy it into Meta's dashboard.
    const shown = !value
      ? null
      : SECRET_FIELDS.includes(name) || source === "server"
        ? `…${value.slice(-4)}`
        : value;
    fields[name] = { source, shown };
  }
  const has = (name: MetaAppField) => fields[name].source !== null;
  const login: MetaLoginKind = has("META_LOGIN_CONFIG_ID") ? "unified" : "instagram";
  const ready =
    login === "unified"
      ? has("META_APP_ID") && has("FACEBOOK_APP_SECRET")
      : has("INSTAGRAM_APP_ID") && has("INSTAGRAM_APP_SECRET");
  return { login, ready, fields };
}

/**
 * Save the credentials of one kind of login. A blank secret keeps the one
 * already saved. The other login's values are dropped, since which login is
 * used follows from which values exist.
 */
export async function saveMetaApp(login: MetaLoginKind, input: MetaAppValues): Promise<void> {
  const before = await readSaved();
  const keep = (name: MetaAppField) => input[name]?.trim() || before[name];
  const next: MetaAppValues = {};
  const names: MetaAppField[] =
    login === "unified"
      ? ["META_LOGIN_CONFIG_ID", "META_APP_ID", "FACEBOOK_APP_SECRET"]
      : ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"];
  for (const name of names) {
    const value = keep(name);
    if (value) next[name] = value;
  }
  // Meta asks for a verify token when the webhook is registered. Make one the
  // first time, unless the server's environment already has it.
  const token = keep("WEBHOOK_VERIFY_TOKEN");
  if (token) next.WEBHOOK_VERIFY_TOKEN = token;
  else if (!serverNames().has("WEBHOOK_VERIFY_TOKEN")) {
    next.WEBHOOK_VERIFY_TOKEN = randomBytes(18).toString("hex");
  }

  const value = encryptToken(JSON.stringify(next));
  await prisma.instanceSetting.upsert({
    where: { key: SETTING },
    create: { key: SETTING, value },
    update: { value },
  });
  apply(next);
}

export async function removeMetaApp(): Promise<void> {
  await prisma.instanceSetting.deleteMany({ where: { key: SETTING } });
  apply({});
}
