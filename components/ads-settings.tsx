"use client";
import Checkbox from "@/components/ui/checkbox";

import Select from "@/components/ui/select";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import type { AccountOption } from "@/components/account-select";

// The app's field and button look (globals.css, .app-theme). results-ui keeps
// its own strings for the public results pages.
const inputClass = "ui-field h-10 px-3 text-sm disabled:opacity-60";
const primaryButtonClass = "btn btn-primary";
const quietButtonClass = "btn btn-secondary h-8 px-3 text-xs";

interface Link {
  id: string;
  adAccountId: string;
  name: string;
  currency: string;
  instagramAccountId: string | null;
  instagram: string | null;
  mode: "RECOMMEND" | "APPROVE" | "AUTO";
  dailySpendCap: number | null;
  maxIncreasePct: number;
  autoCampaignIds: string[];
  syncedAt: string | null;
  syncError: string | null;
  tokenExpiresAt: string | null;
  campaigns: Array<{ id: string; name: string; status: string }>;
}

interface AdsView {
  ready: boolean;
  canManage: boolean;
  links: Link[];
  login: { id: string; accounts: Array<{ id: string; name: string; currency: string; status: number; business: string | null; connected: boolean }> } | null;
}

const MODES = [
  ["RECOMMEND", "Only recommend", "Tessera suggests; you act in Ads Manager."],
  ["APPROVE", "Act with approval", "Each recommendation gets an Apply button. Nothing changes without your click."],
  ["AUTO", "Automatic within limits", "Tessera pauses and adjusts budgets by itself in the campaigns you choose, and tells you what it did."],
] as const;

const LOGIN_PROBLEMS: Record<string, string> = {
  "no-app": "The Meta app is not set up in this installation.",
  forbidden: "Only workspace admins can connect ad accounts.",
  expired: "The login took too long. Try again.",
  denied: "The Facebook login was cancelled.",
  failed: "Meta did not finish the login.",
};

