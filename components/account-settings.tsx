"use client";

import Select from "@/components/ui/select";
import { useEffect, useState } from "react";
import { signOutAction } from "@/lib/account-actions";
import { useI18n } from "@/lib/i18n/provider";

const MIN_PASSWORD_LENGTH = 8;

export interface Account {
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
  soleWorkspaces: string[];
}

// The app's field and button look (globals.css, .app-theme). results-ui keeps
// its own strings for the public results pages.
const inputClass = "ui-field h-10 px-3 text-sm disabled:opacity-60";
const primaryButtonClass = "btn btn-primary";
const quietButtonClass = "btn btn-secondary h-8 px-3 text-xs";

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
    <section className="panel p-5 sm:p-6">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="panel-title">{t("Your account")}</h2>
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

function UserAdministration({ selfEmail }: { selfEmail: string | null }) {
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

  async function deleteUser(user: ManagedUser) {
    const who = user.name ?? user.email ?? "";
    const message = user.soleWorkspaces.length
      ? t("Delete {user}? Their workspace {workspaces} and everything in it (Instagram, campaigns, contacts) will be deleted too. This cannot be undone.", {
          user: who,
          workspaces: user.soleWorkspaces.join(", "),
        })
      : t("Delete {user}? They lose access right away. This cannot be undone.", { user: who });
    if (!confirm(message)) return;
    setNotice(null);
    setBusy(`delete:${user.id}`);
    const payload = await send("/api/users", "DELETE", { userId: user.id });
    if (payload.success) {
      setUsers(payload.data.users);
      setNotice(t("User deleted."));
    } else {
      alert(t("Could not delete user."));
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
    <section className="panel p-5 sm:p-6">
      <h2 className="panel-title">{t("Users")}</h2>
      <p className="mt-1 mb-6 text-sm text-muted">
        {t("Only instance administrators can create and delete users, reset passwords and open any workspace.")}
      </p>

      <div className="space-y-3">
        {users.map((user) => (
          <div key={user.id} className="border-b border-border py-3 last:border-0">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {user.name ?? user.email}
                  {user.isAdmin && (
                    <span className="tag ml-2 text-muted">
                      {t("Administrator")}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted">
                  {user.email} · {user.workspaceName ?? t("No workspace")}
                  {user.role ? ` · ${label(user.role)}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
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
                {user.email !== selfEmail && (
                  <button
                    type="button"
                    onClick={() => deleteUser(user)}
                    disabled={busy === `delete:${user.id}`}
                    className={`${quietButtonClass} text-error hover:bg-error/5`}
                  >
                    {busy === `delete:${user.id}` ? t("Deleting...") : t("Delete")}
                  </button>
                )}
              </div>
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
        <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
          {t("Workspace")}
          <Select
            aria-label={t("Where the person goes")}
            value={placement}
            onChange={(next) => setPlacement(next as typeof placement)}
            options={[
              { value: "mine:MEMBER", label: t("Add to my workspace"), hint: t("Member") },
              { value: "mine:ADMIN", label: t("Add to my workspace"), hint: t("Admin") },
              { value: "own", label: t("Separate workspace") },
            ]}
            className="w-full min-w-0"
          />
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
    <section className="panel p-5 sm:p-6">
      <h2 className="panel-title">{t("Artificial intelligence (Claude)")}</h2>
      <p className="mt-1 text-sm text-muted">
        {t("Your Claude key, stored encrypted.")}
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
/** One part of the account settings, for its own tab on the settings page. */
export function AccountSettings({ part, account }: { part: "account" | "users" | "ai"; account: Account }) {
  if (part === "account") return <OwnPassword account={account} />;
  if (!account.isAdmin) return null;
  return part === "users" ? <UserAdministration selfEmail={account.email} /> : <ClaudeKey />;
}
