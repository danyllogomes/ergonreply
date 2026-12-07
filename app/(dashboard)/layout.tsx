import { I18nProvider } from "@/lib/i18n/provider";
import { getI18n } from "@/lib/i18n/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard-shell";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { ensureWorkspaceForUser } from "@/lib/workspace";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("Tessera - Instagram comment-to-DM automation") };
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale } = await getI18n();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const workspace = await ensureWorkspaceForUser(
    session.user.id,
    session.user.email
  );
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, name: true, isAdmin: true },
  });
  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { connectedAt: "desc" },
    select: { username: true },
  });

  const chosen = (await cookies()).get("theme")?.value;
  const theme = chosen === "dark" || chosen === "system" ? chosen : "light";
  const sidebarCollapsed = (await cookies()).get("sidebar")?.value === "collapsed";

  return (
    <I18nProvider locale={locale}>
      <DashboardShell
        initialTheme={theme}
        initialSidebarCollapsed={sidebarCollapsed}
        account={{
          email: user?.email ?? session.user.email ?? "",
          name: user?.name ?? null,
          isAdmin: user?.isAdmin ?? false,
          workspaceName: workspace.name,
          instagramAccountCount: accounts.length,
        }}
        instagramUsername={accounts[0]?.username ?? null}
        instagramAccountCount={accounts.length}
        isAgency={workspace.isAgency}
      >
        {children}
      </DashboardShell>
    </I18nProvider>
  );
}
