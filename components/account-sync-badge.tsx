"use client";

/**
 * The connected profile in the header: its photo, and a gear that turns while
 * the last 30 days are being filled in. Clicking the gear fills them in again.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { GearIcon } from "@/components/icons";
import { ConnectInstagramButton } from "@/components/connect-instagram";
import { onCurrentAccountChange, readCurrentAccount, setCurrentAccount } from "@/lib/current-account";
import Link from "next/link";
import type { SyncAccount } from "@/app/api/instagram/sync/route";

function Avatar({ account, onBroken }: { account: SyncAccount; onBroken: () => void }) {
  const [broken, setBroken] = useState(false);
  if (account.picture && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Instagram's CDN link, signed and short-lived
      <img
        src={account.picture}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => {
          setBroken(true);
          onBroken();
        }}
        className="h-6 w-6 shrink-0 rounded-full object-cover ring-2 ring-surface"
      />
    );
  }
  return (
    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-note-peach text-[11px] font-semibold uppercase text-foreground ring-2 ring-surface">
      {account.username.charAt(0)}
    </span>
  );
}

/** `canAddAccount`: an agency, which may connect more than one account. */
export function AccountSyncBadge({ canAddAccount }: { canAddAccount: boolean }) {
  const { t, locale } = useI18n();
  const [accounts, setAccounts] = useState<SyncAccount[] | null>(null);
  const [justDone, setJustDone] = useState(false);
  const wasSyncing = useRef(false);
  const askedPicture = useRef(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser
    setCurrent(readCurrentAccount());
    return onCurrentAccountChange((id) => setCurrent(id));
  }, []);

  // Close the menu on a click outside it or on Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      // The connect window opened from the menu sits outside it: leave the menu be.
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  const refreshPicture = useCallback(() => {
    if (askedPicture.current) return;
    askedPicture.current = true;
    void fetch("/api/instagram/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ picture: true }),
    })
      .then(() => fetch("/api/instagram/sync", { cache: "no-store" }))
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) setAccounts(data.data);
      })
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch("/api/instagram/sync", { cache: "no-store" }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!data?.success) return;
    const list = data.data as SyncAccount[];
    const syncing = list.some((account) => account.syncing);
    if (wasSyncing.current && !syncing) {
      setJustDone(true);
      window.setTimeout(() => setJustDone(false), 6000);
    }
    wasSyncing.current = syncing;
    setAccounts(list);
    // Connected before the photo was kept: ask Instagram for it once.
    if (list.some((account) => !account.picture)) refreshPicture();
  }, [refreshPicture]);

  const syncing = accounts?.some((account) => account.syncing) ?? false;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first read of the server state
    void load();
  }, [load]);
  // Checked every few seconds while it runs, every minute otherwise.
  useEffect(() => {
    const timer = window.setInterval(() => void load(), syncing ? 4000 : 60_000);
    return () => window.clearInterval(timer);
  }, [load, syncing]);

  async function syncAgain() {
    if (syncing) return;
    setAccounts((list) => list?.map((account) => ({ ...account, syncing: true })) ?? list);
    wasSyncing.current = true;
    await fetch("/api/instagram/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    await load();
  }

  if (!accounts?.length) return null;
  const last = accounts
    .map((account) => account.syncedAt)
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(0);
  const lastLabel = last
    ? new Date(last).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  const limited = !syncing && accounts.some((account) => account.limited);
  const gearTitle = syncing
    ? t("Syncing the last 30 days from Instagram…")
    : limited
      ? t("Instagram limited the app during the last sync, so some messages were not brought in. Try again in about an hour.")
      : lastLabel
      ? t("Synced on {date}. Click to sync the last 30 days again.", { date: lastLabel })
      : t("Click to sync the last 30 days from Instagram.");

  const picked = accounts.find((account) => account.id === current) ?? (accounts.length === 1 ? accounts[0] : null);
  const shown = picked ? [picked] : accounts.slice(0, 3);
  function pick(id: string | null) {
    setCurrentAccount(id);
    setMenuOpen(false);
  }

  return (
    <div ref={menuRef} className="relative flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface py-1 pl-1 pr-1.5 text-sm text-muted">
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className="flex min-w-0 items-center gap-2 rounded-full py-0.5 pl-0.5 pr-1.5 hover:text-foreground"
      >
        <span className="flex -space-x-2">
          {shown.map((account) => (
            <Avatar key={`${account.id}:${account.picture ?? ""}`} account={account} onBroken={refreshPicture} />
          ))}
        </span>
        <span className="max-w-40 truncate">
          {picked ? `@${picked.username}` : t("{count} accounts", { count: accounts.length })}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden className={`h-3.5 w-3.5 shrink-0 transition-transform ${menuOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {menuOpen && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-2 w-64 rounded-[10px] border border-border-hover bg-surface p-1 text-sm shadow-[var(--shadow-float)]">
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-muted">{t("Connected accounts")}</p>
          {accounts.length > 1 && (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!picked}
              onClick={() => pick(null)}
              className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-foreground hover:bg-surface-hover"
            >
              <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-stone"><span className="h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-muted" /></span>
              <span className="flex-1">{t("All accounts")}</span>
              {!picked && <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>}
            </button>
          )}
          {accounts.map((account) => (
            <button
              key={account.id}
              type="button"
              role="menuitemradio"
              aria-checked={picked?.id === account.id}
              onClick={() => pick(account.id)}
              className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-foreground hover:bg-surface-hover"
            >
              <Avatar account={account} onBroken={refreshPicture} />
              <span className="min-w-0 flex-1 truncate">@{account.username}</span>
              {picked?.id === account.id && <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>}
            </button>
          ))}
          <div className="my-1.5 border-t border-border" />
          {canAddAccount && (
            <ConnectInstagramButton className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left font-medium text-accent hover:bg-surface-hover">
              <span className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-accent/50 text-base leading-none">+</span>
              {t("Connect a new account")}
            </ConnectInstagramButton>
          )}
          <Link
            href="/settings?tab=instagram"
            onClick={() => setMenuOpen(false)}
            className="block rounded-[7px] px-2.5 py-2 text-muted hover:bg-surface-hover hover:text-foreground"
          >
            {t("Manage accounts")}
          </Link>
        </div>
      )}
      {(syncing || justDone || limited) && (
        <span
          role="status"
          title={limited ? gearTitle : undefined}
          className={`hidden text-xs sm:inline ${syncing ? "text-accent-hover" : limited ? "text-warning" : "text-success"}`}
        >
          {syncing ? t("Syncing…") : limited ? t("Incomplete sync") : t("Up to date")}
        </span>
      )}
      <button
        type="button"
        onClick={() => void syncAgain()}
        disabled={syncing}
        title={gearTitle}
        aria-label={gearTitle}
        className={`grid h-6 w-6 place-items-center rounded-full transition-colors ${
          syncing ? "text-accent-hover" : "text-muted hover:bg-surface-hover hover:text-foreground"
        }`}
      >
        <GearIcon className={`h-4 w-4 ${syncing ? "sync-spin" : ""}`} />
      </button>
    </div>
  );
}
