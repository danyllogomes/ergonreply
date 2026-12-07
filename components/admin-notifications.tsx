"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

interface AdminNotification {
  id: string;
  kind: string;
  userEmail: string | null;
  workspaceName: string | null;
  readAt: string | null;
  createdAt: string;
}

/**
 * The instance administrator's bell in the top bar: who asked to buy what.
 * It checks every minute; opening it marks everything read.
 */
export function AdminNotifications() {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch("/api/admin/notifications", { cache: "no-store" })
        .then((res) => res.json())
        .then((payload) => {
          if (cancelled || !payload.success) return;
          setItems(payload.data.notifications);
          setUnread(payload.data.unread);
        })
        .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setUnread(0);
      void fetch("/api/admin/notifications", { method: "POST" }).catch(() => undefined);
    }
  }

  function describe(item: AdminNotification) {
    const who = item.userEmail ?? t("Someone");
    return item.kind === "results_interest"
      ? t("{who} wants to buy the Results AI agents", { who })
      : item.kind;
  }

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? t("Notifications ({count} new)", { count: unread }) : t("Notifications")}
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-border-hover hover:text-foreground"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-[18px] w-[18px]">
          <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2H4.5l1.5-2Z" />
          <path d="M10 20.5a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold tabular-nums text-on-accent">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("Notifications")}
          className="rise absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[10px] border border-border-hover bg-surface p-2 shadow-[var(--shadow-float)]"
        >
          <p className="px-2.5 pb-2 pt-1.5 text-xs font-semibold text-muted">{t("Notifications")}</p>
          {items.length ? (
            <ul className="max-h-96 space-y-0.5 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id} className="rounded-[7px] px-2.5 py-2 hover:bg-surface-hover">
                  <p className="flex items-start gap-2 text-sm text-foreground">
                    {!item.readAt && <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />}
                    <span>{describe(item)}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {item.workspaceName ? `${item.workspaceName} · ` : ""}
                    {new Date(item.createdAt).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2.5 pb-3 text-sm text-muted">{t("Nothing new.")}</p>
          )}
        </div>
      )}
    </div>
  );
}
