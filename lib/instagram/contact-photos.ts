import { prisma } from "@/lib/db/client";
import { getMessagingUserProfile, type MetaAuth } from "@/lib/meta/client";
import { isRateLimited } from "@/lib/engagement/backfill";

/** Instagram's photo links expire after a few days: ask again after this. */
const PHOTO_TTL_MS = 3 * 86_400_000;
/** After a failed lookup, wait this long before trying the same person. */
const RETRY_MS = 12 * 3_600_000;
/** People looked up per inbox load, so the app's Meta quota is not spent on photos. */
const PER_LOAD = 30;

/** The stored photo of each person, by Instagram user id. */
export async function storedPhotos(instagramAccountId: string, igUserIds: string[]) {
  const rows = await prisma.contact.findMany({
    where: { instagramAccountId, igUserId: { in: igUserIds.filter(Boolean) } },
    select: { igUserId: true, profilePic: true, profilePicAt: true },
  });
  return new Map(rows.map((row) => [row.igUserId, row]));
}

/**
 * Look up the photos missing or old, a few at a time. Meant to run after the
 * answer is sent: the next refresh of the inbox shows them.
 */
export async function refreshPhotos(
  account: { id: string; workspaceId: string },
  auth: MetaAuth,
  people: Array<{ igUserId: string; username: string | null }>,
): Promise<void> {
  const known = await storedPhotos(account.id, people.map((person) => person.igUserId));
  const now = Date.now();
  const due = people.filter((person) => {
    if (!person.igUserId) return false;
    const row = known.get(person.igUserId);
    if (!row?.profilePicAt) return true;
    const age = now - row.profilePicAt.getTime();
    return row.profilePic ? age > PHOTO_TTL_MS : age > RETRY_MS;
  });
  for (const person of due.slice(0, PER_LOAD)) {
    let picture: string | null = null;
    try {
      const profile = await getMessagingUserProfile(auth, person.igUserId);
      picture = profile.profile_pic ?? null;
    } catch (error) {
      if (isRateLimited(error)) return;
    }
    await prisma.contact.upsert({
      where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId: person.igUserId } },
      create: {
        workspaceId: account.workspaceId,
        instagramAccountId: account.id,
        igUserId: person.igUserId,
        username: person.username,
        profilePic: picture,
        profilePicAt: new Date(),
      },
      update: { profilePicAt: new Date(), ...(picture ? { profilePic: picture } : {}) },
    }).catch(() => {});
  }
}