/** Meta ad accounts: connect, pick which Instagram account each serves, and how Tessera may act. */
export function AdsSettings({ instagramAccounts }: { instagramAccounts: AccountOption[] }) {
  const { t, locale } = useI18n();
  const [view, setView] = useState<AdsView | null>(null);
  // Back from a Facebook login that did not finish.
  const [problem, setProblem] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const failed = params.get("ads");
    return failed ? `${t((LOGIN_PROBLEMS[failed] ?? LOGIN_PROBLEMS.failed) as StaticMessageKey)} ${params.get("reason") ?? ""}`.trim() : null;
  });
  const [picks, setPicks] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const login = params.get("adsLogin");
    return fetch(`/api/ads/accounts${login ? `?login=${encodeURIComponent(login)}` : ""}`)
      .then((res) => res.json())
      .then((payload) => payload.success && setView(payload.data))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(method: string, url: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await res.json().catch(() => ({}));
    if (!payload.success) setProblem(t((payload.error ?? "Could not save") as StaticMessageKey));
    return Boolean(payload.success);
  }

  async function connectPicked() {
    if (!view?.login) return;
    const accounts = Object.entries(picks)
      .filter(([, value]) => value !== undefined)
      .map(([adAccountId, instagramAccountId]) => ({ adAccountId, instagramAccountId }));
    if (accounts.length === 0) return;
    setBusy("connect");
    if (await send("POST", "/api/ads/accounts", { loginId: view.login.id, accounts })) {
      const url = new URL(window.location.href);
      url.searchParams.delete("adsLogin");
      window.history.replaceState(null, "", url);
      setPicks({});
      await load();
    }
    setBusy(null);
  }

  async function update(link: Link, changes: Partial<Link>) {
    setView((current) => current && { ...current, links: current.links.map((item) => (item.id === link.id ? { ...item, ...changes } : item)) });
    await send("PATCH", "/api/ads/accounts", { id: link.id, ...changes });
  }

  async function sync(link: Link) {
    setBusy(`sync:${link.id}`);
    setProblem(null);
    await send("POST", "/api/ads/sync", { id: link.id });
    await load();
    setBusy(null);
  }

  async function remove(link: Link) {
    if (!confirm(t("Disconnect {name}? Its numbers and recommendations leave Tessera.", { name: link.name }))) return;
    await send("DELETE", `/api/ads/accounts?id=${link.id}`);
    await load();
  }

  if (!view) return <section className="panel h-64 rounded p-6" />;

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="panel-title">{t("Meta ads")}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("Connect the ad accounts to see spend and cost per lead and per client of each ad, and get recommendations.")}
          </p>
        </div>
        {view.canManage && view.ready && (
          <a href="/api/ads/connect" className={`${view.links.length ? "btn btn-secondary" : primaryButtonClass} shrink-0`}>
            {view.links.length ? t("Connect more") : t("Connect ad account")}
          </a>
        )}
      </div>
      {!view.ready && <p className="mt-3 text-sm text-warning">{t((LOGIN_PROBLEMS["no-app"]) as StaticMessageKey)}</p>}
      <p className="mt-3 text-xs text-muted">
        {t("Until Meta approves the app for ads, only people with a role in the Meta app can connect, and only their own ad accounts.")}
      </p>
      {problem && (
        <p className="mt-3 text-sm text-error" role="alert">
          {problem}
        </p>
      )}

      {view.login && (
        <div className="mt-5 rounded-[10px] border border-border-hover p-4">
          <p className="text-sm font-semibold">{t("Which ad accounts should Tessera read?")}</p>
          {view.login.accounts.length === 0 && <p className="mt-2 text-sm text-muted">{t("This login sees no ad account.")}</p>}
          <ul className="-mx-2 mt-2 grid gap-1">
            {view.login.accounts.map((account) => {
              const picked = picks[account.id] !== undefined;
              return (
                <li key={account.id} className="flex flex-wrap items-center justify-between gap-2 pr-2">
                  <Checkbox
                    className="min-w-0 flex-1"
                    checked={picked}
                    onChange={(checked) =>
                      setPicks((current) => {
                        const next = { ...current };
                        if (checked) next[account.id] = instagramAccounts[0]?.id ?? null;
                        else delete next[account.id];
                        return next;
                      })
                    }
                    label={account.name}
                    description={[
                      account.id,
                      account.currency,
                      account.business,
                      account.status !== 1 ? t("inactive") : null,
                      account.connected ? t("connected") : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  />
                  {picked && (
                    <Select
                      size="sm"
                      value={picks[account.id] ?? ""}
                      onChange={(next) => setPicks((current) => ({ ...current, [account.id]: next || null }))}
                      aria-label={t("Instagram account these ads are for")}
                      options={[
                        ...instagramAccounts.map((item) => ({ value: item.id, label: `@${item.username}` })),
                        { value: "", label: t("No Instagram account") },
                      ]}
                      className="min-w-48"
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" className={`${primaryButtonClass} mt-4`} disabled={busy !== null || Object.keys(picks).length === 0} onClick={() => void connectPicked()}>
            {busy === "connect" ? t("Connecting...") : t("Connect selected")}
          </button>
        </div>
      )}

      <div className="mt-6 space-y-6">
        {view.links.map((link) => (
          <div key={link.id} className="border-t border-border pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{link.name}</p>
                <p className="text-xs text-muted">
                  {link.adAccountId} · {link.currency}
                  {" · "}
                  {link.syncError === "token-expired"
                    ? t("access expired: connect again")
                    : link.syncError
                      ? t("last read failed: {reason}", { reason: link.syncError })
                      : link.syncedAt
                        ? t("read on {date}", { date: new Date(link.syncedAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })
                        : t("reading for the first time...")}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" className={quietButtonClass} disabled={busy !== null} onClick={() => void sync(link)}>
                  {busy === `sync:${link.id}` ? t("Reading...") : t("Read now")}
                </button>
                {view.canManage && (
                  <button type="button" className={quietButtonClass} onClick={() => void remove(link)}>
                    {t("Disconnect")}
                  </button>
                )}
              </div>
            </div>

            <label className="mt-4 grid gap-1 text-xs font-medium text-muted">
              {t("Instagram account these ads are for")}
              <Select
                aria-label={t("Instagram account these ads are for")}
                value={link.instagramAccountId ?? ""}
                disabled={!view.canManage}
                onChange={(next) => void update(link, { instagramAccountId: next || null })}
                options={[
                  ...instagramAccounts.map((item) => ({ value: item.id, label: `@${item.username}` })),
                  { value: "", label: t("No Instagram account") },
                ]}
                className="w-full"
              />
            </label>

            <fieldset className="mt-4 grid gap-2">
              <legend className="field-label mb-1.5">{t("What Tessera may do")}</legend>
              {MODES.map(([id, label, hint]) => (
                <label key={id} className={`flex cursor-pointer gap-3 rounded-lg border px-3 py-2 transition-colors ${link.mode === id ? "border-foreground bg-stone/50" : "border-border hover:border-border-hover"}`}>
                  <input
                    type="radio"
                    name={`mode-${link.id}`}
                    checked={link.mode === id}
                    disabled={!view.canManage}
                    onChange={() => void update(link, { mode: id })}
                    className="mt-1 accent-[var(--color-foreground)]"
                  />
                  <span>
                    <span className="block text-sm font-medium">{t(label)}</span>
                    <span className="block text-xs text-muted">{t(hint)}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            {link.mode === "AUTO" && (
              <div className="mt-4 grid gap-3 rounded-lg border border-border p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-medium text-muted">
                    {t("Daily spend cap of the account ({currency})", { currency: link.currency })}
                    <input
                      type="number"
                      min={0}
                      className={inputClass}
                      defaultValue={link.dailySpendCap ?? ""}
                      disabled={!view.canManage}
                      onBlur={(event) => void update(link, { dailySpendCap: event.target.value ? Number(event.target.value) : null })}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-muted">
                    {t("Most a budget may grow per day (%)")}
                    <input
                      type="number"
                      min={1}
                      max={50}
                      className={inputClass}
                      defaultValue={link.maxIncreasePct}
                      disabled={!view.canManage}
                      onBlur={(event) => void update(link, { maxIncreasePct: Math.min(50, Math.max(1, Number(event.target.value) || 20)) })}
                    />
                  </label>
                </div>
                <div>
                  <p className="field-label">{t("Campaigns the automatic mode may change")}</p>
                  {link.campaigns.length === 0 && <p className="mt-1 text-xs text-muted">{t("Read the account first.")}</p>}
                  <div role="group" aria-label={t("Campaigns the automatic mode may change")} className="-mx-1.5 mt-1 grid max-h-56 gap-0.5 overflow-y-auto">
                    {link.campaigns.map((campaign) => (
                      <Checkbox
                        key={campaign.id}
                        dense
                        disabled={!view.canManage}
                        checked={link.autoCampaignIds.includes(campaign.id)}
                        onChange={(checked) =>
                          void update(link, {
                            autoCampaignIds: checked
                              ? [...link.autoCampaignIds, campaign.id]
                              : link.autoCampaignIds.filter((id) => id !== campaign.id),
                          })
                        }
                        label={
                          <>
                            {campaign.name}
                            {campaign.status !== "ACTIVE" && <span className="ml-2 text-xs text-muted">{campaign.status.toLowerCase()}</span>}
                          </>
                        }
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-muted">
                  {t("By itself it only pauses and changes budgets. Copying an ad set always waits for you. Every action can be undone for 24 hours.")}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
