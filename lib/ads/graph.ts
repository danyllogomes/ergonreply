import { getMetaGraphApiVersion } from "@/lib/env";

/** Meta's Graph API for ads: graph.facebook.com, with a Facebook user or system user token. */
export function graphUrl(path: string, params: Record<string, string | number | undefined> = {}): string {
  const url = new URL(`https://graph.facebook.com/${getMetaGraphApiVersion()}/${path.replace(/^\//, "")}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

export class GraphError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    readonly status?: number,
  ) {
    super(message);
  }
  /** Meta is throttling the app or the ad account: worth trying later. */
  get throttled(): boolean {
    return this.code === 4 || this.code === 17 || this.code === 32 || this.code === 613 || this.code === 80004;
  }
  /** The token no longer works: the person has to connect again. */
  get expired(): boolean {
    return this.code === 190 || this.code === 102;
  }
}

async function parse<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_user_msg?: string } };
  if (!response.ok || data.error) {
    const error = data.error ?? {};
    throw new GraphError(error.error_user_msg || error.message || `Meta answered ${response.status}`, error.code, response.status);
  }
  return data as T;
}

export async function graphGet<T>(path: string, token: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const response = await fetch(graphUrl(path, { ...params, access_token: token || undefined }), {
    signal: AbortSignal.timeout(30_000),
  });
  return parse<T>(response);
}

export async function graphPost<T>(path: string, token: string, body: Record<string, unknown>): Promise<T> {
  const form = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined) continue;
    form.set(key, typeof value === "string" ? value : JSON.stringify(value));
  }
  form.set("access_token", token);
  const response = await fetch(graphUrl(path), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(30_000),
  });
  return parse<T>(response);
}

/** Every page of a list, up to `max` items. */
export async function graphList<T>(path: string, token: string, params: Record<string, string | number | undefined>, max = 2000): Promise<T[]> {
  const items: T[] = [];
  let page = await graphGet<{ data?: T[]; paging?: { next?: string } }>(path, token, { limit: 200, ...params });
  for (;;) {
    items.push(...(page.data ?? []));
    const next = page.paging?.next;
    if (!next || items.length >= max) break;
    page = await parse<{ data?: T[]; paging?: { next?: string } }>(await fetch(next, { signal: AbortSignal.timeout(30_000) }));
  }
  return items.slice(0, max);
}
