"use client";

/**
 * Sidebar Navigation
 *
 * Text-only nav with active state and workspace section.
 */

import AccountMenu, { type AccountSummary } from "@/components/account-menu";
import { Logotype } from "@/components/site/logo";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChartIcon,
  FlameIcon,
  SparkIcon,
  CommentIcon,
  HomeIcon,
  InboxIcon,
  ListIcon,
  MegaphoneIcon,
  PulseIcon,
} from "@/components/icons";

const navGroups = [
  {
    label: "Summary",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: HomeIcon },
      { label: "Overview", href: "/overview", icon: ChartIcon },
    ],
  },
  {
    label: "Automation",
    items: [
      { label: "Campaigns", href: "/campaigns", icon: MegaphoneIcon },
      { label: "SDR Reply", href: "/sdr", icon: SparkIcon },
      { label: "DM Logs", href: "/logs", icon: ListIcon },
    ],
  },
  {
    label: "Conversations",
    items: [
      { label: "Engagement", href: "/engagement", icon: FlameIcon },
      { label: "Inbox", href: "/inbox", icon: InboxIcon },
      { label: "Comments", href: "/comments", icon: CommentIcon },
    ],
  },
  {
    label: "System",
    items: [{ label: "Diagnostics", href: "/diagnostics", icon: PulseIcon }],
  },
] as const;

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  account: AccountSummary;
}

export default function Sidebar({
  isOpen,
  onClose,
  account,
}: SidebarProps) {
  const { t } = useI18n();
  const pathname = usePathname();
  // Conversations with a message nobody opened yet.
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/inbox/unread")
        .then((response) => response.json())
        .then((json) => alive && setUnread(json?.data?.count ?? 0))
        .catch(() => undefined);
    load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && load(), 10_000);
    const onVisible = () => document.visibilityState === "visible" && load();
    window.addEventListener("inbox-read", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("inbox-read", load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`
          fixed top-0 left-0 z-50 h-dvh w-64 max-w-[85vw] shrink-0 bg-background border-r border-border flex flex-col
          transition-transform duration-200 ease-out
          lg:h-full lg:translate-x-0 lg:static lg:z-auto
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Same reason as the top bar: the drawer is full height, so the
            wordmark would otherwise land under the status bar. */}
        <div
          className="px-5 py-5"
          style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
        >
          <Link href="/dashboard" aria-label="Tessera" className="inline-flex text-foreground">
            <Logotype className="text-[25px]" />
          </Link>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
          {navGroups.map((group, index) => (
            <div key={index} className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted/80">
                {t(group.label)}
              </p>
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(item.href + "/");
                const ItemIcon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                      isActive
                        ? "border border-border bg-surface font-medium text-foreground"
                        : "border border-transparent text-muted hover:bg-surface-hover hover:text-foreground"
                    }`}
                  >
                    <ItemIcon className={`h-[18px] w-[18px] ${isActive ? "text-accent" : ""}`} />
                    {t(item.label)}
                    {item.href === "/inbox" && unread > 0 && (
                      <span
                        aria-label={t("Unread")}
                        className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-on-accent"
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <AccountMenu account={account} onNavigate={onClose} />
      </aside>
    </>
  );
}
