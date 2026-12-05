import { prisma } from "@/lib/db/client";

/**
 * Note that someone commented or sent a message. Safe to call from a job that
 * may be retried: the same comment or message is only counted once. Never
 * throws, because engagement is a by-product and must not fail a delivery.
 */
export async function recordInteraction({
  instagramId,
  workspaceId,
  igUserId,
  username,
  kind,
  externalId,
  text,
  mediaId,
  attachment,
}: {
  /** The account's Instagram id, as it arrives in webhooks. */
  instagramId: string;
  workspaceId?: string;
  igUserId: string;
  username?: string | null;
  kind: "comment" | "message";
  externalId: string;
  /** What they wrote, kept so the SDR knows the lead before answering. */
  text?: string | null;
  /** The post a comment was left on. */
  mediaId?: string | null;
  /** What a message carried instead of text: "reel", "post", "image"... */
  attachment?: string | null;
}): Promise<void> {
  try {
    const account = await prisma.instagramAccount.findFirst({
      where: { instagramId, ...(workspaceId ? { workspaceId } : {}) },
      select: { id: true, workspaceId: true },
    });
    // The account's own replies arrive as comments too.
    if (!account || igUserId === instagramId) return;

    const now = new Date();
    const contact = await prisma.contact.upsert({
      where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId } },
      create: {
        workspaceId: account.workspaceId,
        instagramAccountId: account.id,
        igUserId,
        username: username ?? null,
      },
      update: username ? { username } : {},
      select: { id: true },
    });
    const added = await prisma.contactEvent.createMany({
      data: [{ contactId: contact.id, kind, externalId, text: text?.trim().slice(0, 500) || null, mediaId: mediaId ?? null, attachment: attachment ?? null }],
      skipDuplicates: true,
    });
    if (added.count === 0) return;
    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        lastSeenAt: now,
        ...(kind === "comment" ? { comments: { increment: 1 } } : { messages: { increment: 1 } }),
      },
    });
  } catch (error) {
    console.error("[engagement] could not record interaction", error);
  }
}
