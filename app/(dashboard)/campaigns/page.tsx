"use client";

/**
 * Campaigns List Page
 *
 * Every campaign with its keywords, its figures, an on/off switch and a
 * menu to duplicate or delete.
 */

import { Paged } from "@/components/pagination";
import { useI18n } from "@/lib/i18n/provider";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { Switch } from "@/components/ui/checkbox";
import { readCache, writeCache } from "@/lib/client-cache";

interface Campaign {
  id: string;
  name: string;
  goal: string | null;
  postId: string | null;
  postUrl: string | null;
  pendingNextReel: boolean;
  matchAnyPost: boolean;
  keywords: string[];
  matchAnyWord: boolean;
  dmMessage: string;
  openingDmEnabled: boolean;
  openingDmMessage: string | null;
  openingDmButtonLabel: string | null;
  publicReplyEnabled: boolean;
  publicReplyMessage: string | null;
  publicReplyMessages: string[];
  requireFollow: boolean;
  followPromptMessage: string | null;
  followPromptButtonLabel: string | null;
  isActive: boolean;
  wholeWordMatch: boolean;
  instagramAccountId: string;
  instagramAccount: {
    username: string;
    instagramId: string;
  };
  reportShareSlug: string | null;
  reportShareEnabled: boolean;
  reportUrl: string | null;
  createdAt: string;
  _count: { dmLogs: number };
  trackedLinks: Array<{
    id: string;
    slug: string;
    label: string | null;
    destinationUrl: string;
    trackedUrl: string;
    _count: { clicks: number };
  }>;
  analytics: {
    sent: number;
    skipped: number;
    failed: number;
    clicks: number;
    ctr: number;
    topKeywords: { keyword: string; count: number }[];
  };
}

