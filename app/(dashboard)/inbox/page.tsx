"use client";

/**
 * Inbox
 *
 * Instagram DM conversations for the selected account, with live message
 * history and a reply composer. Messages are read from the Conversations API
 * (Meta only exposes the 20 most recent per thread) and refreshed by polling.
 * Sending is subject to Instagram's 24-hour messaging window — Meta's error is
 * surfaced verbatim when it applies.
 *
 * SDR Reply lives here too: a conversation it is part of carries a marker in
 * the list, and the open thread shows what it learned and the buttons to
 * start it, take over or hand the lead back. The SDR sends its own replies.
 */

import { MessageMedia } from "@/components/message-media";
import { ListIcon } from "@/components/icons";
import { PersonAvatar } from "@/components/person-avatar";
import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useCallback, useEffect, useRef, useState } from "react";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { readCache, writeCache } from "@/lib/client-cache";
import type { ConversationListItem } from "@/app/api/instagram/conversations/route";
import type { ThreadMessage } from "@/app/api/instagram/conversations/[id]/route";
import type { SdrThread } from "@/app/api/sdr/conversations/route";
import { Paged } from "@/components/pagination";
import { useAiError } from "@/components/ai-tools";
import type { StaticMessageKey } from "@/lib/i18n";

const SDR_STATUS: Record<string, { label: StaticMessageKey; tone: string }> = {
  WAITING: { label: "Waiting for you to start", tone: "bg-surface-hover text-muted" },
  ACTIVE: { label: "With the SDR", tone: "bg-ai-soft text-ai" },
  QUALIFIED: { label: "Ready for the seller", tone: "bg-success/10 text-success" },
  NEEDS_HUMAN: { label: "Needs a person", tone: "bg-warning/10 text-warning" },
  NOT_INTERESTED: { label: "Not interested", tone: "bg-surface-hover text-muted" },
  PAUSED: { label: "Taken over by a person", tone: "bg-surface-hover text-muted" },
};
// The states worth a marker in the list: the SDR is talking, or it is your turn.
const LISTED = new Set(["ACTIVE", "QUALIFIED", "NEEDS_HUMAN"]);

const POLL_MS = 20_000;
// The list and the open thread are asked again this often while the page is
// in view. Cheap: the server answers from its cache until a webhook says a
// message came, and only then asks Meta.
const LIVE_MS = 5_000;

// What a text-less message carried, as the list's preview says it.
const SHARED: Record<string, StaticMessageKey> = {
  reel: "Sent a reel",
  post: "Sent a post",
  story: "Replied to a story",
  image: "Sent a photo",
  video: "Sent a video",
  audio: "Sent a voice message",
  file: "Sent a file",
  sticker: "Sent a sticker",
  link: "Sent a link",
};
// Cached list/threads are shown instantly on revisit, then revalidated in the
// background. The Instagram Conversations API is slow (often several seconds),
// so this is what makes the inbox feel fast after the first load.
const CACHE_MAX_AGE_MS = 60_000;
const convCacheKey = (accountId: string) => `inbox:convs:${accountId}`;
const msgCacheKey = (conversationId: string) => `inbox:msgs:${conversationId}`;

function formatTime(iso: string | null, locale: Locale): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString(locale, { month: "short", day: "numeric" });
}

/** The small spark that marks anything the SDR is doing. */
function SdrMark() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className="h-3 w-3 shrink-0" aria-hidden="true">
      <path d="M8 0l1.6 4.9L14.5 6.5 9.6 8.1 8 13 6.4 8.1 1.5 6.5l4.9-1.6L8 0Z" />
    </svg>
  );
}

const LEAD_STAGE_LABEL: Record<string, string> = {
  NEW: "New",
  QUALIFIED: "Qualified",
  IN_CRM: "In the CRM",
  NEGOTIATING: "Negotiating",
  WON: "Client",
  LOST: "Lost",
};

