"use client";

import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/lib/account-actions";
import { useI18n } from "@/lib/i18n/provider";
import { useTheme, type Theme } from "@/components/dashboard-shell";

export interface AccountSummary {
  email: string;
  name: string | null;
  isAdmin: boolean;
  workspaceName: string;
  instagramAccountCount: number;
}

/** The row at the foot of the sidebar; opens a small card about the account. */
export default function AccountMenu({
  account,
  compact = false,
}: {
  account: AccountSummary;
  /** In the collapsed side menu (large screens): only the initial shows. */
  compact?: boolean;
}) {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [workspaces, setWorkspaces] = useState<{ id: string; name: string }[]>([]);
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const displayName = account.name?.trim() || account.email.split("@")[0];
  const initial = displayName.charAt(0) || "E";

  // The workspaces to switch between load when the card first opens.
  useEffect(() => {
    if (!open || workspaces.length) return;
    fetch("/api/workspaces")
      .then((res) => res.json())
      .then((payload) => {
        if (!payload.success) return;
        setWorkspaces(payload.data.workspaces);
        setCurrentWorkspaceId(payload.data.currentWorkspaceId);
      })
      .catch(() => undefined);
  }, [open, workspaces.length]);

  async function switchWorkspace(workspaceId: string) {
    setSwitching(true);
    const res = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId }),
    });
    if (res.ok) {
      window.location.assign("/dashboard");
    } else {
      setSwitching(false);
    }
  }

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

  return (
    <div ref={ref} className="relative border-t border-border px-3 py-3">
      {open && (
        <div
          role="dialog"
          aria-label={t("Account")}
          className={`rise absolute bottom-full left-3 right-3 z-10 mb-2 ${compact ? "lg:bottom-3 lg:left-full lg:right-auto lg:mb-0 lg:ml-2 lg:w-72" : ""} rounded-[10px] border border-border-hover bg-surface p-4 shadow-[var(--shadow-float)]`}
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-stone text-sm font-semibold uppercase text-foreground">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
              <p className="truncate text-xs text-muted">{account.email}</p>
            </div>
          </div>

          <dl className="mt-4 space-y-2 border-t border-border pt-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">{t("Workspace")}</dt>
              <dd className="min-w-0 truncate font-medium text-foreground">
                {workspaces.length > 1 ? (
                  <select
                    aria-label={t("Switch workspace")}
                    value={currentWorkspaceId ?? ""}
                    disabled={switching}
                    onChange={(event) => switchWorkspace(event.target.value)}
                    className="max-w-[11rem] truncate rounded-md border border-border bg-surface px-1.5 py-1 text-right text-xs font-medium text-foreground hover:border-border-hover disabled:opacity-60"
                  >
                    {workspaces.map((workspace) => (
                      <option key={workspace.id} value={workspace.id}>
                        {workspace.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  account.workspaceName
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">{t("Access")}</dt>
              <dd className="font-medium text-foreground">
                {account.isAdmin ? t("Super admin") : t("Member")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">{t("Instagram accounts")}</dt>
              <dd className="font-medium text-foreground">{account.instagramAccountCount}</dd>
            </div>
          </dl>

          <div className="mt-3 border-t border-border pt-3">
            <p className="text-xs text-muted">{t("Theme")}</p>
            <div role="radiogroup" aria-label={t("Theme")} className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-stone p-1">
              {(
                [
                  ["light", "Light"],
                  ["dark", "Dark"],
                  ["system", "System"],
                ] as const
              ).map(([value, name]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={theme === value}
                  onClick={() => setTheme(value as Theme)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium ${
                    theme === value ? "bg-surface text-foreground shadow-[0_1px_2px_rgb(31_34_38/0.08)]" : "text-muted hover:text-foreground"
                  }`}
                >
                  {t(name)}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 space-y-0.5 border-t border-border pt-2">
            <form action={signOutAction}>
              <button
                type="submit"
                className="w-full rounded-lg px-2 py-2 text-left text-sm text-error hover:bg-surface-hover"
              >
                {t("Sign out")}
              </button>
            </form>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={compact ? displayName : undefined}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-surface-hover ${compact ? "lg:justify-center" : ""} ${
          open ? "bg-surface-hover" : ""
        }`}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-stone text-xs font-semibold uppercase text-foreground">
          {initial}
        </span>
        <span className={`min-w-0 flex-1 ${compact ? "lg:hidden" : ""}`}>
          <span className="block truncate text-sm font-medium text-foreground">{displayName}</span>
          <span className="block truncate text-xs text-muted">{account.workspaceName}</span>
        </span>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 shrink-0 text-muted ${compact ? "lg:hidden" : ""}`} aria-hidden="true">
          <path d="m5 6 3-3 3 3M5 10l3 3 3-3" />
        </svg>
      </button>
    </div>
  );
}