export default function CampaignsPage() {
  const { t, label } = useI18n();
  const router = useRouter();
  const [automations, setAutomations] = useState<Campaign[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [loading, setLoading] = useState(true);
  // postId -> current thumbnail URL, fetched live (Instagram URLs expire, so
  // they are never stored on the campaign).
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  // postId -> video URL for reels, so a campaign thumbnail can play on click.
  const [videos, setVideos] = useState<Record<string, string>>({});
  // The reel currently playing in the lightbox (null when closed).
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    postUrl: string | null;
  } | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">(
    "all"
  );

  const fetchAutomations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedAccountId !== "all") {
        params.set("instagramAccountId", selectedAccountId);
      }
      const res = await fetch(
        `/api/automations${params.size ? `?${params}` : ""}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.success) setAutomations(data.data);
    } catch (err) {
      console.error("Failed to fetch campaigns:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setAccounts(payload.data.instagramAccounts ?? []);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAutomations();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchAutomations]);

  // Fetch fresh post thumbnails (and reel video URLs) for the accounts in view
  // and map them by postId. Cache-first so they show instantly on a return
  // visit. Instagram URLs expire, so they are never stored on the campaign.
  useEffect(() => {
    if (automations.length === 0) return;
    let cancelled = false;
    const accountIds = Array.from(
      new Set(automations.map((a) => a.instagramAccountId))
    ).sort();
    const cacheKey = `ig-media:${accountIds.join(",")}`;

    const cached = readCache<{
      thumbs: Record<string, string>;
      videos: Record<string, string>;
    }>(cacheKey, 15 * 60 * 1000);
    // Hydrating state from cache is a legitimate effect use here.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (cached.data) {
      setThumbnails(cached.data.thumbs);
      setVideos(cached.data.videos);
    }
    /* eslint-enable react-hooks/set-state-in-effect */

    Promise.all(
      accountIds.map((accountId) =>
        fetch(`/api/instagram/posts?instagramAccountId=${accountId}&limit=50`)
          .then((res) => res.json())
          .then((payload) =>
            payload.success
              ? (payload.data as {
                  id: string;
                  media_type?: string;
                  media_url?: string;
                  thumbnail_url?: string;
                }[])
              : []
          )
          .catch(() => [])
      )
    ).then((lists) => {
      if (cancelled) return;
      const thumbs: Record<string, string> = {};
      const vids: Record<string, string> = {};
      for (const list of lists) {
        for (const media of list) {
          const url = media.thumbnail_url ?? media.media_url;
          if (url) thumbs[media.id] = url;
          if (media.media_type === "VIDEO" && media.media_url) {
            vids[media.id] = media.media_url;
          }
        }
      }
      setThumbnails(thumbs);
      setVideos(vids);
      writeCache(cacheKey, { thumbs, videos: vids });
    });

    return () => {
      cancelled = true;
    };
  }, [automations]);

  // Close the reel lightbox on Escape.
  useEffect(() => {
    if (!playingVideo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlayingVideo(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playingVideo]);

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
  }

  async function toggleActive(id: string, isActive: boolean) {
    try {
      await fetch(`/api/automations?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      setAutomations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isActive: !isActive } : a))
      );
    } catch (err) {
      console.error("Failed to toggle:", err);
    }
  }

  async function copyReelUrl(auto: Campaign) {
    setMenuOpenId(null);
    if (!auto.postUrl) return;
    try {
      await navigator.clipboard.writeText(auto.postUrl);
      setCopiedId(auto.id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === auto.id ? null : cur)),
        1500
      );
    } catch (err) {
      console.error("Failed to copy reel URL:", err);
    }
  }

  async function deleteAutomation(id: string) {
    if (!confirm(t("Delete this campaign? This cannot be undone."))) return;
    try {
      await fetch(`/api/automations?id=${id}`, { method: "DELETE" });
      setAutomations((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error("Failed to delete:", err);
    }
  }

  // The copy is made server-side from the stored campaign, so settings this
  // list never loads (the DM trigger, the follow-up, the link button label)
  // still come along.
  async function duplicateAutomation(id: string) {
    setMenuOpenId(null);
    try {
      const res = await fetch(`/api/automations/duplicate?id=${id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) void fetchAutomations();
      else console.error("Duplicate failed:", data.error);
    } catch (err) {
      console.error("Failed to duplicate:", err);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t("Loading")}>
        <div className="loading-block h-4 w-32 rounded bg-stone" />
        {[...Array(3)].map((_, i) => (
          <div key={i} className="panel p-5">
            <div className="loading-block h-4 w-48 rounded bg-stone" />
            <div className="loading-block mt-3 h-5 w-24 rounded-md bg-stone" />
            <div className="loading-block mt-4 h-3.5 w-72 max-w-full rounded bg-stone" />
          </div>
        ))}
      </div>
    );
  }

  const query = search.trim().toLowerCase();
  const filtered = automations.filter((a) => {
    if (statusFilter === "active" && !a.isActive) return false;
    if (statusFilter === "paused" && a.isActive) return false;
    if (!query) return true;
    return (
      a.name.toLowerCase().includes(query) ||
      a.keywords.some((k) => k.toLowerCase().includes(query)) ||
      a.dmMessage.toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-end">
        <div className="flex flex-wrap items-end gap-3">
          {accounts.length > 1 && (
            <AccountSelect
              accounts={accounts}
              value={selectedAccountId}
              onChange={handleAccountChange}
            />
          )}
          <Link href="/campaigns/import" className="btn btn-secondary h-10 flex-1 sm:flex-none">
            {t("Import")}
          </Link>
          <Link href="/campaigns/new" className="btn btn-primary h-10 flex-1 sm:flex-none">
            {t("New Campaign")}
          </Link>
        </div>
      </div>

      {/* Search + status filter */}
      {automations.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search campaigns by name, keyword, or message…")}
            aria-label={t("Search")}
            className="ui-field h-10 w-full px-3 text-sm"
          />
          <div role="radiogroup" aria-label={t("Status")} className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-lg border border-border bg-surface p-1">
            {(["all", "active", "paused"] as const).map((s) => (
              <button
                key={label(s)}
                type="button"
                role="radio"
                aria-checked={statusFilter === s}
                onClick={() => setStatusFilter(s)}
                className={`h-full rounded-md px-3 text-sm transition-colors ${
                  statusFilter === s
                    ? "bg-foreground font-medium text-background"
                    : "text-muted hover:bg-surface-hover hover:text-foreground"
                }`}
              >
                {label(s)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {automations.length === 0 && (
        <div className="panel px-6 py-12 text-center sm:py-16">
          <h3 className="panel-title">{t("No campaigns yet")}</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            {t("Pick the post and the keyword, then attach what goes out in the DM. Whoever comments that word gets the material.")}
          </p>
          <Link href="/campaigns/new" className="btn btn-primary mt-6">
            {t("Create Campaign")}
          </Link>
        </div>
      )}

      {/* No matches for the current filter */}
      {automations.length > 0 && filtered.length === 0 && (
        <div className="panel px-6 py-10 text-center text-sm text-muted">
          {t("No campaigns match your search.")}
        </div>
      )}

      {/* Campaign list */}
      <Paged
        items={filtered}
        storageKey="campaigns"
        defaultSize={10}
        resetKey={[query, statusFilter, selectedAccountId].join("|")}
        pagerClassName="pt-1"
      >
        {(pageCampaigns) => (
      <div className="space-y-3">
        {/* The count sits with the list it counts. */}
        <p className="text-sm leading-5 text-muted">
          {filtered.length !== automations.length
            ? t("{count} of {total} campaigns", { count: filtered.length, total: automations.length })
            : t(automations.length === 1 ? "{count} campaign" : "{count} campaigns", { count: automations.length })}
        </p>
        {pageCampaigns.map((auto) => {
          const videoUrl = auto.postId ? videos[auto.postId] : undefined;
          return (
          <div
            key={auto.id}
            onClick={() => router.push(`/campaigns/${auto.id}`)}
            className="panel cursor-pointer p-4 transition-colors hover:border-border-hover sm:p-5"
          >
            {/* Wraps rather than compressing: on a phone the action buttons drop
                to their own line instead of squeezing the campaign summary. */}
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
              {auto.postId && thumbnails[auto.postId] && (
                videoUrl ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlayingVideo({ url: videoUrl, postUrl: auto.postUrl });
                    }}
                    aria-label={t("Play reel preview")}
                    className="shrink-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbnails[auto.postId]}
                      alt={t("Campaign reel")}
                      className="h-14 w-14 rounded-md border border-border object-cover hover:border-border-hover"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </button>
                ) : (
                  <a
                    href={auto.postUrl ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbnails[auto.postId]}
                      alt={t("Campaign post")}
                      className="h-14 w-14 rounded-md border border-border object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </a>
                )
              )}
              <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <div className="mb-2.5 flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em]">{auto.name}</h3>
                  <span className="shrink-0 text-xs text-muted">@{auto.instagramAccount.username}</span>
                  {/* The switch already says "on"; only a paused campaign gets a word. */}
                  {!auto.isActive && <span className="tag text-muted">{t("Paused")}</span>}
                  {auto.pendingNextReel && (
                    <span className="tag bg-warning/10 text-warning">{t("Waiting for next reel")}</span>
                  )}
                  {auto.requireFollow && <span className="tag">{t("Follow gate")}</span>}
                  {auto.trackedLinks.length >= 2 && <span className="tag">{t("2 links")}</span>}
                </div>

                {/* Keywords, as the person types them */}
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {auto.keywords.map((kw) => (
                    <span key={kw} className="keyword text-xs">
                      {kw}
                    </span>
                  ))}
                </div>

                {/* DM preview */}
                <p className="truncate text-sm text-muted">&ldquo;{auto.dmMessage}{t("”")}</p>

                {/* Tracked link sent */}
                {auto.trackedLinks[0]?.trackedUrl && (
                  <p className="mt-1.5 truncate font-mono text-xs text-muted">
                    {auto.trackedLinks[0].trackedUrl}
                  </p>
                )}

                {/* Figures, each with its own label */}
                <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3">
                  {[
                    [t("runs"), auto._count.dmLogs],
                    [t("CTR"), `${auto.analytics.ctr}%`],
                    [t("sent"), auto.analytics.sent],
                    [t("skipped"), auto.analytics.skipped],
                    [t("failed"), auto.analytics.failed],
                    [t("clicks"), auto.analytics.clicks],
                  ].map(([name, value]) => (
                    <div key={String(name)} className="flex items-baseline gap-1.5">
                      <dd className="text-sm font-semibold text-foreground">{value}</dd>
                      <dt className="text-xs text-muted">{name}</dt>
                    </div>
                  ))}
                </dl>

                {auto.analytics.topKeywords.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {auto.analytics.topKeywords.map((keyword) => (
                      <span key={keyword.keyword} className="inline-flex items-center gap-1.5 text-xs text-muted">
                        <span className="keyword text-[11px]">{keyword.keyword}</span>
                        {keyword.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div
                className="ml-auto flex items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Copy reel URL */}
                {auto.postUrl && (
                  <button
                    type="button"
                    onClick={() => void copyReelUrl(auto)}
                    className="btn btn-secondary h-8 px-3 text-xs"
                  >
                    {copiedId === auto.id ? t("Copied!") : t("Copy URL")}
                  </button>
                )}
                {/* Toggle */}
                <Switch
                  checked={auto.isActive}
                  onChange={() => toggleActive(auto.id, auto.isActive)}
                  aria-label={auto.isActive ? t("Pause campaign") : t("Turn campaign on")}
                />

                {/* Kebab menu */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setMenuOpenId((cur) => (cur === auto.id ? null : auto.id))
                    }
                    aria-label={t("More actions")}
                    aria-haspopup="menu"
                    aria-expanded={menuOpenId === auto.id}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-hover hover:text-foreground"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4" fill="currentColor">
                      <circle cx="3.5" cy="8" r="1.25" />
                      <circle cx="8" cy="8" r="1.25" />
                      <circle cx="12.5" cy="8" r="1.25" />
                    </svg>
                  </button>
                  {menuOpenId === auto.id && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setMenuOpenId(null)}
                      />
                      <div role="menu" className="absolute right-0 z-20 mt-1.5 w-40 rounded-[10px] border border-border-hover bg-surface p-1 shadow-[var(--shadow-float)]">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void duplicateAutomation(auto.id)}
                          className="block w-full rounded-[7px] px-2.5 py-2 text-left text-sm text-foreground hover:bg-surface-hover"
                        >
                          {t("Duplicate")}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpenId(null);
                            void deleteAutomation(auto.id);
                          }}
                          className="block w-full rounded-[7px] px-2.5 py-2 text-left text-sm text-error hover:bg-surface-hover"
                        >
                          {t("Delete")}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
          );
        })}
      </div>
        )}
      </Paged>

      {/* Reel lightbox */}
      {playingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="relative flex max-w-full flex-col items-end gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 text-sm">
              {playingVideo.postUrl && (
                <a
                  href={playingVideo.postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-zinc-300 hover:text-white"
                >
                  {t("Open on Instagram")}
                </a>
              )}
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                className="text-zinc-300 hover:text-white"
              >
                {t("Close")}
              </button>
            </div>
            <video
              src={playingVideo.url}
              controls
              autoPlay
              loop
              playsInline
              className="max-h-[80vh] max-w-full rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
