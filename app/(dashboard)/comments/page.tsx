"use client";

/**
 * Comments
 *
 * Pick a post and see its recent comments sorted into questions,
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
  { id: "question", label: "Questions", tone: "bg-accent-soft text-accent" },
  { id: "complaint", label: "Complaints", tone: "bg-error/10 text-error" },
  { id: "request", label: "Requests", tone: "bg-stone text-foreground" },
  { id: "praise", label: "Praise", tone: "bg-stone text-foreground" },
  { id: "spam", label: "Spam", tone: "bg-stone text-muted" },
  { id: "other", label: "Other", tone: "bg-stone text-muted" },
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
        <div className="panel p-2">
          {posts === null && (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="loading-block h-14 rounded-md bg-stone" />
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
                  aria-current={postId === post.id ? "true" : undefined}
                  className={`relative flex w-full items-center gap-3 rounded-lg p-2 text-left disabled:opacity-60 ${
                    postId === post.id
                      ? "bg-stone"
                      : "hover:bg-surface-hover"
                  }`}
                >
                  {post.thumbnail_url || post.media_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={post.thumbnail_url ?? post.media_url}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <div className="h-12 w-12 shrink-0 rounded-md bg-stone" />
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

        <div className="panel min-w-0 p-5 sm:p-6">
          {!postId && (
            <p className="py-16 text-center text-sm text-muted">
              {t("Choose a post on the left to sort its comments.")}
            </p>
          )}
          {busy && (
            <div className="space-y-3">
              <p className="text-sm text-muted">{t("Reading the comments...")}</p>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="loading-block h-12 rounded-md bg-stone" />
              ))}
            </div>
          )}
          {error && <p role="alert" className="py-8 text-center text-sm text-error">{error}</p>}
          {sorted && sorted.comments.length === 0 && (
            <p className="py-16 text-center text-sm text-muted">
              {t("No comments on this post in the last 60 days.")}
            </p>
          )}
          {sorted && sorted.comments.length > 0 && (
            <>
              <div role="group" aria-label={t("Filter")} className="mb-4 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  aria-pressed={filter === "all"}
                  className={`h-8 rounded-md border px-3 text-[13px] font-medium ${
                    filter === "all"
                      ? "border-foreground bg-foreground text-background"
                      : "border-border-hover text-muted hover:border-foreground hover:text-foreground"
                  }`}
                >
                  {t("All")} <span className="ml-1 opacity-70">{sorted.comments.length}</span>
                </button>
                {CATEGORIES.filter((c) => sorted.counts[c.id] > 0).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilter(c.id)}
                    aria-pressed={filter === c.id}
                    className={`h-8 rounded-md border px-3 text-[13px] font-medium ${
                      filter === c.id
                        ? "border-foreground bg-foreground text-background"
                        : "border-border-hover text-muted hover:border-foreground hover:text-foreground"
                    }`}
                  >
                    {t(c.label)} <span className="ml-1 opacity-70">{sorted.counts[c.id]}</span>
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
                      <span className={`tag ${category.tone}`}>
                        {t(category.label)}
                      </span>
                    </li>
                  );
                })}
              </ul>
                )}
              </Paged>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
