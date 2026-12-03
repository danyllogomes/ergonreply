"use client";

import { useEffect, useState } from "react";
import { signOutAction } from "@/lib/account-actions";
import { useI18n } from "@/lib/i18n/provider";

const MIN_PASSWORD_LENGTH = 8;

interface Account {
  email: string | null;
  name: string | null;
  isAdmin: boolean;
}

interface ManagedUser {
  id: string;
  email: string | null;
  name: string | null;
  isAdmin: boolean;
  workspaceName: string | null;
  role: "OWNER" | "ADMIN" | "MEMBER" | null;
}

const inputClass =
  "rounded border border-border bg-surface px-4 py-2 text-sm text-foreground outline-none transition-colors focus:border-accent/40";
const primaryButtonClass =
  "rounded bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50";
const quietButtonClass =
  "rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground disabled:opacity-50";

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({ success: false }));
}

function OwnPassword({ account }: { account: Account }) {
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    setBusy(true);
    const payload = await send("/api/account", "POST", {
      currentPassword,
      newPassword,
    });
    if (payload.success) {
      // The change ended this session too, so go back through the login page.
      await signOutAction();
      return;
    }
    setFailed(true);
    setBusy(false);
  }

  return (
    <section className="panel rounded p-4 sm:p-6">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t("Your account")}</h2>
          <p className="mt-1 truncate text-sm text-muted">{account.email}</p>
        </div>
        <form action={signOutAction}>
          <button type="submit" className={quietButtonClass}>
            {t("Sign out")}
          </button>
        </form>
      </div>

      <form onSubmit={changePassword} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-medium text-muted">
          {t("Current password")}
          <input
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            className={inputClass}
            required
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          {t("New password")}
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            className={inputClass}
            required
          />
        </label>
        <p className="text-xs text-muted sm:col-span-2">
          {t("At least 8 characters.")}
        </p>
        {failed && (
          <p className="text-sm text-error sm:col-span-2" role="alert">
            {t("Could not change password. Check your current password.")}
          </p>
        )}
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? t("Saving...") : t("Change password")}
          </button>
        </div>
      </form>
    </section>
  );
}

