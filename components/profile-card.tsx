"use client";

import { useEffect, useState } from "react";
import { PersonAvatar } from "@/components/person-avatar";
import { useI18n } from "@/lib/i18n/provider";

interface Profile {
  username: string;
  name: string | null;
  profilePictureUrl: string | null;
  biography: string | null;
  website: string | null;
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

  // Only a web address is linked; anything else the profile holds is left as text.
  const site = profile?.website && /^https?:\/\//i.test(profile.website) ? profile.website : null;

  return (
    <section className="profile-card flex min-w-0 flex-1 items-center gap-3.5 rounded-xl px-4 py-3 lg:max-w-2xl">
      <a
        href={`https://www.instagram.com/${handle}/`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`@${handle}`}
        className="profile-card-photo shrink-0 rounded-full p-[2px]"
      >
        <PersonAvatar name={handle} picture={profile?.profilePictureUrl} size="h-12 w-12" />
      </a>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="truncate text-[15px] font-semibold tracking-tight">{profile?.name || `@${handle}`}</span>
          <a
            href={`https://www.instagram.com/${handle}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="profile-card-soft truncate text-xs hover:underline"
          >
            @{handle}
          </a>
        </p>
        {profile?.biography && (
          <p title={profile.biography} className="mt-1 line-clamp-3 whitespace-pre-line text-xs leading-[1.35]">
            {profile.biography}
          </p>
        )}
        {site && (
          <a href={site} target="_blank" rel="noopener noreferrer" className="mt-0.5 block truncate text-xs font-semibold underline-offset-2 hover:underline">
            {site.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
          </a>
        )}
      </div>
      <dl className="flex shrink-0 gap-4 pl-1">
        {counts
          .filter(([, value]) => value !== null && value !== undefined)
          .map(([label, value]) => (
            <div key={label} className="text-center">
              <dd className="figure text-[15px] font-semibold leading-5">{(value as number).toLocaleString(locale)}</dd>
              <dt className="profile-card-soft text-[11px] lowercase leading-4">{label}</dt>
            </div>
          ))}
      </dl>
    </section>
  );
}
