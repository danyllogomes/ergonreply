"use client";

import { createContext, useContext, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/sidebar";
import TopBar from "@/components/top-bar";
import type { AccountSummary } from "@/components/account-menu";

export type Theme = "light" | "dark" | "system";

const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void }>({
  theme: "light",
  setTheme: () => {},
});
/** The app's colour theme and how to change it. */
export const useTheme = () => useContext(ThemeContext);

interface DashboardShellProps {
  children: React.ReactNode;
  /** The theme the person chose, read from their cookie on the server. */
  initialTheme: Theme;
  /** The side menu reduced to its icons, read from a cookie on the server. */
  initialSidebarCollapsed?: boolean;
  account: AccountSummary;
  instagramUsername: string | null;
  instagramAccountCount: number;
  /** An agency, which may connect more than one Instagram account. */
  isAgency: boolean;
}

export default function DashboardShell({
  children,
  initialTheme,
  initialSidebarCollapsed = false,
  account,
  instagramUsername,
  instagramAccountCount,
  isAgency,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(initialSidebarCollapsed);
  function toggleSidebar() {
    setSidebarCollapsed((collapsed) => {
      document.cookie = `sidebar=${collapsed ? "open" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
      return !collapsed;
    });
  }
  // The inbox is a workspace, like a mail app: it takes the whole area, edge
  // to edge, instead of sitting as a card on the page.
  const fullBleed = usePathname() === "/inbox";
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  function setTheme(next: Theme) {
    setThemeState(next);
    // A cookie, so the server renders the right theme and nothing flashes.
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    // h-dvh, not h-screen: on mobile browsers the URL bar eats into 100vh, which
    // would push the composer and pagination controls below the fold.
    <ThemeContext.Provider value={{ theme, setTheme }}>
    <div data-theme={theme} className="app-theme flex h-dvh overflow-hidden bg-background text-foreground">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={toggleSidebar}
        account={account}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          onMenuClick={() => setSidebarOpen(true)}
          instagramUsername={instagramUsername}
          instagramAccountCount={instagramAccountCount}
          isAgency={isAgency}
          isAdmin={account.isAdmin}
        />

        {/* overflow-x-hidden: enabling vertical scrolling makes the browser
            allow horizontal scrolling too, which lets a wide child drag the
            whole page sideways on a phone. */}
        {fullBleed ? (
          <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
        ) : (
          <main className="flex-1 overflow-y-auto overflow-x-hidden">
            <div className="px-4 lg:px-8 py-5 sm:py-6">
              {children}
            </div>
          </main>
        )}
      </div>
    </div>
    </ThemeContext.Provider>
  );
}
