"use client";

import { useEffect, useState } from "react";
import { PersonAvatar } from "@/components/person-avatar";
import { useI18n } from "@/lib/i18n/provider";

interface Profile {
  username: string;
  name: string | null;
  profilePictureUrl: string | null;
  biography: string | null;
  followers: number | null;
  following: number | null;
  posts: number | null;
}

/** The account as Instagram shows it at the top of a profile, on a gold card. */
export function ProfileCard({
  accountId,
  username,
  followers,
}: {
  accountId: string;
  /** Shown at once, while the rest of the profile loads. */
  username: string;
  followers: number | null;
}) {
  const { t, locale } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/instagram/profile?instagramAccountId=${encodeURIComponent(accountId)}`)
      .then((response) => response.json())
      .then((json) => alive && json?.success && setProfile(json.data))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [accountId]);

  const handle = profile?.username ?? username;
  const counts: Array<[string, number | null | undefined]> = [
    [t("Posts"), profile?.posts],
    [t("followers"), profile?.followers ?? followers],
    [t("following"), profile?.following],
  ];

  return (
    <section className="profile-card flex w-full flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
      <span className="profile-card-photo shrink-0 self-start rounded-full p-[3px] sm:self-center">
        <PersonAvatar name={handle} picture={profile?.profilePictureUrl} size="h-20 w-20" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xl font-semibold tracking-tight">{profile?.name || `@${handle}`}</p>
        {profile?.name && <p className="profile-card-soft truncate text-sm">@{handle}</p>}
        {profile?.biography && (
          <p className="mt-2 line-clamp-3 max-w-2xl whitespace-pre-line text-sm leading-5">{profile.biography}</p>
        )}
      </div>
      <dl className="flex shrink-0 gap-6 sm:gap-8">
        {counts
          .filter(([, value]) => value !== null && value !== undefined)
          .map(([label, value]) => (
            <div key={label} className="sm:text-center">
              <dd className="figure text-xl font-semibold tracking-tight">{(value as number).toLocaleString(locale)}</dd>
              <dt className="profile-card-soft text-xs lowercase">{label}</dt>
            </div>
          ))}
      </dl>
    </section>
  );
}
