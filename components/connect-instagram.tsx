"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MetaAppSettings } from "@/components/meta-app-settings";
import { useI18n } from "@/lib/i18n/provider";

/**
 * Every "Connect Instagram" entry point opens this dialog first. It checks
 * that the Meta app is configured: if not, an administrator fills it in right
 * here instead of being bounced to an error. The login itself opens in a new
 * tab, and the page reloads when the user comes back to this one.
 */
export function ConnectInstagramButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState<{ ready: boolean; admin: boolean } | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/instagram/app")
      .then((res) => res.json())
      .then((payload) => {
        if (cancelled) return;
        // If the check itself fails, let the login try: its own check answers.
        setApp(payload.success ? payload.data : { ready: true, admin: false });
      })
      .catch(() => !cancelled && setApp({ ready: true, admin: false }));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelled = true;
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  function close() {
    setOpen(false);
    setApp(null);
  }

  // The login runs in another tab; when the user returns, show what changed.
  function leftForInstagram() {
    close();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", onVisible);
      // Connected: the dashboard. Not connected: Settings, where the reason is.
      fetch("/api/dashboard/stats")
        .then((res) => res.json())
        .then((payload) =>
          window.location.assign(payload?.data?.instagramAccounts?.length ? "/dashboard" : "/settings"),
        )
        .catch(() => window.location.assign("/settings"));
    };
    document.addEventListener("visibilitychange", onVisible);
  }

  const steps = [
    t("The account must be professional (Business or Creator). Personal accounts cannot connect."),
    t("The login opens in a new tab. Enter with the account you want to connect."),
    t("Accept every permission Instagram asks for: messages, comments and insights. Without them, campaigns and the SDR do not work."),
  ];

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={close}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-surface p-6 text-left shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id={titleId} className="text-base font-semibold text-foreground">
                {t("Connect Instagram")}
              </h2>

              {!app && <p className="mt-4 text-sm text-muted">{t("Loading...")}</p>}

              {app && !app.ready && app.admin && (
                <>
                  <p className="mt-1 text-sm font-medium text-warning">
                    {t("First, fill in your Meta app's details. You only do this once.")}
                  </p>
                  <MetaAppSettings embedded onReady={() => setApp({ ready: true, admin: true })} />
                </>
              )}

              {app && !app.ready && !app.admin && (
                <p className="mt-3 text-sm text-foreground">
                  {t("The Meta app is not configured yet. Ask an administrator of this installation to fill it in under Settings.")}
                </p>
              )}

              {app?.ready && (
                <>
                  <p className="mt-1 text-sm text-muted">
                    {t("Before you continue, check these three points.")}
                  </p>
                  <ol className="mt-4 space-y-3">
                    {steps.map((step, index) => (
                      <li key={step} className="flex gap-3 text-sm text-foreground">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-semibold text-accent">
                          {index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={close}
                  className="rounded border border-border px-4 py-2 text-sm font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground"
                >
                  {app?.ready ? t("Cancel") : t("Close")}
                </button>
                {app?.ready && (
                  <a
                    href="/api/instagram/connect"
                    target="_blank"
                    rel="noopener"
                    onClick={leftForInstagram}
                    className="rounded bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    {t("Continue in a new tab")}
                  </a>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
