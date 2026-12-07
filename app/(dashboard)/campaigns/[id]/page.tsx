"use client";

/**
 * Campaign Detail
 *
 * Clicking a campaign opens this read-only view: a summary of the automation
 * on the left, and Insights / Preview tabs on the right. Edit and Stop/Resume
 * live in the top bar.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import CampaignPreview, { type PreviewTab } from "@/components/campaign-preview";
import { CampaignAiSummary } from "@/components/ai-panels";
import type { CampaignInsights } from "@/app/api/automations/insights/route";
import { CampaignDailyChart, CampaignFunnel, CampaignHoursChart, CampaignKeywords } from "@/components/campaign-charts";

interface Campaign {
  id: string;
  name: string;
  postId: string | null;
  postUrl: string | null;
  pendingNextReel: boolean;
  matchAnyPost: boolean;
  keywords: string[];
  matchAnyWord: boolean;
  dmTriggerEnabled: boolean;
  dmMessage: string;
  openingDmEnabled: boolean;
  openingDmMessage: string | null;
  openingDmButtonLabel: string | null;
  linkButtonLabel: string | null;
  requireFollow: boolean;
  followPromptMessage: string | null;
  followPromptButtonLabel: string | null;
  followUpEnabled: boolean;
  followUpMessage: string | null;
  followUpDelayMinutes: number | null;
  publicReplyEnabled: boolean;
  publicReplyMessage: string | null;
  publicReplyMessages: string[];
  isActive: boolean;
  instagramAccountId: string;
  instagramAccount: { username: string };
  trackedLinks?: {
    destinationUrl: string;
    label?: string | null;
    trackedUrl?: string;
  }[];
  analytics: {
    sent: number;
    skipped: number;
    failed: number;
    clicks: number;
    ctr: number;
  };
}

type Tab = "insights" | "preview";

export default function CampaignDetailPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [postThumb, setPostThumb] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("insights");
  const [previewTab, setPreviewTab] = useState<PreviewTab>("dm");
  const [busy, setBusy] = useState(false);
  const [insights, setInsights] = useState<CampaignInsights | null>(null);

  useEffect(() => {
    fetch(`/api/automations/insights?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((payload) => payload.success && setInsights(payload.data))
      .catch(() => undefined);
  }, [id]);

  useEffect(() => {
    fetch("/api/automations", { cache: "no-store" })
      .then((r) => r.json())
      .then((payload) => {
        if (!payload.success) return setNotFound(true);
        const found = (payload.data as Campaign[]).find((c) => c.id === id);
        if (!found) return setNotFound(true);
        setCampaign(found);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!campaign) return;
    const acct = campaign.instagramAccountId;
    fetch(`/api/instagram/profile?instagramAccountId=${acct}`)
      .then((r) => r.json())
      .then((d) =>
        setAvatarUrl(d.success ? d.data.profilePictureUrl ?? null : null)
      )
      .catch(() => setAvatarUrl(null));

    if (campaign.postId) {
      fetch(`/api/instagram/posts?instagramAccountId=${acct}&limit=50`)
        .then((r) => r.json())
        .then((payload) => {
          if (!payload.success) return;
          const hit = (
            payload.data as {
              id: string;
              thumbnail_url?: string;
              media_url?: string;
            }[]
          ).find((p) => p.id === campaign.postId);
          setPostThumb(hit?.thumbnail_url ?? hit?.media_url ?? null);
        })
        .catch(() => setPostThumb(null));
    }
  }, [campaign]);

  async function toggleActive() {
    if (!campaign) return;
    setBusy(true);
    try {
      await fetch(`/api/automations?id=${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !campaign.isActive }),
      });
      setCampaign({ ...campaign, isActive: !campaign.isActive });
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_1fr]" aria-busy="true" aria-label={t("Loading")}>
        <div className="space-y-4">
          <div className="loading-block h-6 w-48 rounded bg-stone" />
          <div className="loading-block h-24 rounded-[10px] bg-stone" />
          <div className="loading-block h-24 rounded-[10px] bg-stone" />
        </div>
        <div className="loading-block h-72 rounded-[10px] bg-stone" />
      </div>
    );
  }
  if (notFound || !campaign) {
    return (
      <div className="panel px-6 py-12 text-center">
        <p className="text-sm text-muted">{t("Campaign not found.")}</p>
        <button
          type="button"
          onClick={() => router.push("/campaigns")}
          className="btn btn-secondary mt-5"
        >
          {t("Back to campaigns")}
        </button>
      </div>
    );
  }

  const publicReplies =
    campaign.publicReplyMessages && campaign.publicReplyMessages.length > 0
      ? campaign.publicReplyMessages
      : campaign.publicReplyMessage
        ? [campaign.publicReplyMessage]
        : [];
  const hasLink = Boolean(campaign.trackedLinks?.[0]?.destinationUrl);
  const hasSecondLink = Boolean(campaign.trackedLinks?.[1]?.destinationUrl);

  const trigger = campaign.matchAnyPost
    ? t("Any post or reel")
    : campaign.pendingNextReel
      ? t("Your next reel")
      : t("A specific post or reel");
  const matchText = campaign.matchAnyWord
    ? t("Any comment")
    : campaign.keywords.join(", ") || t("No keywords");

  const metrics = [
    ...(insights ? [{ label: t("Comments"), value: insights.funnel.comments }] : []),
    { label: t("Sends"), value: campaign.analytics.sent },
    { label: t("Clicks"), value: campaign.analytics.clicks },
    { label: t("CTR"), value: `${campaign.analytics.ctr}%` },
    { label: t("Failed"), value: campaign.analytics.failed },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_1fr] xl:gap-8">
      {/* Left: config summary */}
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <h2 className="truncate text-xl font-semibold tracking-[-0.02em]">{campaign.name}</h2>
          <span className={`tag ${campaign.isActive ? "bg-success/10 text-success" : "text-muted"}`}>
            {campaign.isActive ? t("Active") : t("Paused")}
          </span>
        </div>

        <Summary title={t("When someone comments on")}>
          <div className="flex items-center gap-3">
            {postThumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={postThumb}
                alt={t("Post")}
                className="h-14 w-14 rounded-md object-cover"
              />
            ) : (
              <div aria-hidden className="grid h-14 w-14 place-items-center rounded-md bg-stone text-muted">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
                  <path d="m3.5 16 5-5 4 4 3-3 5 5" />
                </svg>
              </div>
            )}
            <span className="text-sm text-foreground">{trigger}</span>
          </div>
        </Summary>

        <Summary title={t("And this comment has")}>
          <FieldBox>{matchText}</FieldBox>
          {campaign.dmTriggerEnabled && (
            <p className="text-xs text-muted">
              {t("Also replies when someone DMs")}{" "}
              {campaign.matchAnyWord ? t("anything") : t("these words")}.
            </p>
          )}
          {publicReplies.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted">{t("Public reply under the post")}</p>
              {publicReplies.map((m, i) => (
                <FieldBox key={i}>{m}</FieldBox>
              ))}
            </div>
          )}
        </Summary>

        {campaign.openingDmEnabled && (
          <Summary title={t("They will get an opening DM")}>
            <FieldBox>{campaign.openingDmMessage || t("Opening message")}</FieldBox>
            <FieldBox>{campaign.openingDmButtonLabel || t("Button")}</FieldBox>
          </Summary>
        )}

        {campaign.requireFollow && (
          <Summary title={t("They must follow first")}>
            <FieldBox>
              {campaign.followPromptMessage ||
                "quick favor before i send your link: follow this account first. tap the button once you're following and i'll send it over"}
            </FieldBox>
            <FieldBox>
              {campaign.followPromptButtonLabel || "i'm following"}
            </FieldBox>
          </Summary>
        )}

        <Summary title={t("And then, they will get a DM")}>
          <FieldBox>{campaign.dmMessage}</FieldBox>
          {hasLink && (
            <FieldBox>{campaign.linkButtonLabel || "Open link"}</FieldBox>
          )}
          {hasSecondLink && (
            <FieldBox>
              {campaign.trackedLinks?.[1]?.label || "Open link"}
            </FieldBox>
          )}
        </Summary>

        {hasLink && (
          <Summary title={t("The exact link sent")}>
            {campaign.trackedLinks
              ?.filter((link) => link.destinationUrl)
              .map((link, i) => (
                <div key={i} className="space-y-1">
                  <div className="rounded-lg border border-border bg-surface px-3 py-2">
                    <p className="select-all break-all font-mono text-xs text-foreground">
                      {link.trackedUrl ?? link.destinationUrl}
                    </p>
                  </div>
                  <p className="text-xs text-muted">
                    {link.label ? `${link.label} · ` : ""}{t("redirects to")}{" "}
                    <span className="break-all">{link.destinationUrl}</span>
                  </p>
                </div>
              ))}
          </Summary>
        )}

        {campaign.followUpEnabled && campaign.followUpMessage && (
          <Summary title={t("Then a follow-up message")}>
            <FieldBox>{campaign.followUpMessage}</FieldBox>
            <p className="text-xs text-muted">
              {campaign.followUpDelayMinutes && campaign.followUpDelayMinutes > 0
                ? t("Sent {minutes} min after the link.", { minutes: campaign.followUpDelayMinutes })
                : t("Sent right after the link.")}
            </p>
          </Summary>
        )}
      </div>

      {/* Right: top bar + tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 border-b border-border pb-3">
          <div role="tablist" className="flex gap-5">
            <TabButton active={tab === "insights"} onClick={() => setTab("insights")}>
              {t("Insights")}
            </TabButton>
            <TabButton active={tab === "preview"} onClick={() => setTab("preview")}>
              {t("Preview")}
            </TabButton>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/campaigns/${campaign.id}/edit`} className="btn btn-secondary">
              {t("Edit")}
            </Link>
            <button
              type="button"
              onClick={toggleActive}
              disabled={busy}
              className={campaign.isActive ? "btn btn-secondary text-error" : "btn btn-primary"}
            >
              {campaign.isActive ? t("Stop") : t("Resume")}
            </button>
          </div>
        </div>

        {tab === "insights" && (
          <div className="space-y-4">
            <div className={`mosaic grid-cols-2 sm:grid-cols-3 ${metrics.length > 4 ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
              {metrics.map((m) => (
                <div key={m.label} className="flex min-h-[92px] flex-col px-4 py-4">
                  <p className="truncate text-[13px] font-medium text-muted">{m.label}</p>
                  <p className="figure-display mt-auto pt-3 text-2xl font-semibold leading-none text-foreground">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>
            <CampaignAiSummary automationId={campaign.id} />
            {insights ? (
              <div className="grid gap-4 xl:grid-cols-3">
                <div className="min-w-0 xl:col-span-2">
                  <CampaignDailyChart data={insights} />
                </div>
                <CampaignFunnel data={insights} />
                <div className="min-w-0 xl:col-span-2">
                  <CampaignHoursChart data={insights} />
                </div>
                <CampaignKeywords data={insights} />
              </div>
            ) : (
              <div className="loading-block h-72 rounded-[10px] bg-stone" />
            )}
          </div>
        )}

        {tab === "preview" && (
          <div className="flex justify-center sm:justify-start">
          <CampaignPreview
            tab={previewTab}
            onTabChange={setPreviewTab}
            username={campaign.instagramAccount.username}
            avatarUrl={avatarUrl}
            postThumb={postThumb}
            caption=""
            sampleComment={campaign.matchAnyWord ? t("nice!") : campaign.keywords[0] ?? "LINK"}
            dmTriggerEnabled={campaign.dmTriggerEnabled}
            publicReplyEnabled={campaign.publicReplyEnabled}
            publicReplyMessage={publicReplies[0] ?? ""}
            openingDmEnabled={campaign.openingDmEnabled}
            openingDmMessage={campaign.openingDmMessage ?? ""}
            openingDmButtonLabel={campaign.openingDmButtonLabel ?? ""}
            revealMessage={campaign.dmMessage}
            hasLink={hasLink}
            linkButtonLabel={campaign.linkButtonLabel ?? "Open link"}
            linkUrl={
              campaign.trackedLinks?.[0]?.trackedUrl ??
              campaign.trackedLinks?.[0]?.destinationUrl
            }
            hasSecondLink={hasSecondLink}
            secondLinkButtonLabel={
              campaign.trackedLinks?.[1]?.label ?? "Open link"
            }
            requireFollow={campaign.requireFollow}
            followPromptMessage={campaign.followPromptMessage ?? ""}
            followPromptButtonLabel={
              campaign.followPromptButtonLabel ?? "i'm following"
            }
            followUpEnabled={campaign.followUpEnabled ?? false}
            followUpMessage={campaign.followUpMessage ?? ""}
            followUpDelayMinutes={campaign.followUpDelayMinutes ?? 0}
          />
          </div>
        )}
      </div>
    </div>
  );
}

function Summary({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
}

function FieldBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground">
      {children}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`-mb-[13px] border-b-2 pb-3 text-sm font-medium ${
        active
          ? "border-accent text-foreground"
          : "border-transparent text-muted hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}
