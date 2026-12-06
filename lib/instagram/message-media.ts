import { prisma } from "@/lib/db/client";
import { getMessageDetails, type MetaAuth } from "@/lib/meta/client";

/** Something a direct message carried besides text, ready to show. */
export interface MediaItem {
  type: "reel" | "post" | "story_reply" | "story_mention" | "image" | "video" | "audio" | "file" | "sticker" | "link" | "template";
  /** The media itself, when Instagram hands it over (images, video, audio). */
  url?: string;
  /** A still to show in place of the media. */
  previewUrl?: string;
  /** Where to open it on Instagram. */
  link?: string;
  title?: string;
  /** A message with buttons (sent by a campaign): its text under title, and its buttons. */
  subtitle?: string;
  buttons?: Array<{ title: string; url?: string }>;
}

export interface MessageMediaData {
  items: MediaItem[];
  /** Emoji reactions to the message. */
  reactions: string[];
  /** Instagram has content here it does not hand to apps. */
  unsupported: boolean;
}

/** The kind of a shared link: a reel, a post, or another page. */
function shareType(link: string | undefined): MediaItem["type"] {
  if (!link) return "link";
  if (/instagram\.com\/(reels?|reel)\//i.test(link)) return "reel";
  if (/instagram\.com\/(p|tv)\//i.test(link)) return "post";
  if (/instagram\.com\/stories\//i.test(link)) return "story_mention";
  return "link";
}

const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/**
 * Turn Instagram's message fields (attachments, shares, story, reactions)
 * into a list to show. Defensive: Instagram varies what it fills in.
 */
export function parseMessageMedia(raw: Record<string, unknown>): MessageMediaData {
  const items: MediaItem[] = [];
  const attachments = (raw.attachments as { data?: Array<Record<string, unknown>> } | undefined)?.data ?? [];
  for (const attachment of attachments) {
    // A message with buttons, as campaigns send: the text and its buttons.
    const template = (attachment.generic_template ?? attachment.button_template ?? attachment.template) as
      | { title?: unknown; subtitle?: unknown; text?: unknown; cta?: unknown; buttons?: unknown }
      | undefined;
    if (template && typeof template === "object") {
      const ctas = (Array.isArray(template.cta) ? template.cta : Array.isArray(template.buttons) ? template.buttons : []) as Array<Record<string, unknown>>;
      items.push({
        type: "template",
        title: str(template.title) ?? str(template.text),
        subtitle: str(template.subtitle),
        buttons: ctas.map((cta) => ({ title: str(cta.title) ?? "", url: str(cta.url) })).filter((cta) => cta.title),
      });
      continue;
    }
    const image = attachment.image_data as Record<string, unknown> | undefined;
    const video = attachment.video_data as Record<string, unknown> | undefined;
    const mime = str(attachment.mime_type) ?? "";
    const declared = str(attachment.type)?.toLowerCase();
    const payloadUrl = str((attachment.payload as Record<string, unknown> | undefined)?.url);
    if (declared === "ig_reel" || declared === "reel") {
      items.push({ type: "reel", previewUrl: str(video?.preview_url) ?? str(image?.preview_url), url: str(video?.url) ?? payloadUrl, title: str(attachment.title) });
    } else if (declared === "ig_post" || declared === "share") {
      items.push({ type: "post", previewUrl: str(image?.preview_url) ?? str(image?.url), link: payloadUrl, title: str(attachment.title) });
    } else if (image && (image.render_as_sticker || declared === "sticker")) {
      items.push({ type: "sticker", url: str(image.animated_gif_url) ?? str(image.url) });
    } else if (video) {
      items.push({ type: "video", url: str(video.url), previewUrl: str(video.preview_url) });
    } else if (image) {
      items.push({ type: "image", url: str(image.animated_gif_url) ?? str(image.url), previewUrl: str(image.preview_url) });
    } else if (mime.startsWith("audio/") || declared === "audio") {
      items.push({ type: "audio", url: str(attachment.file_url) ?? payloadUrl });
    } else if (str(attachment.file_url) || payloadUrl) {
      items.push({ type: "file", url: str(attachment.file_url) ?? payloadUrl, title: str(attachment.name) });
    }
  }

  const shares = (raw.shares as { data?: Array<Record<string, unknown>> } | undefined)?.data ?? [];
  for (const share of shares) {
    const link = str(share.link);
    items.push({ type: shareType(link), link, title: str(share.name) ?? str(share.description), previewUrl: str(share.image_url) });
  }

  const story = raw.story as { reply_to?: Record<string, unknown>; mention?: Record<string, unknown> } | undefined;
  if (story?.reply_to) items.push({ type: "story_reply", link: str(story.reply_to.link), previewUrl: str(story.reply_to.link) });
  if (story?.mention) items.push({ type: "story_mention", link: str(story.mention.link), previewUrl: str(story.mention.link) });

  const reactions = ((raw.reactions as { data?: Array<{ reaction?: string; emoji?: string }> } | undefined)?.data ?? [])
    .map((reaction) => reaction.emoji ?? (reaction.reaction === "love" ? "❤️" : reaction.reaction))
    .filter((value): value is string => Boolean(value));

  return { items, reactions, unsupported: raw.is_unsupported === true && items.length === 0 };
}

/** The one word stored on a contact event for what a message carried. */
export function attachmentKind(media: MessageMediaData): string | null {
  const first = media.items[0];
  // Buttons are what the account sent; nothing the person shared.
  if (first?.type === "template") return null;
  if (first) return first.type === "story_reply" || first.type === "story_mention" ? "story" : first.type;
  return media.unsupported ? "unsupported" : null;
}

// How many messages one opening of a conversation may look up on Instagram.
// The rest are looked up the next time; Instagram limits how much an app asks.
const LOOKUPS_PER_OPEN = 10;

/**
 * What each message without text carried. Read from the cache first; the
 * rest asked of Instagram one message at a time, then kept.
 */
export async function getMessagesMedia(
  auth: MetaAuth,
  messages: Array<{ id: string; text: string; unsupported?: boolean }>,
): Promise<Map<string, MessageMediaData>> {
  const wanted = messages.filter((message) => !message.text.trim() || message.unsupported).map((message) => message.id);
  const found = new Map<string, MessageMediaData>();
  if (!wanted.length) return found;

  const cached = await prisma.messageMedia.findMany({ where: { messageId: { in: wanted } } });
  for (const row of cached) {
    const data = row.data as unknown as MessageMediaData;
    // Read before messages with buttons were understood: nothing kept, so read again.
    if (!data.items?.length && !data.unsupported && !data.reactions?.length) continue;
    found.set(row.messageId, data);
  }

  const missing = wanted.filter((id) => !found.has(id)).slice(0, LOOKUPS_PER_OPEN);
  for (const id of missing) {
    try {
      const media = parseMessageMedia(await getMessageDetails(auth, id));
      found.set(id, media);
      await prisma.messageMedia
        .upsert({ where: { messageId: id }, create: { messageId: id, data: media as object }, update: { data: media as object } })
        .catch(() => {});
      const kind = attachmentKind(media);
      if (kind) {
        await prisma.contactEvent.updateMany({ where: { externalId: id, kind: "message" }, data: { attachment: kind } }).catch(() => {});
      }
    } catch (error) {
      console.warn("[Message media] Not read:", error instanceof Error ? error.message : error);
      break;
    }
  }
  return found;
}
