import type { I18n } from "@/lib/i18n";

/**
 * System history messages are stored in English when they happen. These
 * patterns put the known ones in the reader's language; anything technical
 * after them (an error from a server) stays as it came.
 */
export function translateOperationalMessage(message: string, t: I18n["t"]): string {
  let m: RegExpMatchArray | null;

  if ((m = message.match(/^Comment sweep "(.*)" \[(.*)\]: (\d+) enqueued, (\d+) matched, (\d+) already replied$/))) {
    return t('Comment check on "{campaign}" [{keywords}]: {enqueued} queued, {matched} matched, {replied} already answered', {
      campaign: m[1], keywords: m[2], enqueued: m[3], matched: m[4], replied: m[5],
    });
  }
  if ((m = message.match(/^History filled in for @(\S+): (\d+) comments, (\d+) messages, (\d+) contacts$/))) {
    return t("History filled in for @{username}: {comments} comments, {messages} messages, {contacts} contacts", {
      username: m[1], comments: m[2], messages: m[3], contacts: m[4],
    });
  }
  if ((m = message.match(/^DM worker job (\S+) failed: ([\s\S]*)$/))) {
    return t("Sending job {job} failed: {error}", { job: m[1], error: m[2] });
  }
  if ((m = message.match(/^DM worker process error: ([\s\S]*)$/))) {
    return t("Sending system error: {error}", { error: m[1] });
  }
  if ((m = message.match(/^Token refresh failed for @(\S+): ([\s\S]*)$/))) {
    return t("Instagram access renewal failed for @{username}: {error}", { username: m[1], error: m[2] });
  }
  if ((m = message.match(/^Instagram connection not completed: ([\s\S]*)$/))) {
    return t("Instagram connection not completed: {reason}", { reason: m[1] });
  }
  switch (message) {
    case "Follow gate rejected a button tap":
      return t("Follow check refused a button tap");
    case "Webhook signature verification failed":
      return t("An Instagram event arrived with an invalid signature");
    case "Instagram connection failed":
      return t("Instagram connection failed");
    case "Follower snapshot failed":
      return t("Daily follower count failed");
  }
  return message;
}
