"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import Select from "@/components/ui/select";

type Key = { id: string; name: string; expiresAt: string; revokedAt: string | null };

export default function IntegrationsPage() {
  const { t, locale } = useI18n();
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState("");
  const [days, setDays] = useState(30);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/integrations/keys");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setKeys(data.keys);
  }

  useEffect(() => { void Promise.resolve().then(load).catch(e => setNotice(e.message)); }, []);

  async function create() {
    if (!window.confirm(t("Create a read-only workspace key for {days} days? Anyone with this key can read your campaigns.", { days }))) return;
    setBusy(true); setToken(""); setNotice("");
    try {
      const response = await fetch("/api/integrations/keys", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, days, scopes: ["campaigns:read"] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setToken(data.token);
      await load();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  async function revoke(key: Key) {
    if (!window.confirm(t("Revoke this key? Connected clients will lose access immediately."))) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/integrations/keys?id=${encodeURIComponent(key.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error);
      setToken("");
      await load();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  return <div className="max-w-3xl space-y-6">
    <div>
      <h2 className="page-title">{t("API & MCP")}</h2>
      <p className="mt-2 max-w-[65ch] text-[15px] text-muted">{t("Workspace-scoped, read-only keys. No key can modify campaigns or send messages. Only admins and owners can manage keys.")}</p>
    </div>
    {notice && <p role="alert" className="panel border-l-[3px] border-l-error px-4 py-3 text-sm text-error">{notice}</p>}
    <section className="panel space-y-4 p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="key-name" className="field-label">{t("Key name")}</label>
          <input id="key-name" maxLength={100} disabled={busy} className="ui-field h-10 w-full px-3 text-sm" value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="key-days" className="field-label">{t("Key lifetime")}</label>
          <Select
            id="key-days"
            disabled={busy}
            value={String(days)}
            onChange={next => setDays(Number(next))}
            options={[30, 60, 90].map(value => ({ value: String(value), label: t("{days} days", { days: value }) }))}
            className="w-full"
          />
        </div>
      </div>
      <button disabled={busy || !name.trim()} onClick={create} className="btn btn-primary">{t("Create key for {days} days", { days })}</button>
      {token && <div role="status" className="space-y-3 rounded-[10px] bg-stone p-4">
        <p className="text-sm text-foreground">{t("Shown once. Store securely; never put keys in URLs, screenshots or shared code.")}</p>
        <input aria-label={t("New service key")} type="password" readOnly value={token} className="ui-field h-10 w-full px-3 font-mono text-sm" />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary" onClick={() => navigator.clipboard.writeText(token).catch(() => setNotice(t("Could not copy key. Use a secure HTTPS connection.")))}>{t("Copy")}</button>
          <button className="btn text-muted hover:text-foreground" onClick={() => setToken("")}>{t("Hide key")}</button>
        </div>
      </div>}
    </section>
    <section className="panel">
      <h3 className="panel-title border-b border-border px-5 py-4 sm:px-6">{t("API keys")}</h3>
      {keys.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-muted">{t("No keys yet. Create one above to connect a client.")}</p>
      ) : (
        <ul>{keys.map(key => <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5 last:border-0 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{key.name}</p>
            <p className="mt-0.5 text-xs text-muted"><code>campaigns:read</code>, {t("Expires: {date}", { date: new Date(key.expiresAt).toLocaleDateString(locale) })}</p>
          </div>
          {key.revokedAt ? <span className="tag text-muted">{t("Revoked")}</span> : <button disabled={busy} onClick={() => revoke(key)} className="btn btn-secondary h-8 text-error">{t("Revoke key")}</button>}
        </li>)}</ul>
      )}
    </section>
    <section className="panel space-y-2 p-5 text-sm sm:p-6">
      <h3 className="panel-title">{t("Connection")}</h3>
      <p>MCP <code className="rounded bg-stone px-1.5 py-0.5">/api/mcp</code>, REST <code className="rounded bg-stone px-1.5 py-0.5">/api/v1/campaigns</code></p>
      <p className="text-muted">{t("Streamable HTTP with an Authorization: Bearer header. This server does not provide OAuth; use a client that supports custom headers.")}</p>
    </section>
  </div>;
}
