"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import { copyText, inputClass, primaryButtonClass, quietButtonClass } from "@/components/results-ui";

interface CrmView {
  enabled: boolean;
  outboundUrl: string;
  sendOn: string[];
  key: string | null;
  returnUrl: string;
  deliveries: Array<{
    id: string;
    direction: "OUT" | "IN";
    event: string;
    ok: boolean;
    httpStatus: number | null;
    response: string | null;
    username: string | null;
    payload: unknown;
    createdAt: string;
  }>;
}

const EVENTS = [
  ["QUALIFIED", "When the SDR qualifies the lead"],
  ["NEEDS_HUMAN", "When the SDR passes to a person"],
  ["NEW", "Every new conversation"],
] as const;

const RETURN_EXAMPLE = `{
  "lead_id": "<lead_id enviado pela Tessera>",
  "status": "cliente",
  "valor": 189000,
  "motivo": ""
}`;

/**
 * The generic CRM integration: where Tessera posts each lead, and the address
 * and key the CRM uses to say what became of it.
 */
export function CrmSettings() {
  const { t, locale } = useI18n();
  const [view, setView] = useState<CrmView | null>(null);
  const [draft, setDraft] = useState<{ enabled: boolean; outboundUrl: string; sendOn: string[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);

  function show(data: CrmView) {
    setView(data);
    setDraft({ enabled: data.enabled, outboundUrl: data.outboundUrl, sendOn: data.sendOn });
  }

  useEffect(() => {
    fetch("/api/crm")
      .then((res) => res.json())
      .then((payload) => payload.success && show(payload.data))
      .catch(() => undefined);
  }, []);

  async function call(method: "PUT" | "POST", body: unknown, label: string) {
    setBusy(label);
    setMessage(null);
    try {
      const res = await fetch("/api/crm", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await res.json();
      if (!payload.success) {
        setMessage({ ok: false, text: t((payload.error ?? "Could not save") as StaticMessageKey) });
        return;
      }
      show(payload.data);
      if (label === "test") {
        const test = payload.data.test as { ok: boolean; status: number | null; response: string };
        setMessage({
          ok: test.ok,
          text: test.ok
            ? t("The CRM accepted the test lead ({status}).", { status: test.status ?? "" })
            : t("The CRM did not accept it: {reason}", { reason: test.status ? `HTTP ${test.status}` : test.response }),
        });
      } else {
        setMessage({ ok: true, text: t("Saved.") });
      }
    } finally {
      setBusy(null);
    }
  }

  async function copy(text: string, id: string) {
    if (await copyText(text)) {
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    }
  }

  if (!view || !draft) return <section className="panel h-64 rounded p-6" />;
  const canManage = view.key !== null;

  return (
    <section className="panel rounded p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t("CRM")}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("Tessera sends each lead to your CRM, and your CRM tells Tessera when it became a client or was lost. Works with any CRM that has webhooks or automations, and with Zapier or Make.")}
          </p>
        </div>
        <label className="inline-flex shrink-0 cursor-pointer items-center">
          <input
            type="checkbox"
            className="peer sr-only"
            aria-label={t("Send leads to the CRM")}
            checked={draft.enabled}
            disabled={!canManage}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
          />
          <span className="relative h-6 w-11 rounded-full bg-border transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-success peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
        </label>
      </div>

      <h3 className="mt-6 text-sm font-semibold">{t("1. Tessera → CRM")}</h3>
      <label className="mt-2 grid gap-1 text-xs font-medium text-muted">
        {t("Address that receives the leads (webhook of the CRM, Zapier or Make)")}
        <input
          type="url"
          value={draft.outboundUrl}
          disabled={!canManage}
          placeholder="https://hooks.zapier.com/hooks/catch/…"
          onChange={(event) => setDraft({ ...draft, outboundUrl: event.target.value })}
          className={`${inputClass} w-full min-w-0`}
        />
      </label>
      <fieldset className="mt-3 grid gap-2">
        <legend className="text-xs font-medium text-muted">{t("When to send")}</legend>
        {EVENTS.map(([id, label]) => (
          <label key={id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.sendOn.includes(id)}
              disabled={!canManage}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  sendOn: event.target.checked ? [...draft.sendOn, id] : draft.sendOn.filter((item) => item !== id),
                })
              }
            />
            {t(label)}
          </label>
        ))}
      </fieldset>
      <p className="mt-3 text-xs text-muted">
        {t("Each lead goes as JSON with its code (lead_id), Instagram, WhatsApp, the SDR's summary and answers, and the ad or campaign it came from. The x-tessera-signature header carries an HMAC-SHA256 of the body made with your key.")}
      </p>
      {canManage && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={primaryButtonClass} disabled={busy !== null} onClick={() => void call("PUT", draft, "save")}>
            {busy === "save" ? t("Saving...") : t("Save")}
          </button>
          <button
            type="button"
            className={quietButtonClass}
            disabled={busy !== null || !view.outboundUrl}
            onClick={() => void call("POST", { action: "test" }, "test")}
          >
            {busy === "test" ? t("Sending...") : t("Send a test lead")}
          </button>
        </div>
      )}
      {message && (
        <p className={`mt-3 text-sm ${message.ok ? "text-success" : "text-error"}`} role="status">
          {message.text}
        </p>
      )}

      <h3 className="mt-8 text-sm font-semibold">{t("2. CRM → Tessera")}</h3>
      <p className="mt-1 text-xs text-muted">
        {t("In your CRM, create an automation for when the deal changes stage that POSTs this JSON to the address below, with your key.")}
      </p>
      <div className="mt-3 grid gap-2">
        <CopyLine label={t("Address")} value={view.returnUrl} copied={copied === "url"} onCopy={() => void copy(view.returnUrl, "url")} />
        {canManage && view.key && (
          <CopyLine
            label={t("Key (header x-tessera-key, or ?key= in the address)")}
            value={view.key}
            secret
            copied={copied === "key"}
            onCopy={() => void copy(view.key!, "key")}
          />
        )}
      </div>
      <pre className="mt-3 overflow-x-auto rounded border border-border bg-surface-hover p-3 text-xs">{RETURN_EXAMPLE}</pre>
      <p className="mt-2 text-xs text-muted">
        {t("status: novo, qualificado, no_crm, em_negociacao, cliente or perdido. valor (the sale) and motivo (why it was lost) are optional. Without the lead_id, Tessera looks the lead up by instagram or telefone.")}
      </p>
      {canManage && (
        <button
          type="button"
          className={`${quietButtonClass} mt-3`}
          disabled={busy !== null}
          onClick={() => confirm(t("Make a new key? The CRM will have to use the new one.")) && void call("POST", { action: "rotate" }, "rotate")}
        >
          {t("Make a new key")}
        </button>
      )}

      <h3 className="mt-8 text-sm font-semibold">{t("Last deliveries")}</h3>
      {view.deliveries.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t("Nothing sent or received yet.")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border text-sm">
          {view.deliveries.map((delivery) => (
            <li key={delivery.id} className="py-2">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 text-left"
                onClick={() => setOpened(opened === delivery.id ? null : delivery.id)}
              >
                <span className="min-w-0 truncate">
                  <span className={`mr-2 inline-block h-2 w-2 rounded-full ${delivery.ok ? "bg-success" : "bg-error"}`} />
                  {delivery.direction === "OUT" ? "→" : "←"} {delivery.event}
                  {delivery.username && <span className="ml-2 text-muted">@{delivery.username}</span>}
                  {delivery.httpStatus !== null && <span className="ml-2 text-muted">HTTP {delivery.httpStatus}</span>}
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {new Date(delivery.createdAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
              </button>
              {opened === delivery.id && (
                <pre className="mt-2 max-h-64 overflow-auto rounded border border-border bg-surface-hover p-3 text-xs">
                  {JSON.stringify(delivery.payload, null, 2)}
                  {delivery.response ? `\n\n${delivery.response}` : ""}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CopyLine({ label, value, onCopy, copied, secret = false }: { label: string; value: string; onCopy: () => void; copied: boolean; secret?: boolean }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(!secret);
  return (
    <div className="grid gap-1">
      <span className="text-xs font-medium text-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded border border-border bg-surface-hover px-3 py-2 text-xs">
          {visible ? value : "•".repeat(24)}
        </code>
        {secret && (
          <button type="button" className={quietButtonClass} onClick={() => setVisible(!visible)}>
            {visible ? t("Hide") : t("Show")}
          </button>
        )}
        <button type="button" className={quietButtonClass} onClick={onCopy}>
          {copied ? t("Copied") : t("Copy")}
        </button>
      </div>
    </div>
  );
}
