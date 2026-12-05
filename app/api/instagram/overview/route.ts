import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import {
  getAllUserMedia,
  getDailyReachSeries,
  getMediaInsights,
  PermissionError,
  type InstagramMedia,
} from "@/lib/instagram/provider";
import { createInstagramContext } from "@/lib/instagram/provider";
import { getSampleMedia, isSampleAccount } from "@/lib/instagram/sample-data";
import {
  ensureFollowerHistory,
  getFollowerHistory,
  type FollowerHistoryPoint,
} from "@/lib/reports/follower-history";
import { dayKey, getDailyActivity, type DailyActivityPoint } from "@/lib/reports/daily-activity";
import { inPeriod, periodFromQuery } from "@/lib/reports/period";
import { metaCached } from "@/lib/meta/cache";

// Allow time for paginated media + per-post insight calls on larger accounts.
export const maxDuration = 60;

// Safety ceiling for "all time": bounds pagination and the number of
// per-media insight requests so we can't hammer the API or time out.
const MAX_POSTS = 500;

// How many insight requests to run at once.
const INSIGHTS_CONCURRENCY = 8;

/** Map over items with a bounded number of in-flight async operations. */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    worker()
  );
  await Promise.all(workers);
  return results;
}

export interface OverviewPost {
  id: string;
  caption: string | null;
  permalink: string | null;
  thumbnailUrl: string | null;
  mediaType: string;
  timestamp: string;
  views: number | null;
  reach: number | null;
  likes: number;
  comments: number;
  saved: number | null;
  shares: number | null;
}


export interface OverviewResponse {
  account: { id: string; username: string };
  accounts: Array<{ id: string; username: string }>;
  /** The days covered: posts published, and everything received, in them. */
  period: { from: string; to: string; days: number };
  /** Comments, direct messages and new people per day of the period. */
  daily: DailyActivityPoint[];
  /** Accounts reached per day, from account insights; empty without them. */
  dailyReach: Array<{ date: string; reach: number }>;
  truncated: boolean;
  insightsAvailable: boolean;
  /** Current follower total, or null if Instagram did not return it. */
  followers: number | null;
  /**
   * Follower total per day, ascending. Independent of the selected post range —
   * limited to what has been snapshotted plus any 30-day insights backfill.
   */
  followerHistory: FollowerHistoryPoint[];
  totals: {
    posts: number;
    views: number;
    reach: number;
    likes: number;
    comments: number;
    saved: number;
    shares: number;
    interactions: number;
  };
  posts: OverviewPost[];
  provider?: "META" | "ZERNIO";
  limitations?: string[];
}

function isVideoLike(media: InstagramMedia): boolean {
  return media.media_product_type === "REELS" || media.media_type === "VIDEO";
}

