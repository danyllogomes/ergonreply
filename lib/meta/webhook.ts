import { createHmac, timingSafeEqual } from "crypto";

export function verifyWebhookSignature(
  payload: string,
  signature: string | null,
  // The secrets of the app the webhook belongs to: the platform's by default,
  // an agency's own app at that agency's webhook address.
  appSecrets: Array<string | undefined> = [
    process.env.FACEBOOK_APP_SECRET,
    process.env.INSTAGRAM_APP_SECRET,
  ]
): boolean {
  if (!signature) return false;

  // Instagram-Login apps sign webhooks with the Instagram app secret, while
  // Facebook-Login apps use the Facebook app secret. Both belong to the same
  // app, so accept a signature that matches either — this avoids a config
  // guess about which key Meta uses for a given app type.
  const secrets = appSecrets.filter((s): s is string => Boolean(s));

  if (secrets.length === 0) {
    throw new Error(
      "FACEBOOK_APP_SECRET or INSTAGRAM_APP_SECRET is required to verify webhooks"
    );
  }

  return secrets.some((secret) => {
    const expected =
      "sha256=" + createHmac("sha256", secret).update(payload).digest("hex");
    try {
      return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    } catch {
      return false;
    }
  });
}

export interface WebhookCommentEvent {
  instagramAccountId: string;
  commentId: string;
  commentText: string;
  commenterId: string;
  commenterName?: string;
  mediaId: string;
  /**
   * Set only when the comment was left on an ad: the id of the organic post
   * the ad was created from. Campaigns are configured against that post, so
   * matching has to consider it as well as mediaId.
   */
  originalMediaId?: string;
  /** The ad the comment was left on, when it was one. */
  adId?: string;
  adTitle?: string;
}

interface WebhookReferral {
  ref?: string;
  ad_id?: string;
  source?: string;
  type?: string;
  ads_context_data?: { ad_title?: string; photo_url?: string; video_url?: string; post_id?: string };
}

export interface WebhookAdReferral {
  instagramAccountId: string;
  senderId: string;
  adId?: string;
  ref?: string;
  title?: string;
  mediaUrl?: string;
}

/**
 * Where a conversation came from: an ad that opens Direct (with the ad's id
 * and title) or an ig.me link carrying a ref.
 */
export function parseAdReferrals(payload: WebhookPayload): WebhookAdReferral[] {
  const found: WebhookAdReferral[] = [];
  if (payload.object !== "instagram") return found;
  for (const entry of payload.entry ?? []) {
    for (const messaging of entry.messaging ?? []) {
      if (messaging.message?.is_echo) continue;
      const referral = messaging.message?.referral ?? messaging.referral;
      const senderId = messaging.sender?.id;
      const accountId = entry.id ?? messaging.recipient?.id;
      if (!referral || !senderId || !accountId || senderId === accountId) continue;
      const adId = referral.ad_id ? String(referral.ad_id) : undefined;
      if (!adId && !referral.ref) continue;
      const context = referral.ads_context_data;
      found.push({
        instagramAccountId: accountId,
        senderId,
        adId,
        ref: referral.ref || undefined,
        title: context?.ad_title || undefined,
        mediaUrl: context?.photo_url || context?.video_url || undefined,
      });
    }
  }
  return found;
}

interface WebhookEntry {
  id: string;
  time: number;
  changes?: Array<{
    field: string;
    value: {
      id?: string;
      comment_id?: string;
      text?: string;
      from?: {
        id?: string;
        username?: string;
      };
      media?: {
        id?: string;
        // Present when media_product_type is "AD": the ad copy gets its own
        // media id, and this points back to the post it was boosted from.
        original_media_id?: string;
        ad_id?: string;
        ad_title?: string;
        media_product_type?: string;
      };
      media_id?: string;
    };
  }>;
  messaging?: Array<{
    sender?: { id?: string };
    recipient?: { id?: string };
    postback?: { mid?: string; title?: string; payload?: string };
    // An ig.me link with a ref opened in an existing conversation.
    referral?: WebhookReferral;
    read?: { watermark?: number; seq?: number };
    message?: {
      mid?: string;
      text?: string;
      is_echo?: boolean;
      is_deleted?: boolean;
      is_unsupported?: boolean;
      attachments?: Array<{ type?: string; payload?: { url?: string; title?: string } }>;
      // The first message after a click on an ad that opens Direct, or on an
      // ig.me link with a ref.
      referral?: WebhookReferral;
    };
  }>;
}

export interface WebhookShareEvent {
  instagramAccountId: string;
  messageId: string;
  senderId: string;
  /** "reel", "post", "story", "image", "video", "audio", "file", "sticker", "link" or "unsupported". */
  attachment: string;
}

/** The word stored for a webhook attachment type. */
function attachmentWord(type: string | undefined): string {
  switch ((type ?? "").toLowerCase()) {
    case "ig_reel":
    case "reel":
      return "reel";
    case "share":
    case "ig_post":
      return "post";
    case "story_mention":
    case "story_reply":
      return "story";
    case "image":
    case "video":
    case "audio":
    case "file":
    case "sticker":
      return type!.toLowerCase();
    default:
      return type ? "link" : "unsupported";
  }
}

/**
 * Direct messages that carry only something shared (a reel, a post, a story,
 * a picture, audio) and no text. They are not answered by campaigns or the
 * SDR, but they are an interaction to count, told apart from written ones.
 */
