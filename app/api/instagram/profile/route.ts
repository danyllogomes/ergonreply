import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { getUserInfo } from "@/lib/instagram/provider";
import { createInstagramContext } from "@/lib/instagram/provider";
import { metaCached } from "@/lib/meta/cache";
import { getProfileCard, type MetaAuth } from "@/lib/meta/client";

export const dynamic = "force-dynamic";

// Live profile lookup (username + avatar) for the campaign preview.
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
      { success: false, error: "Instagram account not connected" },
      { status: 400 }
    );
  }

  try {
    const token = await createInstagramContext(account);
    // The whole profile, when Meta is asked directly; kept for half an hour.
    const card =
      token.provider === "META"
        ? await metaCached(`profile-card2:${account.instagramId}`, 1800, () => getProfileCard(token as MetaAuth, account.instagramId)).catch(() => null)
        : null;
    const info = card ?? (await getUserInfo({ context: token }));
    return NextResponse.json(
      {
        success: true,
        data: {
          username: info.username,
          name: info.name ?? null,
          profilePictureUrl: info.profile_picture_url ?? null,
          biography: card?.biography ?? null,
          website: card?.website ?? null,
          followers: info.followers_count ?? null,
          following: card?.follows_count ?? null,
          posts: card?.media_count ?? null,
        },
      },
      { headers: { "Cache-Control": "private, max-age=300" } }
    );
  } catch (err) {
    console.error("[Instagram Profile] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load profile" },
      { status: 500 }
    );
  }
}
