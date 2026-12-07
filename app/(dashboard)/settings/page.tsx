"use client";

import LanguageSwitcher from "@/components/language-switcher";
import { useI18n } from "@/lib/i18n/provider";
import { Suspense, useEffect, useState } from "react";
import type { AccountOption } from "@/components/account-select";
import { InstagramConnectNotice } from "@/components/instagram-connect-notice";
import { AccountSettings, type Account } from "@/components/account-settings";
import { MetaAppSettings } from "@/components/meta-app-settings";
import { ConnectInstagramButton } from "@/components/connect-instagram";
import { CrmSettings } from "@/components/crm-settings";
import { AdsSettings } from "@/components/ads-settings";
import { BusinessSettings } from "@/components/business-settings";

interface SettingsData {
  workspace: {
    name: string;
    dmsSentThisPeriod: number;
  };
  instagramAccount: {
    id: string;
    username: string;
    instagramId: string;
    tokenExpiresAt: string | null;
    webhookSubscribed: boolean;
  } | null;
  instagramAccounts: Array<
    AccountOption & {
      provider?: "META" | "ZERNIO";
      tokenExpiresAt: string | null;
      webhookSubscribed: boolean;
    }
  >;
}

interface WorkspaceMembersData {
  currentUserRole: "OWNER" | "ADMIN" | "MEMBER";
  members: Array<{
    id: string;
    role: "OWNER" | "ADMIN" | "MEMBER";
    createdAt: string;
    user: {
      id: string;
      email: string | null;
      name: string | null;
    };
  }>;
  invitations: Array<{
    id: string;
    email: string;
    role: "OWNER" | "ADMIN" | "MEMBER";
    inviteUrl: string;
    expiresAt: string;
  }>;
}

