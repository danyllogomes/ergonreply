"use client";

/**
 * Sidebar Navigation
 *
 * Text-only nav with active state and workspace section.
 */

import AccountMenu, { type AccountSummary } from "@/components/account-menu";
import { LogoMark } from "@/components/site/logo";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
    items: [
      { label: "Dashboard", href: "/dashboard", icon: HomeIcon },
      { label: "Overview", href: "/overview", icon: ChartIcon },
    ],
  },
  {
    items: [
      { label: "Campaigns", href: "/campaigns", icon: MegaphoneIcon },
      { label: "Inbox", href: "/inbox", icon: InboxIcon },
      { label: "Comments", href: "/comments", icon: CommentIcon },
      { label: "DM Logs", href: "/logs", icon: ListIcon },
    ],
  },
  {
    items: [
      { label: "Engagement", href: "/engagement", icon: FlameIcon },
      { label: "SDR Reply", href: "/sdr", icon: SparkIcon },
    ],
  },
  {
    items: [
      { label: "Diagnostics", href: "/diagnostics", icon: PulseIcon },
    ],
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
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-accent text-white">
              <LogoMark className="h-[18px] w-auto" />
            </span>
            <span className="text-[17px] tracking-[-0.03em] text-foreground">
              <span className="font-semibold">Ergon</span>
              <span className="font-light">Reply</span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
          {navGroups.map((group, index) => (
            <div key={index} className="space-y-0.5">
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
