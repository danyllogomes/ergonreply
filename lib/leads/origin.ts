import { prisma } from "@/lib/db/client";

export interface AdOrigin {
  adId?: string | null;
  title?: string | null;
  mediaUrl?: string | null;
  /** The ref the advertiser set on the ad or the ig.me link. */
  ref?: string | null;
}

/**
 * Remember the first ad (or ig.me link) that brought a person. The first one
 * stays: the lead is credited to what made them write, not to what they saw
 * later.
 */
export async function recordAdOrigin({
  instagramId,
  igUserId,
  origin,
}: {
  instagramId: string;
  igUserId: string;
  origin: AdOrigin;
}): Promise<void> {
  if (!origin.adId && !origin.ref) return;
  try {
    const account = await prisma.instagramAccount.findUnique({
      where: { instagramId },
      select: { id: true, workspaceId: true },
    });
    if (!account || igUserId === instagramId) return;
    const contact = await prisma.contact.upsert({
      where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId } },
      create: { workspaceId: account.workspaceId, instagramAccountId: account.id, igUserId },
      update: {},
      select: { id: true, adId: true, adRef: true },
    });
    if (contact.adId || (!origin.adId && contact.adRef)) return;
    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        adId: origin.adId ?? null,
        adTitle: origin.title?.slice(0, 300) ?? null,
        adMediaUrl: origin.mediaUrl ?? null,
        adRef: origin.ref?.slice(0, 200) ?? contact.adRef ?? null,
        adAt: new Date(),
      },
    });
  } catch (error) {
    console.error("[leads] could not record the ad origin", error);
  }
}
