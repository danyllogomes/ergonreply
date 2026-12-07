"use client";

import type { StaticMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import type { MediaItem, MessageMediaData } from "@/lib/instagram/message-media";

const LABELS: Record<MediaItem["type"], StaticMessageKey> = {
  reel: "Reel",
  post: "Post",
  story_reply: "Replied to a story",
  story_mention: "Mentioned you in a story",
  image: "Image",
  video: "Video",
  audio: "Audio",
  file: "File",
  sticker: "Sticker",
  link: "Link",
  template: "Message with buttons",
};

function Item({ item, mine }: { item: MediaItem; mine: boolean }) {
  const { t } = useI18n();
  const label = t(LABELS[item.type]);
  const frame = `block overflow-hidden rounded-md border ${mine ? "border-white/30" : "border-border"}`;

  if (item.type === "template") {
    // A campaign message: its text, then its buttons as Instagram shows them.
    return (
      <div className="space-y-2">
        {item.title && <p className="whitespace-pre-wrap break-words">{item.title}</p>}
        {item.subtitle && <p className="whitespace-pre-wrap break-words text-xs opacity-80">{item.subtitle}</p>}
        {item.buttons && item.buttons.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {item.buttons.map((button, index) => {
              const look = `block rounded-lg px-3 py-1.5 text-center text-sm font-semibold ${
                mine ? "bg-background/15 hover:bg-background/25" : "border border-border bg-surface hover:bg-surface-hover"
              }`;
              return button.url ? (
                <a key={index} href={button.url} target="_blank" rel="noopener noreferrer" className={look}>
                  {button.title} ↗
                </a>
              ) : (
                <span key={index} className={look}>
                  {button.title}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  }
  if (item.type === "sticker" && item.url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.url} alt={label} className="h-24 w-24 object-contain" loading="lazy" />;
  }
  if (item.type === "image" && item.url) {
    return (
      <a href={item.url} target="_blank" rel="noopener noreferrer" className={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.previewUrl ?? item.url} alt={label} className="max-h-64 w-full object-cover" loading="lazy" />
      </a>
    );
  }
  if (item.type === "video" && item.url) {
    return <video src={item.url} poster={item.previewUrl} controls preload="none" className={`${frame} max-h-72 w-full`} />;
  }
  if (item.type === "audio" && item.url) {
    return <audio src={item.url} controls preload="none" className="w-full max-w-xs" />;
  }
  // Reels, posts, stories and links: a card that opens on Instagram.
  const href = item.link ?? item.url;
  const body = (
    <span className={`flex items-center gap-3 p-2 ${mine ? "bg-background/10" : "bg-stone/60"}`}>
      {item.previewUrl && /^https?:\/\/.+\.(jpe?g|png|webp|gif)(\?|$)/i.test(item.previewUrl) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.previewUrl} alt="" className="h-14 w-14 shrink-0 rounded object-cover" loading="lazy" />
      ) : (
        <span
          aria-hidden
          className={`grid h-14 w-14 shrink-0 place-items-center rounded text-lg ${mine ? "bg-background/20" : "bg-surface"}`}
        >
          {item.type === "reel" || item.type === "video" ? "▶" : item.type === "link" ? "↗" : "▣"}
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-xs font-semibold">{label}</span>
        {item.title && <span className="mt-0.5 line-clamp-2 block text-xs opacity-80">{item.title}</span>}
        {href && <span className="mt-0.5 block text-[11px] underline opacity-80">{t("Open on Instagram")}</span>}
      </span>
    </span>
  );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={frame}>
      {body}
    </a>
  ) : (
    <span className={frame}>{body}</span>
  );
}

/** What a direct message carried besides text, shown inside its bubble. */
export function MessageMedia({ media, mine }: { media: MessageMediaData; mine: boolean }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      {media.items.map((item, index) => (
        <Item key={index} item={item} mine={mine} />
      ))}
      {media.unsupported && (
        <p className="text-xs italic opacity-80">
          {t("Shared content Instagram does not show to apps (usually a reel or post). Open the chat on Instagram to see it.")}
        </p>
      )}
      {media.reactions.length > 0 && <p className="text-sm">{media.reactions.join(" ")}</p>}
    </div>
  );
}