export function parseShareEvents(payload: WebhookPayload): WebhookShareEvent[] {
  const events: WebhookShareEvent[] = [];
  if (payload.object !== "instagram") return events;
  for (const entry of payload.entry ?? []) {
    for (const messaging of entry.messaging ?? []) {
      const message = messaging.message;
      if (!message || message.is_echo || message.is_deleted) continue;
      if (message.text?.trim()) continue;
      const messageId = message.mid;
      const senderId = messaging.sender?.id;
      const accountId = entry.id ?? messaging.recipient?.id;
      if (!messageId || !senderId || !accountId || senderId === accountId) continue;
      events.push({
        instagramAccountId: accountId,
        messageId,
        senderId,
        attachment: message.is_unsupported && !message.attachments?.length
          ? "unsupported"
          : attachmentWord(message.attachments?.[0]?.type),
      });
    }
  }
  return events;
}

export interface WebhookMessageEvent {
  instagramAccountId: string;
  messageId: string;
  messageText: string;
  senderId: string;
}

export interface WebhookPostbackEvent {
  instagramAccountId: string;
  userId: string;
  payload: string;
  mid?: string;
}

export interface WebhookReadEvent {
  instagramAccountId: string;
  userId: string;
  watermark?: number;
}

interface WebhookPayload {
  object: string;
  entry: WebhookEntry[];
}

export function parseCommentEvents(payload: WebhookPayload): WebhookCommentEvent[] {
  const events: WebhookCommentEvent[] = [];

  if (payload.object !== "instagram") {
    return events;
  }

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "comments") continue;

      const value = change.value;
      const commentId = value?.id ?? value?.comment_id;
      const mediaId = value?.media?.id ?? value?.media_id;
      // A comment on a boosted post arrives with the ad's media id, while the
      // campaign is set up against the organic post. Keep both so the worker
      // can match either one.
      const originalMediaId =
        value?.media?.original_media_id === mediaId
          ? undefined
          : value?.media?.original_media_id;
      const commenterId = value?.from?.id;

      if (!entry.id || !commentId || !mediaId || !commenterId) {
        continue;
      }

      // Skip the connected account's own comments and comment replies.
      // A private reply to yourself is rejected by Meta, so queueing one
      // only produces a failed log and wasted retries.
      if (commenterId === entry.id) {
        continue;
      }

      events.push({
        instagramAccountId: entry.id,
        commentId,
        commentText: value.text ?? "",
        commenterId,
        commenterName: value.from?.username,
        mediaId,
        originalMediaId,
        adId: value?.media?.ad_id ? String(value.media.ad_id) : undefined,
        adTitle: value?.media?.ad_title || undefined,
      });
    }
  }

  return events;
}

/**
 * Parse button-tap postbacks (from an opening DM's button) out of a webhook
 * payload. Each event carries the tapping user's IGSID and our postback payload.
 */
export function parsePostbackEvents(
  payload: WebhookPayload
): WebhookPostbackEvent[] {
  const events: WebhookPostbackEvent[] = [];

  if (payload.object !== "instagram") return events;

  for (const entry of payload.entry ?? []) {
    for (const messaging of entry.messaging ?? []) {
      const postbackPayload = messaging.postback?.payload;
      const userId = messaging.sender?.id;
      const accountId = entry.id ?? messaging.recipient?.id;

      if (!postbackPayload || !userId || !accountId) continue;
      // Ignore echoes of the account's own actions.
      if (userId === accountId) continue;

      events.push({
        instagramAccountId: accountId,
        userId,
        payload: postbackPayload,
        mid: messaging.postback?.mid,
      });
    }
  }

  return events;
}

/**
 * Parse inbound Instagram DMs out of a webhook payload. These drive the
 * keyword-triggered autoreply: a user messages the account, and a campaign
 * with `dmTriggerEnabled` whose keywords match the text replies to them.
 *
 * Echoes (messages the account itself sent, including our own autoreplies),
 * deletions, and attachment-only messages with no text are dropped here so
 * the worker never sees them — an echo would otherwise let an autoreply
 * containing its own keyword trigger itself.
 */
export function parseMessageEvents(
  payload: WebhookPayload
): WebhookMessageEvent[] {
  const events: WebhookMessageEvent[] = [];

  if (payload.object !== "instagram") return events;

  for (const entry of payload.entry ?? []) {
    for (const messaging of entry.messaging ?? []) {
      const message = messaging.message;
      if (!message) continue;
      if (message.is_echo || message.is_deleted || message.is_unsupported) {
        continue;
      }

      const text = message.text?.trim();
      const messageId = message.mid;
      const senderId = messaging.sender?.id;
      const accountId = entry.id ?? messaging.recipient?.id;

      if (!text || !messageId || !senderId || !accountId) continue;
      // Ignore anything the connected account sent to itself.
      if (senderId === accountId) continue;

      events.push({
        instagramAccountId: accountId,
        messageId,
        messageText: text,
        senderId,
      });
    }
  }

  return events;
}

/**
 * Parse Instagram DM read receipts. When a user reads an opening DM but does
 * not tap its button, the webhook route uses this to schedule the reveal after
 * a short grace period.
 */
export function parseReadEvents(payload: WebhookPayload): WebhookReadEvent[] {
  const events: WebhookReadEvent[] = [];

  if (payload.object !== "instagram") return events;

  for (const entry of payload.entry ?? []) {
    for (const messaging of entry.messaging ?? []) {
      if (!messaging.read) continue;

      const userId = messaging.sender?.id;
      const accountId = entry.id ?? messaging.recipient?.id;

      if (!userId || !accountId) continue;
      if (userId === accountId) continue;

      events.push({
        instagramAccountId: accountId,
        userId,
        watermark: messaging.read.watermark,
      });
    }
  }

  return events;
}
