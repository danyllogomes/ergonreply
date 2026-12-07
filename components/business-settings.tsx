"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { copyText, inputClass, money, primaryButtonClass, quietButtonClass } from "@/components/results-ui";

interface BusinessView {
  averageTicket: number | null;
  marginPct: number | null;
  maxCostPerClient: number | null;
  currency: string;
  updatedBy: string | null;
  updatedAt: string;
  numbersUrl: string;
  resultsUrl: string;
  conversions: { enabled: boolean; datasetId: string | null; hasToken: boolean; sent: number; failed: number; lastError: string | null };
}

const asInput = (value: number | null) => (value === null ? "" : String(value));
const asNumber = (value: string) => (value.trim() === "" ? null : Number(value.replace(",", ".")));

/**
 * What a sale is worth to each account, the two links for the client (fill in
 * the numbers, see the results) and sending results back to Meta.
 */
export function BusinessSettings({ instagramAccounts, canManage }: { instagramAccounts: AccountOption[]; canManage: boolean }) {
  const { t, locale } = useI18n();
  const [accountId, setAccountId] = useState(instagramAccounts[0]?.id ?? "");
  const [view, setView] = useState<BusinessView | null>(null);
  const [form, setForm] = useState({ averageTicket: "", marginPct: "", maxCostPerClient: "", currency: "BRL" });
  const [conversions, setConversions] = useState({ enabled: false, datasetId: "", token: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  function show(data: BusinessView) {
    setView(data);
    setForm({
      averageTicket: asInput(data.averageTicket),
      marginPct: asInput(data.marginPct),
      maxCostPerClient: asInput(data.maxCostPerClient),
      currency: data.currency,
    });
    setConversions({ enabled: data.conversions.enabled, datasetId: data.conversions.datasetId ?? "", token: "" });
  }

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    fetch(`/api/business?instagramAccountId=${accountId}`)
      .then((res) => res.json())
      .then((payload) => !cancelled && payload.success && show(payload.data))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  async function save(withConversions: boolean) {
    setBusy(withConversions ? "conversions" : "numbers");
    setMessage(null);
    const res = await fetch("/api/business", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instagramAccountId: accountId,
        averageTicket: asNumber(form.averageTicket),
        marginPct: asNumber(form.marginPct),
        maxCostPerClient: asNumber(form.maxCostPerClient),
        currency: form.currency,
        ...(withConversions
          ? { conversions: { enabled: conversions.enabled, datasetId: conversions.datasetId.trim() || null, token: conversions.token.trim() } }
          : {}),
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (payload.success) show(payload.data);
    setMessage({ ok: Boolean(payload.success), text: payload.success ? t("Saved.") : t((payload.error ?? "Could not save") as StaticMessageKey) });
    setBusy(null);
  }

  async function fetchDataset() {
    setBusy("dataset");
    setMessage(null);
    const res = await fetch("/api/business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instagramAccountId: accountId, action: "dataset" }),
    });
    const payload = await res.json().catch(() => ({}));
    if (payload.success) show(payload.data);
    setMessage({
      ok: Boolean(payload.success),
      text: payload.success ? t("Dataset found.") : t("Meta did not give the dataset: {reason}", { reason: payload.error ?? "" }),
    });
    setBusy(null);
  }

  async function copy(text: string, id: string) {
    if (await copyText(text)) {
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    }
  }

  if (instagramAccounts.length === 0) {
    return <section className="panel rounded p-6 text-sm text-muted">{t("Connect an Instagram account first.")}</section>;
  }

  const ticket = asNumber(form.averageTicket);
  const margin = asNumber(form.marginPct);
  const ceiling = asNumber(form.maxCostPerClient) ?? (ticket && margin ? (ticket * margin) / 100 : null);

  return (
    <>
      <section className="panel rounded p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{t("Business numbers")}</h2>
            <p className="mt-1 text-sm text-muted">
              {t("With the ticket and the margin, Tessera knows how much a client can cost in ads and judges each ad by it.")}
            </p>
          </div>
          {instagramAccounts.length > 1 && (
            <AccountSelect accounts={instagramAccounts} value={accountId} onChange={setAccountId} includeAll={false} />
          )}
        </div>
        {!view ? (
          <div className="mt-6 h-40" />
        ) : (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-medium text-muted">
                {t("Average ticket")}
                <input inputMode="decimal" className={inputClass} value={form.averageTicket} onChange={(event) => setForm({ ...form, averageTicket: event.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-medium text-muted">
                {t("Margin (%)")}
                <input inputMode="decimal" className={inputClass} value={form.marginPct} onChange={(event) => setForm({ ...form, marginPct: event.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-medium text-muted">
                {t("Most you accept paying in ads per client (optional)")}
                <input inputMode="decimal" className={inputClass} value={form.maxCostPerClient} onChange={(event) => setForm({ ...form, maxCostPerClient: event.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-medium text-muted">
                {t("Currency")}
                <select className={inputClass} value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
                  {["BRL", "USD", "EUR", "ARS", "MXN", "CLP", "COP", "PEN"].map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-3 text-sm">
              {ceiling
                ? t("One client can cost up to {value} in ads and still pay off.", { value: money(ceiling, form.currency, locale) })
                : t("Without these numbers, Tessera compares the ads only with each other.")}
            </p>
            {view.updatedBy === "client" && (
              <p className="mt-1 text-xs text-muted">
                {t("Filled in by the client on {date}.", { date: new Date(view.updatedAt).toLocaleDateString(locale) })}
              </p>
            )}
            <button type="button" className={`${primaryButtonClass} mt-4`} disabled={busy !== null} onClick={() => void save(false)}>
              {busy === "numbers" ? t("Saving...") : t("Save")}
            </button>

            <h3 className="mt-8 text-sm font-semibold">{t("Links for the client")}</h3>
            <p className="mt-1 text-xs text-muted">{t("The client opens them without logging in. Anyone with a link can open it.")}</p>
            <div className="mt-3 grid gap-3">
              {[
                ["numbers", t("Your numbers: the client fills in ticket and margin"), view.numbersUrl],
                ["results", t("Results: conversations, leads, clients and ad spend"), view.resultsUrl],
              ].map(([id, label, url]) => (
                <div key={id} className="grid gap-1">
                  <span className="text-xs font-medium text-muted">{label}</span>
                  <div className="flex min-w-0 items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded border border-border bg-surface-hover px-3 py-2 text-xs">{url}</code>
                    <button type="button" className={quietButtonClass} onClick={() => void copy(url, id)}>
                      {copied === id ? t("Copied") : t("Copy")}
                    </button>
                    <a href={url} target="_blank" rel="noreferrer" className={quietButtonClass}>
                      {t("Open")}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {message && !busy && (
          <p className={`mt-3 text-sm ${message.ok ? "text-success" : "text-error"}`} role="status">
            {message.text}
          </p>
        )}
      </section>

      {view && canManage && (
        <section className="panel rounded p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{t("Send results to Meta")}</h2>
              <p className="mt-1 text-sm text-muted">
                {t("Tells Meta which Direct conversations became a qualified lead or a sale (Conversions API), so the ads are measured by them.")}
              </p>
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center">
              <input
                type="checkbox"
                className="peer sr-only"
                aria-label={t("Send results to Meta")}
                checked={conversions.enabled}
                onChange={(event) => setConversions({ ...conversions, enabled: event.target.checked })}
              />
              <span className="relative h-6 w-11 rounded-full bg-border transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-success peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
            </label>
          </div>
          <div className="mt-5 grid gap-3">
            <label className="grid gap-1 text-xs font-medium text-muted">
              {t("Dataset ID")}
              <div className="flex gap-2">
                <input className={`${inputClass} min-w-0 flex-1`} value={conversions.datasetId} onChange={(event) => setConversions({ ...conversions, datasetId: event.target.value.replace(/\D/g, "") })} />
                <button type="button" className={quietButtonClass} disabled={busy !== null} onClick={() => void fetchDataset()}>
                  {busy === "dataset" ? t("Asking Meta...") : t("Get from Meta")}
                </button>
              </div>
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted">
              {view.conversions.hasToken ? t("Token (saved; fill in to replace)") : t("Token with instagram_manage_events (optional: by default the account's own)")}
              <input type="password" autoComplete="off" className={inputClass} value={conversions.token} onChange={(event) => setConversions({ ...conversions, token: event.target.value })} />
            </label>
          </div>
          <p className="mt-3 text-xs text-muted">
            {t("Events: QualifiedLead when the SDR or the CRM qualifies the lead, Purchase with the value when it becomes a client. Each one goes once. Meta optimizes ads that open Instagram Direct for conversations; these events measure them.")}
          </p>
          <p className="mt-2 text-xs text-muted">
            {t("{sent} sent, {failed} refused.", { sent: view.conversions.sent, failed: view.conversions.failed })}
            {view.conversions.lastError ? ` ${t("Last error: {reason}", { reason: view.conversions.lastError })}` : ""}
          </p>
          <button type="button" className={`${primaryButtonClass} mt-4`} disabled={busy !== null} onClick={() => void save(true)}>
            {busy === "conversions" ? t("Saving...") : t("Save")}
          </button>
        </section>
      )}
    </>
  );
}
