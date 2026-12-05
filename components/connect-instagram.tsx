"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n/provider";

/**
 * Every "Connect Instagram" entry point opens this dialog first, so the user
 * knows what the account needs and what Instagram will ask before leaving the
 * app. Continuing goes to /api/instagram/connect, which starts the login.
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
  const [leaving, setLeaving] = useState(false);
  const titleId = useId();
  const continueRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    continueRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const steps = [
    t("The account must be professional (Business or Creator). Personal accounts cannot connect."),
    t("You will go to Instagram to log in with the account you want to connect."),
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
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="w-full max-w-md rounded-lg border border-border bg-surface p-6 text-left shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id={titleId} className="text-base font-semibold text-foreground">
                {t("Connect Instagram")}
              </h2>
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
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded border border-border px-4 py-2 text-sm font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground"
                >
                  {t("Cancel")}
                </button>
                <a
                  ref={continueRef}
                  href="/api/instagram/connect"
                  onClick={() => setLeaving(true)}
                  aria-disabled={leaving}
                  className={`rounded bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${
                    leaving ? "pointer-events-none opacity-60" : ""
                  }`}
                >
                  {leaving ? t("Opening Instagram...") : t("Continue to Instagram")}
                </a>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