export default function InboxPage() {
  const { t, locale } = useI18n();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  // Seed from the last-used account so a revisit can paint the cached
  // conversation list immediately, before the account list even loads.
  const [selectedAccountId, setSelectedAccountId] = useState(() => {
    if (typeof window === "undefined") return "";
    return (
      new URLSearchParams(window.location.search).get("account") ??
      window.sessionStorage.getItem("inbox:selectedAccount") ??
      ""
    );
  });
  // A link from the dashboard names the lead to open once the list arrives.
  const wantedLead = useRef<string | null>(
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("lead")
  );
  const explain = useAiError();
  const [sdr, setSdr] = useState<SdrThread | null>(null);
  const [sdrBusy, setSdrBusy] = useState(false);
  const [sdrError, setSdrError] = useState<string | null>(null);

  const [conversations, setConversations] = useState<ConversationListItem[]>([]);
  const [convLoading, setConvLoading] = useState(true);
  const [convError, setConvError] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  // Why the open conversation could not be loaded: "limit" when Meta is
  // holding back the app's calls for a while, "other" otherwise.
  const [threadFailed, setThreadFailed] = useState<"limit" | "other" | null>(null);

  const [draft, setDraft] = useState("");
  // Tap-to-answer buttons to send under the reply (Instagram quick replies).
  const [draftButtons, setDraftButtons] = useState<string[]>([]);
  const [editingButtons, setEditingButtons] = useState(false);
  const [newButton, setNewButton] = useState("");
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [qualifying, setQualifying] = useState<Array<{ text: string; options: string[] }>>([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const conversationRequests = useRef(new Set<string>());

  const active = conversations.find((c) => c.id === activeId) ?? null;

  // Accounts for the selector; default to the first connected account. Uses the
  // lightweight accounts endpoint (one query) rather than the heavy dashboard
  // stats aggregation, so the inbox isn't gated on analytics before it can load.
  useEffect(() => {
    fetch("/api/instagram/accounts")
      .then((r) => r.json())
      .then((payload) => {
        if (!payload.success) return;
        const next: AccountOption[] = payload.data.instagramAccounts ?? [];
        setAccounts(next);
        setSelectedAccountId((prev) => {
          // Keep the seeded account only if it's still connected; otherwise
          // fall back to the default so a removed account can't wedge the inbox.
          const stillValid = prev && next.some((a) => a.id === prev);
          return stillValid
            ? prev
            : payload.data.selectedInstagramAccountId || next[0]?.id || "";
        });
      })
      .catch(() => setAccounts([]));
  }, []);

  // Remember the chosen account for the next visit.
  useEffect(() => {
    if (typeof window === "undefined" || !selectedAccountId) return;
    window.sessionStorage.setItem("inbox:selectedAccount", selectedAccountId);
  }, [selectedAccountId]);

  const lastUnread = useRef<string | null>(null);
  const loadConversations = useCallback(
    async (silent: boolean) => {
      if (!selectedAccountId || conversationRequests.current.has(selectedAccountId)) return;
      conversationRequests.current.add(selectedAccountId);
      if (!silent) setConvLoading(true);
      try {
        const res = await fetch(
          `/api/instagram/conversations?instagramAccountId=${selectedAccountId}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (data.success) {
          const list = data.data.conversations as ConversationListItem[];
          const unreadKey = list.filter((c) => c.unread).map((c) => c.id).join(",");
          // The menu's count follows the list as soon as it changes.
          if (lastUnread.current !== null && lastUnread.current !== unreadKey) {
            window.dispatchEvent(new Event("inbox-read"));
          }
          lastUnread.current = unreadKey;
          setConversations(list);
          writeCache(convCacheKey(selectedAccountId), data.data.conversations);
          setConvError(null);
          if (wantedLead.current) {
            const lead = wantedLead.current;
            wantedLead.current = null;
            const found = (data.data.conversations as ConversationListItem[]).find(
              (conversation) => conversation.contact.id === lead
            );
            if (found) setActiveId(found.id);
          }
        } else if (!silent) {
          setConvError(data.error ?? "Failed to load conversations");
        }
      } catch {
        if (!silent) setConvError("Failed to load conversations");
      } finally {
        conversationRequests.current.delete(selectedAccountId);
        if (!silent) setConvLoading(false);
      }
    },
    [selectedAccountId]
  );

  // Load + poll conversations for the selected account. A cached list is shown
  // immediately (so revisits are instant) while a fresh copy loads silently.
  useEffect(() => {
    if (!selectedAccountId) return;
    // Reset the open thread when switching accounts. This is an intentional
    // synchronous reset on a dependency change, not derived render state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveId(null);
    setMessages([]);
    const cached = readCache<ConversationListItem[]>(
      convCacheKey(selectedAccountId),
      CACHE_MAX_AGE_MS
    );
    if (cached.data) {
      setConversations(cached.data);
      setConvLoading(false);
    } else {
      setConversations([]);
      setConvLoading(true);
    }
    void loadConversations(Boolean(cached.data));
    // Only while the tab is in view: a hidden tab would spend Meta's quota.
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadConversations(true);
    }, LIVE_MS);
    // Coming back to the tab brings it up to date at once.
    const onVisible = () => {
      if (!document.hidden) void loadConversations(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [selectedAccountId, loadConversations]);

  const loadMessages = useCallback(
    async (conversationId: string, silent: boolean) => {
      if (!selectedAccountId) return;
      if (!silent) setThreadLoading(true);
      try {
        const res = await fetch(
          `/api/instagram/conversations/${conversationId}?instagramAccountId=${selectedAccountId}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (data.success) {
          setMessages(data.data.messages);
          setThreadFailed(null);
          writeCache(msgCacheKey(conversationId), data.data.messages);
        } else if (!silent) {
          setThreadFailed(/request limit|\(#4\)|\(#17\)|\(#32\)/i.test(String(data.error)) ? "limit" : "other");
        }
      } catch {
        // keep whatever is shown
      } finally {
        if (!silent) setThreadLoading(false);
      }
    },
    [selectedAccountId]
  );

  const activeContactId = active?.contact.id ?? "";

  // Whether this person is a friend, and what their conversation is about.
  const [person, setPerson] = useState<{ friend: boolean; intent: string | null; intentNote: string | null } | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPerson(null);
    if (!selectedAccountId || !activeContactId) return;
    let cancelled = false;
    fetch(`/api/engagement/friend?instagramAccountId=${selectedAccountId}&igUserId=${encodeURIComponent(activeContactId)}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success) setPerson(data.data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId, activeContactId]);

  async function toggleFriend() {
    if (!active?.contact.id || !person || friendBusy) return;
    const friend = !person.friend;
    setFriendBusy(true);
    try {
      const res = await fetch("/api/engagement/friend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramAccountId: selectedAccountId,
          igUserId: active.contact.id,
          username: active.contact.username,
          friend,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setPerson({ ...person, friend });
        if (friend) await loadSdr();
      }
    } finally {
      setFriendBusy(false);
    }
  }
  const loadSdr = useCallback(async () => {
    if (!selectedAccountId || !activeContactId) return setSdr(null);
    try {
      const res = await fetch(
        `/api/sdr/conversations?instagramAccountId=${selectedAccountId}&igUserId=${encodeURIComponent(activeContactId)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.success) setSdr(data.data.sdr);
    } catch {
      // keep whatever is shown
    }
  }, [selectedAccountId, activeContactId]);

  // What the SDR knows about the open conversation, refreshed with the thread.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSdr(null);
    setSdrError(null);
    if (!activeContactId) return;
    void loadSdr();
    const timer = window.setInterval(() => void loadSdr(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [activeContactId, loadSdr]);

  /** Refresh everything an SDR action can change. */
  async function afterSdr() {
    await loadSdr();
    if (activeId) void loadMessages(activeId, true);
    void loadConversations(true);
  }

  // Start the SDR here, or hand the conversation back to it.
  async function startSdr() {
    if (!active?.contact.id || sdrBusy) return;
    setSdrBusy(true);
    setSdrError(null);
    try {
      const res = await fetch("/api/sdr/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramAccountId: selectedAccountId,
          igUserId: active.contact.id,
          username: active.contact.username,
          history: messages
            .filter((m) => !m.id.startsWith("optimistic-"))
            .slice(-20)
            .map((m) => ({ fromMe: m.fromMe, text: m.text })),
        }),
      });
      const data = await res.json();
      if (data.success) setSdr(data.data.sdr);
      else setSdrError(explain(String(data.error)));
    } catch {
      setSdrError(explain("unavailable"));
    }
    await afterSdr();
    setSdrBusy(false);
  }

  async function takeOver() {
    if (!sdr || sdrBusy) return;
    setSdrBusy(true);
    await fetch(`/api/sdr/conversations/${sdr.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "PAUSED" }),
    }).catch(() => null);
    await afterSdr();
    setSdrBusy(false);
  }

  // Load + poll the open thread. Cached messages render instantly while a fresh
  // copy loads silently; opening a thread never shows a blank pane on revisit.
  useEffect(() => {
    if (!activeId || active?.detailsUnavailable) return;
    const cached = readCache<ThreadMessage[]>(
      msgCacheKey(activeId),
      CACHE_MAX_AGE_MS
    );
    if (cached.data) {
      // Paint cached messages instantly on thread change; intentional reset.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessages(cached.data);
      setThreadLoading(false);
    } else {
      setMessages([]);
      setThreadLoading(true);
    }
    setThreadFailed(null);
    void loadMessages(activeId, Boolean(cached.data));
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadMessages(activeId, true);
    }, LIVE_MS);
    return () => window.clearInterval(timer);
  }, [activeId, active?.detailsUnavailable, loadMessages]);

  // Opening a conversation reads it, and so does a message that arrives while
  // it is open. The menu listens for the event to drop its mark.
  const activeUnread = Boolean(active?.unread);
  useEffect(() => {
    if (!activeUnread || !activeContactId || !selectedAccountId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors what was just sent to the server
    setConversations((list) => list.map((c) => (c.contact.id === activeContactId ? { ...c, unread: false } : c)));
    fetch("/api/inbox/unread", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instagramAccountId: selectedAccountId, igUserId: activeContactId }),
    })
      .then(() => window.dispatchEvent(new Event("inbox-read")))
      .catch(() => undefined);
  }, [activeUnread, activeContactId, selectedAccountId]);

  // Keep the thread pinned to the latest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function openConversation(id: string) {
    setActiveId(id);
    setSendError(null);
    // Paint any cached thread synchronously so the pane never flashes empty
    // or shows the previously open conversation while the fetch runs.
    const cached = readCache<ThreadMessage[]>(msgCacheKey(id), CACHE_MAX_AGE_MS);
    setMessages(cached.data ?? []);
    setThreadLoading(!cached.data);
  }

  // The account's qualifying questions, to send by hand with their buttons.
  useEffect(() => {
    if (!selectedAccountId) return;
    let alive = true;
    fetch(`/api/sdr/questions?instagramAccountId=${selectedAccountId}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => alive && json?.success && setQualifying(json.data.questions))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [selectedAccountId]);

  function addButton(label: string) {
    const title = label.trim().slice(0, 20);
    if (!title) return;
    setDraftButtons((list) => (list.includes(title) || list.length >= 13 ? list : [...list, title]));
    setNewButton("");
  }

  async function handleSend() {
    const text = draft.trim();
    if (!text || !active?.contact.id || sending) return;
    const quickReplies = draftButtons;
    setSending(true);
    setSendError(null);

    // Optimistically show the reply immediately, then confirm with the server.
    const optimistic: ThreadMessage = {
      id: `optimistic-${Date.now()}`,
      text,
      fromMe: true,
      fromUsername: null,
      createdTime: new Date().toISOString(),
      quickReplies,
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft("");
    setDraftButtons([]);
    setEditingButtons(false);

    try {
      const res = await fetch("/api/instagram/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramAccountId: selectedAccountId,
          recipientId: active.contact.id,
          text,
          quickReplies,
        }),
      });
      const data = await res.json();
      if (data.success) {
        await loadMessages(active.id, true);
        void loadConversations(true);
        // Answering by hand takes the conversation over from the SDR.
        void loadSdr();
      } else {
        // Roll the optimistic message back and restore the draft so it's not lost.
        setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
        setDraft(text);
        setDraftButtons(quickReplies);
        setSendError(data.error ?? t("Failed to send message"));
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft(text);
      setDraftButtons(quickReplies);
      setSendError(t("Failed to send message"));
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-end justify-end gap-4 border-b border-border px-4 py-2 empty:hidden lg:px-8">
        {accounts.length > 1 && (
          <AccountSelect
            accounts={accounts}
            value={selectedAccountId}
            onChange={setSelectedAccountId}
            includeAll={false}
          />
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden bg-surface sm:grid-cols-[340px_minmax(0,1fr)]">
        {/* Conversation list. On mobile it takes the full pane and is hidden
            once a thread is open (ManyChat-style); on sm+ it is always shown. */}
        <div
          className={`min-h-0 flex-col border-b border-border sm:flex sm:border-b-0 sm:border-r ${
            active ? "hidden" : "flex"
          }`}
        >
          <div className="shrink-0 border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
            {t("Conversations")}
          </div>
          <Paged
            items={convLoading || convError ? [] : conversations}
            storageKey="inbox"
            compact
            pagerClassName="shrink-0 border-t border-border px-3 py-2"
          >
            {(pageConversations) => (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {convLoading ? (
              <p className="px-4 py-6 text-sm text-muted">{t("Loading…")}</p>
            ) : convError ? (
              <p className="px-4 py-6 text-sm text-error">{convError === "Failed to load conversations" ? t("Failed to load conversations") : convError}</p>
            ) : conversations.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">{t("No conversations yet.")}</p>
            ) : (
              pageConversations.map((c) => {
                const isActive = c.id === activeId;
                const withSdr = Boolean(c.sdr && LISTED.has(c.sdr.status));
                // "With the SDR" is what the seal by the name already says.
                const mark = withSdr && c.sdr!.status !== "ACTIVE" ? SDR_STATUS[c.sdr!.status] : null;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openConversation(c.id)}
                    className={`block w-full border-b border-border px-4 py-3 text-left ${
                      isActive ? "bg-surface-hover" : "hover:bg-surface-hover"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                    <PersonAvatar name={c.contact.username ?? "?"} picture={c.contact.picture} />
                    <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        {c.unread && (
                          <span role="img" aria-label={t("Unread")} className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                        )}
                        <span className={`truncate text-sm text-foreground ${c.unread ? "font-semibold" : "font-medium"}`}>
                          {c.detailsUnavailable ? t("Details unavailable") : `@${c.contact.username ?? "unknown"}`}
                        </span>
                        {withSdr && (
                          <span
                            title={t("With the SDR")}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-ai px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white"
                          >
                            <SdrMark />
                            SDR
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">
                        {formatTime(c.updatedTime, locale)}
                      </span>
                    </div>
                    {c.detailsUnavailable && (
                      <p className="mt-0.5 text-xs text-muted">{t("Instagram could not load this conversation.")}</p>
                    )}
                    {c.lastMessage && (
                      <p className={`mt-0.5 truncate text-xs ${c.unread ? "font-medium text-foreground" : "text-muted"}`}>
                        {c.lastMessage.fromMe ? t("You: ") : ""}
                        {c.lastMessage.text || t(SHARED[c.lastMessage.kind ?? ""] ?? "Sent something")}
                      </p>
                    )}
                    {mark && (
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        {(
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${mark.tone}`}>
                            <SdrMark />
                            {t(mark.label)}
                          </span>
                        )}
                      </span>
                    )}
                    </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
            )}
          </Paged>
        </div>

        {/* Thread. On mobile it is only shown once a conversation is open and
            fills the pane; on sm+ it always sits beside the list. */}
        <div
          className={`min-h-0 min-w-0 flex-col ${active ? "flex" : "hidden sm:flex"}`}
        >
          {!active ? (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted">
              {t("Select a conversation to read and reply.")}
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  className="-ml-1 rounded px-2 py-1 text-muted hover:text-foreground sm:hidden"
                  aria-label={t("Back to conversations")}
                >
                  {t("Back")}
                </button>
                {!active.detailsUnavailable && (
                  <PersonAvatar name={active.contact.username ?? "?"} picture={active.contact.picture} size="h-8 w-8" />
                )}
                <span className="truncate">
                  {active.detailsUnavailable ? t("Details unavailable") : `@${active.contact.username ?? "unknown"}`}
                </span>
                {person && (
                  <button
                    type="button"
                    onClick={() => void toggleFriend()}
                    disabled={friendBusy}
                    title={
                      person.friend
                        ? t("Marked as a friend: the SDR does not talk to them and they are not counted as a lead. Click to undo.")
                        : t("Mark as a friend: the SDR stops talking to them and they are not counted as a lead.")
                    }
                    className={`ml-auto shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      person.friend
                        ? "border-success/30 bg-success/10 text-success"
                        : "border-border text-muted hover:border-border-hover hover:text-foreground"
                    }`}
                  >
                    {person.friend ? t("Friend ✓") : t("Mark as friend")}
                  </button>
                )}
                {sdr && (
                  <span className={`${person ? "" : "ml-auto "}inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${(SDR_STATUS[sdr.status] ?? SDR_STATUS.ACTIVE).tone}`}>
                    <SdrMark />
                    {t((SDR_STATUS[sdr.status] ?? SDR_STATUS.ACTIVE).label)}
                  </span>
                )}
              </div>

              <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
                {active.detailsUnavailable ? (
                  <p role="status" className="text-sm text-muted">
                    {t("Instagram could not load the details of this conversation. Other conversations are still available. You can check this chat in Instagram.")}
                  </p>
                ) : threadLoading && messages.length === 0 ? (
                  <p className="text-sm text-muted">{t("Loading…")}</p>
                ) : messages.length === 0 && threadFailed ? (
                  <p role="status" className="text-sm text-muted">
                    {threadFailed === "limit"
                      ? t("Instagram is limiting how often the app can read messages right now. This usually clears within an hour; the conversation loads again by itself.")
                      : t("Could not load this conversation. Try again in a moment.")}
                  </p>
                ) : messages.length === 0 ? (
                  <p className="text-sm text-muted">{t("No messages.")}</p>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.fromMe ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                          m.fromMe
                            ? "bg-accent text-white"
                            : "bg-surface text-foreground border border-border"
                        }`}
                      >
                        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                        {m.media && (
                          <div className={m.text ? "mt-2" : ""}>
                            <MessageMedia media={m.media} mine={m.fromMe} />
                          </div>
                        )}
                        {m.quickReplies && m.quickReplies.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5" aria-label={t("Buttons sent")}>
                            {m.quickReplies.map((option) => (
                              <span key={option} className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
                                {option}
                              </span>
                            ))}
                          </div>
                        )}
                        <p
                          className={`mt-1 text-[10px] ${
                            m.fromMe ? "text-white/70" : "text-muted"
                          }`}
                        >
                          {formatTime(m.createdTime, locale)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!active.detailsUnavailable && active.contact.id && (
                <div className="shrink-0 space-y-2.5 border-t border-border bg-ai-soft/40 px-4 py-3">
                  {sdr?.topic && (
                    <p className="text-xs">
                      <span className="font-semibold text-ai">{t("Product or topic")}</span> · {sdr.topic}
                    </p>
                  )}
                  {sdr?.lead && (sdr.lead.stage !== "NEW" || sdr.lead.phone || sdr.lead.ad) && (
                    <p className="min-w-0 whitespace-normal break-words text-xs text-foreground">
                      <span className="font-semibold text-ai">{t("Lead")}</span>
                      {` · ${t((LEAD_STAGE_LABEL[sdr.lead.stage] ?? "New") as StaticMessageKey)}`}
                      {sdr.lead.crmSentAt ? ` · ${t("sent to the CRM")}` : ""}
                      {sdr.lead.phone ? ` · WhatsApp ${sdr.lead.phone}` : ""}
                      {sdr.lead.ad ? ` · ${t("Ad")}: ${sdr.lead.ad}` : ""}
                    </p>
                  )}
                  {sdr && (sdr.summary || sdr.answers.length > 0) && (
                    <details className="min-w-0 text-xs">
                      <summary className="cursor-pointer whitespace-normal break-words text-foreground">
                        <span className="font-semibold text-ai">{t("SDR notes")}</span>
                        {sdr.summary ? ` · ${sdr.summary}` : ""}
                      </summary>
                      {sdr.answers.length > 0 && (
                        <ul className="mt-2 space-y-1.5 pl-3">
                          {sdr.answers.map((answer, index) => (
                            <li key={index}>
                              <span className="text-muted">{answer.question}</span>{" "}
                              <span className="font-medium text-foreground">{answer.answer}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="mt-2 pl-3 text-muted">
                        {t("{sent} of {max} SDR replies used.", { sent: sdr.replies, max: sdr.maxReplies })}
                      </p>
                    </details>
                  )}

                  {sdr?.sendError && !sdrError && (
                    <p className="text-xs text-error">
                      {t("The SDR could not send its reply: {error}", { error: sdr.sendError })}
                    </p>
                  )}

                  {sdrError && <p className="text-xs text-error">{sdrError}</p>}

                  {person?.intentNote && (
                    <p className="text-xs">
                      <span className="font-semibold text-ai">{t("What they talk about")}</span> · {person.intentNote}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {person?.friend ? (
                      <span className="text-muted">{t("Marked as a friend: the SDR does not talk to them.")}</span>
                    ) : sdr && LISTED.has(sdr.status) ? (
                      <button type="button" disabled={sdrBusy} onClick={() => void takeOver()} className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold hover:border-border-hover disabled:opacity-50">
                        {t("Take over this conversation")}
                      </button>
                    ) : (
                      <button type="button" disabled={sdrBusy || threadLoading} onClick={() => void startSdr()} className="inline-flex items-center gap-1.5 rounded-lg bg-ai px-3 py-1.5 font-semibold text-white hover:opacity-90 disabled:opacity-50">
                        <SdrMark />
                        {sdrBusy
                          ? t("Starting...")
                          : sdr?.status === "PAUSED"
                            ? t("Give it back to the SDR")
                            : t("Start the SDR on this lead")}
                      </button>
                    )}
                    {sdr?.status === "ACTIVE" && (
                      <span className="text-muted">{t("The SDR replies when the lead writes again.")}</span>
                    )}
                  </div>
                </div>
              )}

              <div className="shrink-0 border-t border-border p-3">
                {sendError && (
                  <p className="mb-2 text-xs text-error">{sendError}</p>
                )}
                {(draftButtons.length > 0 || editingButtons) && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted">{t("Buttons")}:</span>
                    {draftButtons.map((option) => (
                      <span key={option} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold">
                        {option}
                        <button
                          type="button"
                          onClick={() => setDraftButtons((list) => list.filter((item) => item !== option))}
                          aria-label={t("Remove")}
                          className="text-muted hover:text-error"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {draftButtons.length < 13 && (
                      <input
                        value={newButton}
                        maxLength={20}
                        onChange={(e) => setNewButton(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            addButton(newButton);
                          }
                        }}
                        onBlur={() => addButton(newButton)}
                        placeholder={t("+ button")}
                        aria-label={t("Add a button")}
                        className="w-28 rounded-full border border-dashed border-border bg-transparent px-2.5 py-0.5 text-xs"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDraftButtons([]);
                        setEditingButtons(false);
                      }}
                      className="ml-auto text-xs text-muted hover:text-foreground"
                    >
                      {t("No buttons")}
                    </button>
                  </div>
                )}
                <div className="relative flex items-end gap-2">
                  {questionsOpen && (
                    <div className="absolute bottom-full left-0 z-20 mb-2 w-[min(28rem,90vw)] rounded-xl border border-border bg-surface p-1.5 shadow-[0_12px_32px_rgba(28,27,26,0.14)]">
                      {qualifying.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-muted">{t("No qualifying questions yet. Add them in SDR Reply.")}</p>
                      ) : (
                        qualifying.map((question) => (
                          <button
                            key={question.text}
                            type="button"
                            onClick={() => {
                              setDraft(question.text);
                              setDraftButtons(question.options);
                              setEditingButtons(question.options.length > 0);
                              setQuestionsOpen(false);
                            }}
                            className="block w-full rounded-lg px-3 py-2 text-left hover:bg-surface-hover"
                          >
                            <span className="block text-sm text-foreground">{question.text}</span>
                            {question.options.length > 0 && (
                              <span className="mt-0.5 block truncate text-xs text-muted">{question.options.join(" · ")}</span>
                            )}
                          </button>
                        ))
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingButtons(true);
                          setQuestionsOpen(false);
                        }}
                        className="mt-1 block w-full rounded-lg border-t border-border px-3 py-2 text-left text-xs font-semibold text-muted hover:bg-surface-hover hover:text-foreground"
                      >
                        {t("Add buttons to this message")}
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setQuestionsOpen((open) => !open)}
                    disabled={active.detailsUnavailable || !active.contact.id}
                    aria-expanded={questionsOpen}
                    title={t("Qualifying questions and buttons")}
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border text-muted hover:text-foreground disabled:opacity-50 ${questionsOpen ? "bg-surface-hover text-foreground" : "bg-surface"}`}
                  >
                    <ListIcon className="h-[18px] w-[18px]" />
                  </button>
                  <textarea
                    disabled={active.detailsUnavailable || !active.contact.id}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    placeholder={t("Write a reply…")}
                    className="max-h-32 min-h-[40px] flex-1 resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={sending || !draft.trim() || !active.contact.id || active.detailsUnavailable}
                    className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                  >
                    {sending ? t("Sending…") : t("Send")}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
