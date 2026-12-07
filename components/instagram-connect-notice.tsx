"use client";

import type { StaticMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useSearchParams } from "next/navigation";

type Tone = "error" | "warning" | "success";

const TONE_CLASSES: Record<Tone, string> = {
  error: "border-error/20 bg-error/10 text-error",
  warning: "border-warning/20 bg-warning/10 text-warning",
  success: "border-success/20 bg-success/10 text-success",
};

const MESSAGES: Record<string, { tone: Tone; title: StaticMessageKey; detail: StaticMessageKey }> = {
  denied: {
    tone: "warning",
    title: "Instagram connection cancelled",
    detail:
      "You declined the permission prompt on Instagram. Start again and accept all requested permissions.",
  },
  invalid: {
    tone: "error",
    title: "Instagram connection expired",
    detail:
      "The login link was missing or older than 10 minutes. Click Connect Instagram to start a fresh attempt.",
  },
  forbidden: {
    tone: "error",
    title: "Not permitted",
    detail:
      "Only workspace owners and admins can connect an Instagram account.",
  },
  account_limit: {
    tone: "warning",
    title: "Only one Instagram account",
    detail:
      "This workspace connects one Instagram account. To connect more, it has to be an agency: ask an administrator.",
  },
  already_connected: {
    tone: "warning",
    title: "Account already connected",
    detail:
      "That Instagram account is connected to another workspace. Disconnect it there first, or connect a different account.",
  },
};

export function InstagramConnectNotice() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const status = searchParams.get("instagram");
  const connected = searchParams.get("connected");

  if (connected) {
    // "name:1,other:0": each account and whether its webhook was subscribed.
    const accounts = connected
      .split(",")
      .map((item) => item.split(":"))
      .filter(([name]) => /^[\w.]{1,40}$/.test(name ?? ""));
    if (!accounts.length) return null;
    const pending = accounts.some(([, webhook]) => webhook !== "1");
    return (
      <Notice
        tone={pending ? "warning" : "success"}
        title={t("Instagram connected: {accounts}", {
          accounts: accounts.map(([name]) => `@${name}`).join(", "),
        })}
      >
        <ul className="space-y-1">
          <li>✓ {t("Login accepted and access token saved.")}</li>
          <li>✓ {t("Profile read with the new token.")}</li>
          <li>
            {pending ? "!" : "✓"}{" "}
            {pending
              ? t("Webhook not subscribed yet: comments and messages will not arrive until the webhook is set up in the Meta app.")
              : t("Webhook subscribed: comments and messages will arrive.")}
          </li>
        </ul>
      </Notice>
    );
  }

  if (!status) return null;

  if (status === "misconfigured") {
    return (
      <Notice tone="error" title={t("Instagram app not configured")}>
        <p>
          {t("An administrator can fill in the Meta app's details under \"Meta app\" on this page. No server access is needed.")}
        </p>
        <a href="#meta-app" className="mt-2 inline-block font-medium underline">
          {t("Fill in now")}
        </a>
      </Notice>
    );
  }

  if (status === "failed") {
    const reason = searchParams.get("reason");

    return (
      <Notice tone="error" title={t("Instagram connection failed")}>
        <p>
          {t("Instagram accepted the login but the connection could not be completed. This is usually a mismatched redirect URI or an app that is missing the required permissions.")}
        </p>
        {reason && (
          <p className="mt-2 font-mono text-xs break-words opacity-80">
            {reason}
          </p>
        )}
      </Notice>
    );
  }

  const known = MESSAGES[status];
  if (!known) return null;
  const reason = status === "denied" ? searchParams.get("reason") : null;

  return (
    <Notice tone={known.tone} title={t(known.title)}>
      <p>{t(known.detail)}</p>
      {reason && <p className="mt-2 font-mono text-xs break-words opacity-80">{reason}</p>}
    </Notice>
  );
}

function Notice({
  tone,
  title,
  children,
}: {
  tone: Tone;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded border p-4 text-sm ${TONE_CLASSES[tone]}`}>
      <p className="font-semibold">{title}</p>
      <div className="mt-1 opacity-90">{children}</div>
    </div>
  );
}