const TABS = [
  ["general", "General"],
  ["instagram", "Instagram"],
  ["integrations", "Integrations"],
  ["business", "Business"],
  ["team", "Team"],
  ["ai", "Artificial intelligence"],
  ["usage", "Usage"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function SettingsPage() {
  const { t, label, locale } = useI18n();
  const [data, setData] = useState<SettingsData | null>(null);
  const [membersData, setMembersData] = useState<WorkspaceMembersData | null>(
    null,
  );
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("general");

  useEffect(() => {
    // Coming back from connecting Instagram, or asked for a tab by link.
    const params = new URLSearchParams(window.location.search);
    const asked = TABS.find(([id]) => id === params.get("tab"))?.[0];
    const fromConnect = params.has("instagram") || params.has("zernio");
    // Back from the Facebook login of the ad accounts.
    const fromAds = params.has("adsLogin") || params.has("ads");
    Promise.all([
      fetch("/api/dashboard/stats").then((res) => res.json()),
      fetch("/api/workspace/members").then((res) => res.json()),
      fetch("/api/account").then((res) => res.json()),
    ])
      .then(([statsPayload, membersPayload, accountPayload]) => {
        if (statsPayload.success) setData(statsPayload.data);
        if (membersPayload.success) setMembersData(membersPayload.data);
        if (accountPayload.success) setAccount(accountPayload.data);
        const noInstagram =
          statsPayload.success && !statsPayload.data?.instagramAccounts?.length;
        setTab(asked ?? (fromAds ? "integrations" : fromConnect || noInstagram ? "instagram" : "general"));
      })
      .finally(() => setLoading(false));
  }, []);

  function openTab(id: Tab) {
    setTab(id);
    const url = new URL(window.location.href);
    url.search = id === "general" ? "" : `?tab=${id}`;
    window.history.replaceState(null, "", url);
  }

  async function refreshMembers() {
    const res = await fetch("/api/workspace/members");
    const payload = await res.json();
    if (payload.success) setMembersData(payload.data);
  }

  async function disconnectInstagram(instagramAccountId: string) {
    if (
      !confirm(
        t(
          "Disconnect Instagram? Campaigns for this account will stop sending DMs.",
        ),
      )
    ) {
      return;
    }

    setBusy(`disconnect:${instagramAccountId}`);
    await fetch("/api/instagram/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instagramAccountId }),
    });
    window.location.reload();
  }

  async function removeInvitation(invitationId: string) {
    setBusy(`invite:${invitationId}`);
    await fetch("/api/workspace/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invitationId }),
    });
    await refreshMembers();
    setBusy(null);
  }

  if (loading) {
    return <div className="panel rounded p-8 h-64" />;
  }

  const accounts = data?.instagramAccounts ?? [];
  // The AI key is set by platform admins only.
  const tabs = TABS.filter(([id]) => id !== "ai" || account?.isAdmin);
  return (
    <div className="space-y-6">
      {/* Surfaces the ?instagram= code the OAuth routes redirect back with.
          Needs a Suspense boundary: useSearchParams in a prerendered client
          page fails the production build without one. */}
      <Suspense fallback={null}>
        <InstagramConnectNotice />
      </Suspense>

      <div
        role="tablist"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-hover p-1"
      >
        {tabs.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => openTab(id)}
            className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium ${
              tab === id
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            }`}
          >
            {t(name)}
          </button>
        ))}
      </div>

      {tab === "general" && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="panel rounded p-4 sm:p-6 space-y-3">
            <h2 className="text-base font-semibold">
              {t("Interface language")}
            </h2>
            <LanguageSwitcher />
            <p className="text-sm text-muted">
              {t("Saved in this browser. Campaign messages stay unchanged.")}
            </p>
          </section>
          {account && <AccountSettings part="account" account={account} />}
        </div>
      )}

      {tab === "instagram" && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="panel rounded p-4 sm:p-6">
            <h2 className="text-base font-semibold mb-6">
              {t("Instagram Connection")}
            </h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 py-3 border-b border-border">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {t("Status")}
                  </p>
                </div>
                <span
                  className={`px-3 py-1.5 rounded-full text-xs font-medium ${
                    accounts.length > 0
                      ? "bg-success/10 text-success"
                      : "bg-warning/10 text-warning"
                  }`}
                >
                  {accounts.length > 0 ? t("Connected") : t("Not connected")}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 border-b border-border">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {t("Accounts")}
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      accounts.length === 1
                        ? "{count} connected Instagram profile"
                        : "{count} connected Instagram profiles",
                      { count: accounts.length },
                    )}
                  </p>
                </div>
                <span className="text-sm text-muted">
                  {accounts.length > 0
                    ? t("{count} connected", { count: accounts.length })
                    : t("None")}
                </span>
              </div>

              <div className="space-y-3 py-3">
                {accounts.length === 0 && (
                  <p className="text-sm text-muted">
                    {t(
                      "Connect an Instagram professional account to launch campaigns.",
                    )}
                  </p>
                )}
                {accounts.map((account) => (
                  <div
                    key={account.id}
                    className="flex flex-col gap-3 rounded border border-border bg-surface/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        @{account.username}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {account.provider === "ZERNIO" ? (
                          t("Connected via Zernio")
                        ) : (
                          <>
                            {t("Token expires")}{" "}
                            {account.tokenExpiresAt
                              ? new Date(
                                  account.tokenExpiresAt,
                                ).toLocaleDateString(locale)
                              : t("not available")}
                          </>
                        )}{" "}
                        ·{" "}
                        {account.webhookSubscribed
                          ? t("Webhook ready")
                          : t("Webhook pending")}
                      </p>
                    </div>
                    <button
                      onClick={() => disconnectInstagram(account.id)}
                      disabled={busy === `disconnect:${account.id}`}
                      className="inline-flex items-center justify-center rounded border border-error/20 px-4 py-2 text-sm font-medium text-error transition-all hover:border-error/40 hover:bg-error/10 disabled:opacity-50"
                    >
                      {busy === `disconnect:${account.id}`
                        ? t("Disconnecting...")
                        : t("Disconnect")}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-border flex gap-3">
              <ConnectInstagramButton className="px-4 py-2 rounded text-sm font-medium transition-colors bg-accent text-white hover:bg-accent-hover">
                {t("Connect using your own Meta app")}
              </ConnectInstagramButton>
            </div>
          </section>

          <MetaAppSettings />
        </div>
      )}

      {tab === "team" && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="panel rounded p-4 sm:p-6">
            <h2 className="text-base font-semibold mb-6">{t("Team")}</h2>
            <div className="space-y-3">
              {membersData?.members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {member.user.name ??
                        member.user.email ??
                        t("Unknown member")}
                    </p>
                    <p className="text-xs text-muted">{member.user.email}</p>
                  </div>
                  <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted">
                    {label(member.role)}
                  </span>
                </div>
              ))}
            </div>

            {membersData?.invitations.length ? (
              <div className="mt-6 border-t border-border pt-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  {t("Pending invites")}
                </p>
                <div className="space-y-3">
                  {membersData.invitations.map((invitation) => (
                    <div
                      key={invitation.id}
                      className="flex flex-col gap-3 rounded border border-border bg-surface/70 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {invitation.email}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {label(invitation.role)} · {invitation.inviteUrl}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void navigator.clipboard?.writeText(
                              invitation.inviteUrl,
                            )
                          }
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground"
                        >
                          {t("Copy")}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeInvitation(invitation.id)}
                          disabled={busy === `invite:${invitation.id}`}
                          className="rounded-lg border border-error/20 px-3 py-1.5 text-xs font-medium text-error transition-colors hover:bg-error/10 disabled:opacity-50"
                        >
                          {t("Revoke")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {account && <AccountSettings part="users" account={account} />}
        </div>
      )}

      {tab === "integrations" && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <CrmSettings />
          <AdsSettings instagramAccounts={accounts} />
        </div>
      )}

      {tab === "business" && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <BusinessSettings
            instagramAccounts={accounts}
            canManage={membersData?.currentUserRole === "OWNER" || membersData?.currentUserRole === "ADMIN"}
          />
        </div>
      )}

      {tab === "ai" && account && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <AccountSettings part="ai" account={account} />
        </div>
      )}

      {tab === "usage" && (
        <section className="panel rounded p-4 sm:p-6 xl:max-w-[calc(50%-0.75rem)]">
          <h2 className="text-base font-semibold mb-6">{t("Usage")}</h2>
          <div className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                {t("DMs sent this month")}
              </p>
            </div>
            <span className="text-sm font-semibold text-foreground">
              {data?.workspace.dmsSentThisPeriod ?? 0}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
