import * as meta from "@/lib/meta/client";
import type { InstagramContext } from "./context";

// Sending, behind one signature per kind of message. `postId` is kept on the
// comment replies for callers that pass it; the Graph API does not need it.

export async function sendPrivateReply({
  context,
  instagramAccountId,
  commentId,
  message,
}: {
  context: InstagramContext;
  instagramAccountId: string;
  commentId: string;
  message: string;
  postId?: string;
}) {
  return meta.sendPrivateReply(context, instagramAccountId, commentId, message);
}

export async function sendPrivateReplyWithButton({
  context,
  instagramAccountId,
  commentId,
  text,
  buttonTitle,
  payload,
}: {
  context: InstagramContext;
  instagramAccountId: string;
  commentId: string;
  text: string;
  buttonTitle: string;
  payload: string;
  postId?: string;
}) {
  return meta.sendPrivateReplyWithButton(
    context,
    instagramAccountId,
    commentId,
    text,
    buttonTitle,
    payload
  );
}

export async function sendDirectMessageWithButton({
  context,
  instagramAccountId,
  userId,
  text,
  buttonTitle,
  payload,
}: {
  context: InstagramContext;
  instagramAccountId: string;
  userId: string;
  text: string;
  buttonTitle: string;
  payload: string;
}) {
  return meta.sendDirectMessageWithButton(
    context,
    instagramAccountId,
    userId,
    text,
    buttonTitle,
    payload
  );
}

export async function sendPrivateReplyWithLinkButton({
  context,
  instagramAccountId,
  commentId,
  text,
  buttons,
}: {
  context: InstagramContext;
  instagramAccountId: string;
  commentId: string;
  text: string;
  buttons: meta.LinkButton[];
  postId?: string;
}) {
  return meta.sendPrivateReplyWithLinkButton(
    context,
    instagramAccountId,
    commentId,
    text,
    buttons
  );
}

export async function sendDirectMessage({
  context,
  instagramAccountId,
  userId,
  message,
  quickReplies,
}: {
  context: InstagramContext;
  instagramAccountId: string;
  userId: string;
  message: string;
  /** Tap-to-answer options. */
  quickReplies?: string[];
}) {
  return quickReplies?.length
    ? meta.sendDirectMessage(context, instagramAccountId, userId, message, quickReplies)
    : meta.sendDirectMessage(context, instagramAccountId, userId, message);
}

export async function sendDirectMessageWithLinkButton({
  context,
  instagramAccountId,
  userId,
  text,
  buttons,
}: {
  context: InstagramContext;
  instagramAccountId: string;
  userId: string;
  text: string;
  buttons: meta.LinkButton[];
}) {
  return meta.sendDirectMessageWithLinkButton(
    context,
    instagramAccountId,
    userId,
    text,
    buttons
  );
}

export async function sendCommentReply({
  context,
  commentId,
  message,
}: {
  context: InstagramContext;
  commentId: string;
  message: string;
  postId?: string;
}) {
  return meta.sendCommentReply(context, commentId, message);
}
