"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

type Login = "instagram" | "unified";
type FieldName =
  | "INSTAGRAM_APP_ID"
  | "INSTAGRAM_APP_SECRET"
  | "META_LOGIN_CONFIG_ID"
  | "META_APP_ID"
  | "FACEBOOK_APP_SECRET"
  | "WEBHOOK_VERIFY_TOKEN";

interface Status {
  admin: boolean;
  login: Login;
  ready: boolean;
  fields: Record<FieldName, { source: "server" | "saved" | null; shown: string | null }>;
  redirectUri: string;
  webhookUrl: string;
}

const inputClass =
  "w-full rounded border border-border bg-surface px-4 py-2 text-sm text-foreground outline-none transition-colors focus:border-accent/40 disabled:opacity-60";
const SECRETS: FieldName[] = ["INSTAGRAM_APP_SECRET", "FACEBOOK_APP_SECRET"];

/**
 * Where the installation's administrator saves the Meta app's credentials, so
 * connecting Instagram needs no access to the server. Renders nothing for
 * anyone else: the route answers 403.
 */
export function MetaAppSettings({
  embedded = false,
  onReady,
}: {
  /** Inside the Connect Instagram dialog: no panel around it, no heading. */
  embedded?: boolean;
  onReady?: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [login, setLogin] = useState<Login>("unified");
  const [values, setValues] = useState<Partial<Record<FieldName, string>>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  function adopt(data: Status, keepLogin = false) {
    setStatus(data);
    if (!keepLogin) {
      // New apps only offer Unified login, so that is the form to start from
      // unless Instagram login values already exist.
      setLogin(data.fields.INSTAGRAM_APP_ID.source ? data.login : "unified");
    }
    const next: Partial<Record<FieldName, string>> = {};
    for (const [name, field] of Object.entries(data.fields) as [FieldName, Status["fields"][FieldName]][]) {
      if (field.source === "saved" && !SECRETS.includes(name)) next[name] = field.shown ?? "";
    }
    setValues(next);
  }

  useEffect(() => {
    fetch("/api/instagram/app")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success && payload.data.admin) adopt(payload.data);
      })
      .catch(() => undefined);
  }, []);

  if (!status) return null;

  const fields: Array<{ name: FieldName; label: string; help: string }> =
    login === "unified"
      ? [
          { name: "META_APP_ID", label: t("App ID"), help: t("In Meta: App settings > Basic.") },
          { name: "FACEBOOK_APP_SECRET", label: t("App secret"), help: t("In Meta: App settings > Basic > App secret.") },
          { name: "META_LOGIN_CONFIG_ID", label: t("Login configuration ID"), help: t("In Meta: Instagram > API setup with Unified login > Configurations.") },
        ]
      : [
          { name: "INSTAGRAM_APP_ID", label: t("Instagram app ID"), help: t("In Meta: Instagram > API setup with Instagram login.") },
          { name: "INSTAGRAM_APP_SECRET", label: t("Instagram app secret"), help: t("In Meta: Instagram > API setup with Instagram login.") },
        ];

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const body: Record<string, string> = { login };
    for (const field of fields) body[field.name] = (values[field.name] ?? "").trim();
    const res = await fetch("/api/instagram/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await res.json().catch(() => ({ success: false }));
    setBusy(false);
    if (payload.data) adopt(payload.data, true);
    if (payload.success) {
      // The page may still carry the "app not configured" notice in its URL.
      if (window.location.search.includes("instagram=misconfigured")) {
        router.replace(window.location.pathname, { scroll: false });
      }
      onReady?.();
      return setNote({ ok: true, text: t("Saved. You can connect Instagram now.") });
    }
    setNote({
      ok: false,
      text:
        payload.error === "secret"
          ? t("Fill in the app secret too.")
          : t("Check the values: IDs have only digits, and the secret has only letters a to f and digits."),
    });
  }

  async function remove() {
    if (!confirm(t("Remove the saved Meta app details? New Instagram connections stop working until they are saved again."))) return;
    setBusy(true);
    setNote(null);
    const res = await fetch("/api/instagram/app", { method: "DELETE" });
    const payload = await res.json().catch(() => ({ success: false }));
    setBusy(false);
    if (payload.success) adopt(payload.data);
  }

  function copy(text: string) {
    void navigator.clipboard?.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied(null), 1500);
  }

  const token = status.fields.WEBHOOK_VERIFY_TOKEN;
  const toCopy = [
    { label: t("Redirect URI (OAuth)"), value: status.redirectUri },
    { label: t("Webhook callback URL"), value: status.webhookUrl },
    ...(token.source === "saved" && token.shown
      ? [{ label: t("Webhook verify token"), value: token.shown }]
      : []),
  ];
  const anySaved = Object.values(status.fields).some((field) => field.source === "saved");

  return (
    <section id={embedded ? undefined : "meta-app"} className={embedded ? "" : "panel rounded p-4 sm:p-6"}>
      {!embedded && <h2 className="text-base font-semibold">{t("Meta app")}</h2>}
      <p className="mt-1 text-sm text-muted">
        {t("The details of your app at developers.facebook.com, needed to connect Instagram accounts. Secrets are stored encrypted and never shown again.")}
      </p>
      <p className={`mt-3 text-sm font-medium ${status.ready ? "text-success" : "text-warning"}`}>
        {status.ready ? t("App configured. Instagram accounts can connect.") : t("App not configured yet.")}
      </p>

      <form onSubmit={save} className="mt-5 space-y-4">
        <fieldset>
          <legend className="text-sm font-medium text-foreground">{t("How your app logs in")}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(
              [
                ["unified", t("Unified login"), t("Apps created from October 2026.")],
                ["instagram", t("Instagram login"), t("Older apps.")],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={value}
                className={`cursor-pointer rounded border p-3 text-sm transition-colors ${
                  login === value ? "border-accent/60 bg-accent/5" : "border-border hover:border-border-hover"
                }`}
              >
                <input
                  type="radio"
                  name="meta-login"
                  className="sr-only"
                  checked={login === value}
                  onChange={() => setLogin(value)}
                />
                <span className="font-medium text-foreground">{title}</span>
                <span className="mt-0.5 block text-xs text-muted">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {fields.map((field) => {
          const state = status.fields[field.name];
          const secret = SECRETS.includes(field.name);
          const fromServer = state.source === "server";
          return (
            <label key={field.name} className="block">
              <span className="text-sm font-medium text-foreground">{field.label}</span>
              <input
                type={secret ? "password" : "text"}
                inputMode={secret ? undefined : "numeric"}
                autoComplete="off"
                disabled={fromServer}
                value={fromServer ? "" : (values[field.name] ?? "")}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                placeholder={
                  fromServer
                    ? t("Set on the server: {hint}", { hint: state.shown ?? "" })
                    : secret && state.source === "saved"
                      ? t("Saved: {hint}. Leave blank to keep it.", { hint: state.shown ?? "" })
                      : ""
                }
                className={`${inputClass} mt-1`}
              />
              <span className="mt-1 block text-xs text-muted">{field.help}</span>
            </label>
          );
        })}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {busy ? t("Saving...") : t("Save")}
          </button>
          {anySaved && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground disabled:opacity-50"
            >
              {t("Remove saved details")}
            </button>
          )}
        </div>
        {note && <p className={`text-sm ${note.ok ? "text-success" : "text-error"}`}>{note.text}</p>}
      </form>

      <div className="mt-6 border-t border-border pt-4">
        <p className="text-sm font-medium text-foreground">{t("To paste into Meta")}</p>
        <p className="mt-1 text-xs text-muted">
          {t("Meta asks for these when you set up the login and the webhook.")}
        </p>
        <dl className="mt-3 space-y-3">
          {toCopy.map((item) => (
            <div key={item.label} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <dt className="shrink-0 text-xs text-muted sm:w-44">{item.label}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-surface-hover px-2 py-1 text-xs">{item.value}</code>
                <button
                  type="button"
                  onClick={() => copy(item.value)}
                  className="shrink-0 rounded-lg border border-border px-3 py-1 text-xs font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground"
                >
                  {copied === item.value ? t("Copied") : t("Copy")}
                </button>
              </dd>
            </div>
          ))}
        </dl>
        {token.source === "server" && (
          <p className="mt-3 text-xs text-muted">{t("The webhook verify token is set on the server.")}</p>
        )}
        {token.source === null && (
          <p className="mt-3 text-xs text-muted">{t("The webhook verify token appears here after you save.")}</p>
        )}
      </div>
    </section>
  );
}