function UserAdministration() {
  const { t, label } = useI18n();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [placement, setPlacement] = useState<"mine:MEMBER" | "mine:ADMIN" | "own">(
    "mine:MEMBER"
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetting, setResetting] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState(false);

  useEffect(() => {
    fetch("/api/users")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setUsers(payload.data.users);
      })
      .catch(() => undefined);
  }, []);

  async function createUser(event: React.FormEvent) {
    event.preventDefault();
    setCreateError(null);
    setNotice(null);
    setBusy("create");
    const [target, role] = placement.split(":");
    const payload = await send("/api/users", "POST", {
      email,
      name: name || undefined,
      password,
      placement: target,
      role: role ?? "MEMBER",
    });
    if (payload.success) {
      setUsers(payload.data.users);
      setEmail("");
      setName("");
      setPassword("");
      setNotice(t("User created."));
    } else {
      setCreateError(
        payload.error === "email_taken"
          ? t("A user with this email already exists.")
          : t("Could not create user.")
      );
    }
    setBusy(null);
  }

  async function submitReset(event: React.FormEvent, userId: string) {
    event.preventDefault();
    setResetError(false);
    setNotice(null);
    setBusy(`reset:${userId}`);
    const payload = await send("/api/users", "PATCH", {
      userId,
      password: resetPassword,
    });
    if (payload.success) {
      setResetting(null);
      setResetPassword("");
      setNotice(t("Password updated."));
    } else {
      setResetError(true);
    }
    setBusy(null);
  }

  return (
    <section className="panel rounded p-4 sm:p-6">
      <h2 className="text-base font-semibold">{t("Users")}</h2>
      <p className="mt-1 mb-6 text-sm text-muted">
        {t("Only instance administrators can create users and reset passwords.")}
      </p>

      <div className="space-y-3">
        {users.map((user) => (
          <div key={user.id} className="border-b border-border py-3 last:border-0">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {user.name ?? user.email}
                  {user.isAdmin && (
                    <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-xs font-semibold text-muted">
                      {t("Administrator")}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted">
                  {user.email} · {user.workspaceName ?? t("No workspace")}
                  {user.role ? ` · ${label(user.role)}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetting(resetting === user.id ? null : user.id);
                  setResetPassword("");
                  setResetError(false);
                }}
                className={quietButtonClass}
              >
                {t("Reset password")}
              </button>
            </div>

            {resetting === user.id && (
              <form
                onSubmit={(event) => submitReset(event, user.id)}
                className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]"
              >
                <label className="grid gap-1 text-xs font-medium text-muted">
                  {t("New password for {email}", { email: user.email ?? "" })}
                  <input
                    type="password"
                    value={resetPassword}
                    onChange={(event) => setResetPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    className={inputClass}
                    required
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy === `reset:${user.id}`}
                  className={`${primaryButtonClass} self-end`}
                >
                  {busy === `reset:${user.id}` ? t("Saving...") : t("Reset password")}
                </button>
                {resetError && (
                  <p className="text-sm text-error sm:col-span-2" role="alert">
                    {t("Could not reset password.")}
                  </p>
                )}
              </form>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={createUser}
        className="mt-6 grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
      >
        <label className="grid gap-1 text-xs font-medium text-muted">
          {t("Email")}
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="off"
            className={inputClass}
            required
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          {t("Name (optional)")}
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          {t("Initial password")}
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            className={inputClass}
            required
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted">
          {t("Workspace")}
          <select
            value={placement}
            onChange={(event) =>
              setPlacement(event.target.value as typeof placement)
            }
            className={inputClass}
          >
            <option value="mine:MEMBER">
              {t("Add to my workspace")} · {t("Member")}
            </option>
            <option value="mine:ADMIN">
              {t("Add to my workspace")} · {t("Admin")}
            </option>
            <option value="own">{t("Separate workspace")}</option>
          </select>
        </label>
        <p className="text-xs text-muted sm:col-span-2">
          {t("At least 8 characters.")}
        </p>
        {createError && (
          <p className="text-sm text-error sm:col-span-2" role="alert">
            {createError}
          </p>
        )}
        {notice && (
          <p className="text-sm text-success sm:col-span-2" role="status">
            {notice}
          </p>
        )}
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy === "create"}
            className={primaryButtonClass}
          >
            {busy === "create" ? t("Saving...") : t("Create user")}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Where the administrator saves the Claude key that powers the AI helpers. */
function ClaudeKey() {
  const { t } = useI18n();
  const [status, setStatus] = useState<{ configured: boolean; hint: string | null } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/ai/key")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setStatus(payload.data);
      })
      .catch(() => undefined);
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const payload = await send("/api/ai/key", "POST", { key });
    setBusy(false);
    if (payload.success) {
      setStatus(payload.data);
      setKey("");
      return setNote({ ok: true, text: t("Key saved and working.") });
    }
    setNote({
      ok: false,
      text:
        payload.error === "invalid"
          ? t("Claude did not accept this key. Check that you copied it whole.")
          : payload.error === "no-credit"
            ? t("The key is valid, but its Anthropic account has no credit. Add credit there and save again.")
            : t("Could not check the key right now. Try again in a moment."),
    });
  }

  async function remove() {
    if (!confirm(t("Remove the Claude key? The AI helpers stop working until a new one is saved."))) return;
    setBusy(true);
    setNote(null);
    const payload = await send("/api/ai/key", "DELETE", {});
    setBusy(false);
    if (payload.success) setStatus(payload.data);
  }

  if (!status) return null;

  return (
    <section className="panel rounded p-4 sm:p-6">
      <h2 className="text-base font-semibold">{t("Artificial intelligence (Claude)")}</h2>
      <p className="mt-1 text-sm text-muted">
        {t("The AI helpers use your own Claude key from Anthropic. It is stored encrypted and is never shown again.")}
      </p>
      <p className={`mt-3 text-sm font-medium ${status.configured ? "text-success" : "text-warning"}`}>
        {status.configured && status.hint
          ? t("Key saved: {hint}", { hint: status.hint })
          : t("No key saved. The AI helpers are off.")}
      </p>
      <form onSubmit={save} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="sk-ant-..."
          aria-label={t("Claude API key")}
          autoComplete="off"
          className={`${inputClass} min-w-0 flex-1`}
        />
        <button type="submit" disabled={busy || key.trim().length < 20} className={primaryButtonClass}>
          {busy ? t("Checking...") : t("Save key")}
        </button>
        {status.configured && (
          <button type="button" onClick={remove} disabled={busy} className={quietButtonClass}>
            {t("Remove key")}
          </button>
        )}
      </form>
      {note && (
        <p className={`mt-3 text-sm ${note.ok ? "text-success" : "text-error"}`}>{note.text}</p>
      )}
    </section>
  );
}

/** The signed-in user's password and sign-out, plus user administration. */
export function AccountSettings() {
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    fetch("/api/account")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setAccount(payload.data);
      })
      .catch(() => undefined);
  }, []);

  if (!account) return null;

  return (
    <>
      <OwnPassword account={account} />
      {account.isAdmin && <UserAdministration />}
      {account.isAdmin && <ClaudeKey />}
    </>
  );
}
