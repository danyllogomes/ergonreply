"use client";

/**
 * The connected profile in the header: its photo, and a gear that turns while
 * the last 30 days are being filled in. Clicking the gear fills them in again.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { GearIcon } from "@/components/icons";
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

export function AccountSyncBadge() {
  const { t, locale } = useI18n();
  const [accounts, setAccounts] = useState<SyncAccount[] | null>(null);
  const [justDone, setJustDone] = useState(false);
  const wasSyncing = useRef(false);
  const askedPicture = useRef(false);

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

  return (
    <div className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-surface py-1 pl-1.5 pr-1.5 text-sm text-muted">
      <span className="flex -space-x-2">
        {accounts.slice(0, 3).map((account) => (
          <Avatar key={`${account.id}:${account.picture ?? ""}`} account={account} onBroken={refreshPicture} />
        ))}
      </span>
      <span className="max-w-40 truncate">
        {accounts.length > 1 ? t("{count} accounts", { count: accounts.length }) : `@${accounts[0].username}`}
      </span>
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
