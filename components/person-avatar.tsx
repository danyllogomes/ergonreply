"use client";

import { useState } from "react";

/** Someone's Instagram photo, or the first letter of their name while there is none. */
export function PersonAvatar({ name, picture, size = "h-9 w-9" }: { name: string; picture?: string | null; size?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (picture && broken !== picture) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Instagram's CDN link, signed and short-lived
      <img
        src={picture}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setBroken(picture)}
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span className={`${size} grid shrink-0 place-items-center rounded-full bg-note-peach text-xs font-semibold uppercase text-foreground`}>
      {name.replace(/^@/, "").charAt(0) || "?"}
    </span>
  );
}
