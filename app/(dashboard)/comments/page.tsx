"use client";

/**
 * Comments
 *
 * Pick a post and see its recent comments sorted by AI into questions,
 * requests, complaints, praise and spam, so the ones that need a person are
 * read first.
 */

import { Paged } from "@/components/pagination";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { askAi, useAiError } from "@/components/ai-tools";

interface Post {
  id: string;
  caption?: string;
  media_url?: string;
  thumbnail_url?: string;
  comments_count?: number;
  timestamp: string;
}

type Category = "question" | "request" | "complaint" | "praise" | "spam" | "other";

interface SortedComment {
  id: string;
  text: string;
  username: string;
  timestamp: string;
  category: Category;
}

interface SortedComments {
  comments: SortedComment[];
  counts: Record<Category, number>;
}

// The order they are worth reading in.
const CATEGORIES = [
  { id: "question", label: "Questions", tone: "bg-accent/10 text-accent" },
  { id: "complaint", label: "Complaints", tone: "bg-error/10 text-error" },
  { id: "request", label: "Requests", tone: "bg-success/10 text-success" },
  { id: "praise", label: "Praise", tone: "bg-warning/10 text-warning" },
  { id: "spam", label: "Spam", tone: "bg-zinc-500/10 text-muted" },
  { id: "other", label: "Other", tone: "bg-zinc-500/10 text-muted" },
] as const;

const ORDER = new Map<Category, number>(CATEGORIES.map((c, i) => [c.id, i]));

export default function CommentsPage() {
  const { t, locale } = useI18n();
  const explain = useAiError();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState("");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsFailed, setPostsFailed] = useState(false);
  const [postId, setPostId] = useState<string | null>(null);
  const [sorted, setSorted] = useState<SortedComments | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Category | "all">("all");

  useEffect(() => {
    fetch("/api/instagram/accounts")
      .then((res) => res.json())
      .then((payload) => {
        const list: AccountOption[] = payload.data?.instagramAccounts ?? [];
        setAccounts(list);
        setAccountId((current) => current || list[0]?.id || "");
        if (list.length === 0) setPosts([]);
      })
      .catch(() => setPosts([]));
  }, []);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    fetch(`/api/instagram/posts?instagramAccountId=${accountId}&limit=30`)
      .then((res) => res.json())
      .then((payload) => {
        if (cancelled) return;
        setPosts(payload.success ? payload.data : []);
        setPostsFailed(!payload.success);
      })
      .catch(() => {
        if (cancelled) return;
        setPosts([]);
        setPostsFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  function changeAccount(id: string) {
    setAccountId(id);
    setPosts(null);
    setPostId(null);
    setSorted(null);
    setError(null);
  }

  async function openPost(id: string) {
    setPostId(id);
    setSorted(null);
    setError(null);
    setFilter("all");
    setBusy(true);
    const result = await askAi<SortedComments>({
      action: "comments",
      instagramAccountId: accountId,
      mediaId: id,
    });
    setBusy(false);
    if (result.ok) setSorted(result.data);
    else setError(explain(result.error));
  }

  const visible = (sorted?.comments ?? [])
    .filter((c) => filter === "all" || c.category === filter)
    .sort(
      (a, b) =>
        (ORDER.get(a.category) ?? 9) - (ORDER.get(b.category) ?? 9) ||
        b.timestamp.localeCompare(a.timestamp)
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("Comments")}</h1>
          <p className="mt-1 text-sm text-muted">
            {t("Pick a post and AI sorts its recent comments, so you read first the ones that need an answer.")}
          </p>
        </div>
        {accounts.length > 1 && (
          <AccountSelect
            accounts={accounts}
            value={accountId}
            onChange={changeAccount}
            includeAll={false}
          />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="panel rounded p-3">
          {posts === null && (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-14 rounded bg-surface-hover" />
              ))}
            </div>
          )}
          {posts?.length === 0 && (
            <p className="p-4 text-sm text-muted">
              {postsFailed
                ? t("Could not load the posts of this account.")
                : accounts.length === 0
                  ? t("Connect an Instagram account to see its comments here.")
                  : t("This account has no posts yet.")}
            </p>
          )}
          <ul className="max-h-[70vh] space-y-1 overflow-y-auto">
            {posts?.map((post) => (
              <li key={post.id}>
                <button
                  type="button"
                  onClick={() => openPost(post.id)}
                  disabled={busy}
                  className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors disabled:opacity-60 ${
                    postId === post.id
                      ? "border-accent bg-accent/5"
                      : "border-transparent hover:bg-surface-hover"
                  }`}
                >
                  {post.thumbnail_url || post.media_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={post.thumbnail_url ?? post.media_url}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="h-12 w-12 shrink-0 rounded bg-surface-hover" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm text-foreground">
                      {post.caption || t("No caption")}
                    </span>
                    <span className="text-xs text-muted">
                      {t("{count} comments", { count: post.comments_count ?? 0 })}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel min-w-0 rounded p-4 sm:p-6">
          {!postId && (
            <p className="py-16 text-center text-sm text-muted">
              {t("Choose a post on the left to sort its comments.")}
            </p>
          )}
          {busy && (
            <div className="space-y-3">
              <p className="text-sm text-muted">{t("Reading the comments...")}</p>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-12 rounded bg-surface-hover" />
              ))}
            </div>
          )}
          {error && <p className="py-8 text-center text-sm text-muted">{error}</p>}
          {sorted && sorted.comments.length === 0 && (
            <p className="py-16 text-center text-sm text-muted">
              {t("No comments on this post in the last 60 days.")}
            </p>
          )}
          {sorted && sorted.comments.length > 0 && (
            <>
              <div className="mb-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    filter === "all"
                      ? "border-accent text-accent"
                      : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  {t("All")} · {sorted.comments.length}
                </button>
                {CATEGORIES.filter((c) => sorted.counts[c.id] > 0).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilter(c.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      filter === c.id
                        ? "border-accent text-accent"
                        : "border-border text-muted hover:text-foreground"
                    }`}
                  >
                    {t(c.label)} · {sorted.counts[c.id]}
                  </button>
                ))}
              </div>
              <Paged
                items={visible}
                storageKey="comments"
                resetKey={`${postId}|${filter}`}
                pagerClassName="border-t border-border pt-3"
              >
                {(pageComments) => (
              <ul className="divide-y divide-border">
                {pageComments.map((comment) => {
                  const category = CATEGORIES.find((c) => c.id === comment.category) ?? CATEGORIES[5];
                  return (
                    <li key={comment.id} className="flex items-start gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-foreground">{comment.text}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {comment.username ? `@${comment.username} · ` : ""}
                          {new Date(comment.timestamp).toLocaleString(locale, {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${category.tone}`}>
                        {t(category.label)}
                      </span>
                    </li>
                  );
                })}
              </ul>
                )}
              </Paged>
              <p className="mt-4 text-xs text-muted">
                {t("Sorted by AI, which can get a comment wrong. Shows up to 100 comments from the last 60 days.")}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
