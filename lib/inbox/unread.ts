import { prisma } from "@/lib/db/client";

/**
 * People who wrote after anyone on the team last opened their conversation.
 * The inbox list and the mark in the menu both read this, so they agree.
 */
export async function unreadPeople(
  workspaceId: string,
  instagramAccountId?: string,
): Promise<Array<{ instagramAccountId: string; igUserId: string }>> {
  const rows = await prisma.$queryRaw<Array<{ instagramAccountId: string; igUserId: string }>>`
    SELECT c."instagramAccountId", c."igUserId"
    FROM "Contact" c
    WHERE c."workspaceId" = ${workspaceId}
      AND EXISTS (
        SELECT 1 FROM "ContactEvent" e
        WHERE e."contactId" = c."id" AND e."kind" = 'message'
          AND (c."readAt" IS NULL OR e."createdAt" > c."readAt")
      )`;
  return instagramAccountId ? rows.filter((row) => row.instagramAccountId === instagramAccountId) : rows;
}

export async function markRead(workspaceId: string, instagramAccountId: string, igUserId: string): Promise<void> {
  await prisma.contact.updateMany({
    where: { workspaceId, instagramAccountId, igUserId },
    data: { readAt: new Date() },
  });
}