export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const account = await getWorkspaceInstagramAccount(
    workspaceId,
    request.nextUrl.searchParams.get("instagramAccountId")
  );

  if (!account) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Instagram account not connected. Please connect your account first.",
      },
      { status: 400 }
    );
  }

  try {
    const sample = isSampleAccount(account);
    // A sample account has no token; everything below reads sample data for it.
    const accessToken = sample ? null : await createInstagramContext(account);

    const period = periodFromQuery(request.nextUrl.searchParams);

    // Posts come newest first; read enough to reach back to the period's
    // start, then keep the ones published in it. Cached for a few minutes:
    // every visit and every change of period would otherwise ask again.
    const sampleMedia = sample ? getSampleMedia(account, MAX_POSTS) : null;
    const allMedia: InstagramMedia[] =
      sampleMedia ??
      (await metaCached(`media:${account.instagramId}`, 600, () =>
        getAllUserMedia({ context: accessToken!, max: MAX_POSTS })
      ));
    const media = sampleMedia ? allMedia : allMedia.filter((m) => inPeriod(period, new Date(m.timestamp)));
    // The oldest post read is still inside the period: older ones were not reached.
    const oldest = allMedia.at(-1);
    const truncated =
      (allMedia.length >= MAX_POSTS && Boolean(oldest) && dayKey(new Date(oldest!.timestamp)) > period.from) ||
      (account.provider === "ZERNIO" && allMedia.length >= 25);

    // Likes and comments come free with basic media fields. Views / reach /
    // saved / shares require the insights permission, so fetch them per media
    // (bounded concurrency) and degrade gracefully if the token was granted
    // before that scope.
    let insightsAvailable = false;
    let permissionDenied = false;

    const insights = await mapWithConcurrency(
      media,
      INSIGHTS_CONCURRENCY,
      async (m, index) => {
        if (sampleMedia) {
          insightsAvailable = true;
          return sampleMedia[index].insights;
        }
        const metrics = isVideoLike(m)
          ? ["views", "reach", "saved", "shares", "total_interactions"]
          : ["reach", "saved", "shares", "total_interactions"];
        try {
          // A post's numbers change slowly: half an hour of reuse.
          const data = await metaCached(`insights:${m.id}`, 1800, () =>
            getMediaInsights({ context: accessToken!, mediaId: m.id, metrics })
          );
          insightsAvailable = true;
          return data;
        } catch (err) {
          if (err instanceof PermissionError) permissionDenied = true;
          return null;
        }
      }
    );

    const posts: OverviewPost[] = media.map((m, i) => {
      const ins = insights[i];
      const likes = m.like_count ?? 0;
      const comments = m.comments_count ?? 0;
      return {
        id: m.id,
        caption: m.caption?.trim().slice(0, 120) ?? null,
        permalink: m.permalink ?? null,
        thumbnailUrl: m.thumbnail_url ?? m.media_url ?? null,
        mediaType: m.media_product_type ?? m.media_type,
        timestamp: m.timestamp,
        views: ins?.views ?? null,
        reach: ins?.reach ?? null,
        likes,
        comments,
        saved: ins?.saved ?? null,
        shares: ins?.shares ?? null,
      };
    });

    const totals = posts.reduce(
      (acc, p) => {
        acc.posts += 1;
        acc.views += p.views ?? 0;
        acc.reach += p.reach ?? 0;
        acc.likes += p.likes;
        acc.comments += p.comments;
        acc.saved += p.saved ?? 0;
        acc.shares += p.shares ?? 0;
        acc.interactions +=
          p.likes + p.comments + (p.saved ?? 0) + (p.shares ?? 0);
        return acc;
      },
      {
        posts: 0,
        views: 0,
        reach: 0,
        likes: 0,
        comments: 0,
        saved: 0,
        shares: 0,
        interactions: 0,
      }
    );

    const accounts = await prisma.instagramAccount.findMany({
      where: { workspaceId },
      orderBy: { connectedAt: "desc" },
      select: { id: true, username: true },
    });

    // Followers is a point-in-time figure and deliberately not part of
    // `totals`, which sums over the selected posts. A failure here must not
    // take down the rest of the overview.
    let followers: number | null = null;
    let followerHistory: FollowerHistoryPoint[] = [];
    try {
      if (accessToken) {
        followers = await ensureFollowerHistory(
          { id: account.id, instagramId: account.instagramId },
          accessToken
        );
      }
      followerHistory = await getFollowerHistory(account.id);
      if (sample) {
        followers = followerHistory.at(-1)?.followers ?? null;
      }
    } catch (err) {
      console.warn(
        "[Instagram Overview] Follower history unavailable:",
        err instanceof Error ? err.message : err
      );
    }

    const daily = await getDailyActivity(account.id, period).catch((err) => {
      console.warn("[Instagram Overview] Daily activity unavailable:", err);
      return [];
    });

    // Needs the insights permission; without it the chart is simply left out.
    const dailyReach =
      accessToken && accessToken.provider === "META"
        ? ((await getDailyReachSeries({ context: accessToken, igUserId: account.instagramId, range: period }).catch(() => null)) ?? [])
        : [];

    const data: OverviewResponse = {
      account: { id: account.id, username: account.username },
      accounts,
      period: { from: period.from, to: period.to, days: period.days.length },
      daily,
      dailyReach,
      provider: account.provider,
      limitations:
        account.provider === "ZERNIO"
          ? [
              "Post reporting covers the 25 most recent Instagram posts.",
              "Insights and follower history require the Zernio Analytics add-on and reflect its last sync. Missing metrics remain unavailable.",
            ]
          : [],
      truncated,
      // With no post in the period nothing was asked, so nothing is missing.
      insightsAvailable: !permissionDenied && (insightsAvailable || media.length === 0),
      followers,
      followerHistory,
      totals,
      posts,
    };

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[Instagram Overview] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load Instagram overview" },
      { status: 500 }
    );
  }
}
