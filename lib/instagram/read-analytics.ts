import { metaCached } from "@/lib/meta/cache";
import * as meta from "@/lib/meta/client";
import type { InstagramContext } from "./context";

export async function getUserFollowStatus({
  context,
  recipientId,
}: {
  context: InstagramContext;
  recipientId: string;
}): Promise<boolean | null> {
  return meta.getUserFollowStatus(context, recipientId);
}

/** The handle behind an IGSID. */
export async function getRecipientUsername({
  context,
  recipientId,
}: {
  context: InstagramContext;
  recipientId: string;
}): Promise<string | null> {
  return meta.getUserUsername(context, recipientId);
}

export async function getMediaInsights({
  context,
  mediaId,
  metrics,
}: {
  context: InstagramContext;
  mediaId: string;
  metrics: string[];
}): Promise<meta.InstagramMediaInsights> {
  return meta.getMediaInsights(context, mediaId, metrics);
}

export async function getFollowerCountSeries({
  context,
  igUserId,
}: {
  context: InstagramContext;
  igUserId: string;
}): Promise<meta.FollowerCountPoint[] | null> {
  return meta.getFollowerCountSeries(context, igUserId);
}

export async function getDailyReachSeries({
  context,
  igUserId,
  range,
}: {
  context: InstagramContext;
  igUserId: string;
  range?: { from: string; to: string };
}): Promise<meta.DailyReachPoint[] | null> {
  // A day's reach barely moves once it is over: an hour of reuse is plenty.
  return metaCached(`reach:${igUserId}:${range?.from ?? "30"}:${range?.to ?? "now"}`, 3600, () =>
    meta.getDailyReachSeries(context, igUserId, range),
  );
}
