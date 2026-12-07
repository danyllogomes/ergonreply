"use client";

import { useEffect, useState } from "react";
import { MetaAppSettings } from "@/components/meta-app-settings";
import { useI18n } from "@/lib/i18n/provider";

const ENDPOINT = "/api/workspace/meta-app";

/**
 * An agency's choice: connect Instagram through the platform's Meta app, or
 * through its own. Shown to the agency's owners and admins and to the
 * platform's super admin; the route answers 403 to anyone else, and then
 * nothing renders.
 */
export function AgencyMetaApp() {
  const { t } = useI18n();
  const [ownApp, setOwnApp] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(ENDPOINT)
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setOwnApp(Boolean(payload.data.ownApp));
      })
      .catch(() => undefined);
  }, []);

  if (ownApp === null) return null;

  async function choose(next: boolean) {
    if (next === ownApp || busy) return;
    if (
      !confirm(
        t("Accounts already connected keep using the app that connected them until you reconnect them. Change the app?")
      )
    ) {
      return;
    }
    setBusy(true);
    setError(false);
    const res = await fetch(ENDPOINT, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ownApp: next }),
    });
    const payload = await res.json().catch(() => ({ success: false }));
    setBusy(false);
    if (payload.success) setOwnApp(Boolean(payload.data.ownApp));
    else setError(true);
  }

  const options = [
    [false, t("Use the Tessera app"), t("Nothing to set up. Accounts connect through the platform's Meta app.")],
    [true, t("Use the agency's own app"), t("Accounts connect through a Meta app the agency owns and reviews.")],
  ] as const;

  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="panel-title">{t("Agency's Meta app")}</h2>
      <p className="mt-1 text-sm text-muted">
        {t("Choose which Meta app this agency's Instagram accounts connect through.")}
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup">
        {options.map(([value, title, hint]) => (
          <label
            key={String(value)}
            className={`cursor-pointer rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground ${
              ownApp === value ? "border-foreground bg-stone/50" : "border-border hover:border-border-hover"
            } ${busy ? "opacity-60" : ""}`}
          >
            <input
              type="radio"
              name="agency-meta-app"
              className="sr-only"
              checked={ownApp === value}
              disabled={busy}
              onChange={() => void choose(value)}
            />
            <span className="font-medium text-foreground">{title}</span>
            <span className="mt-0.5 block text-xs text-muted">{hint}</span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">
        {t("Changing the app takes effect on the next connection: reconnect each account to move it.")}
      </p>
      {error && <p className="mt-2 text-sm text-error">{t("Could not change the app. Try again.")}</p>}

      {ownApp && (
        <div className="mt-6 border-t border-border pt-5">
          <MetaAppSettings
            embedded
            endpoint={ENDPOINT}
            onRemoved={() => setOwnApp(false)}
          />
        </div>
      )}
    </section>
  );
}
