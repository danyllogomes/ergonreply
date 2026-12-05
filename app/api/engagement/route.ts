import { after, NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { periodFromQuery } from "@/lib/reports/period";
import { getEngagement, type EngagementContact } from "@/lib/engagement/data";
import { refreshPhotos } from "@/lib/instagram/contact-photos";
import { createInstagramContext } from "@/lib/instagram/provider";
import { isSampleAccount } from "@/lib/instagram/sample-data";
import type { MetaAuth } from "@/lib/meta/client";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/**
 * Looks up the photos still missing, a few per load and after the answer is
 * sent: the next load shows them. Only people who wrote in the DM have a
 * profile Meta lets the account read.
 */
async function fillPhotos(workspaceId: string, contacts: EngagementContact[]) {
  const missing = contacts.filter((contact) => !contact.picture && contact.messages > 0);
  if (missing.length === 0) return;
  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId, id: { in: [...new Set(missing.map((contact) => contact.accountId))] } },
  });
  for (const account of accounts) {
    if (isSampleAccount(account)) continue;
    const auth = (await createInstagramContext(account)) as MetaAuth;
    await refreshPhotos(
      account,
      auth,
      missing.filter((contact) => contact.accountId === account.id).map((contact) => ({ igUserId: contact.igUserId, username: contact.username })),
    );
  }
}

/** Everyone who interacted with the workspace's accounts, ranked, with their stage. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const data = await getEngagement(context.workspaceId, new Date(), periodFromQuery(request.nextUrl.searchParams));
  after(() => fillPhotos(context.workspaceId, data.contacts).catch(() => undefined));
  return NextResponse.json({ success: true, data });
}
