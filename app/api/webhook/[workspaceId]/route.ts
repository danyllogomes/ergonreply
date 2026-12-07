import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { parseCommentEvents, verifyWebhookSignature } from "@/lib/meta/webhook";
import { agencyWebhookApp } from "@/lib/meta/workspace-app";
import { processInstagramWebhook } from "@/lib/queue/process-webhook";

/**
 * The webhook of an agency that uses its own Meta app: the address it pastes
 * into that app. Signatures are checked with the agency's secret, and only the
 * agency's accounts connected through that app are handled.
 */
type Params = { params: Promise<{ workspaceId: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const { workspaceId } = await params;
  const searchParams = request.nextUrl.searchParams;
  const app = await agencyWebhookApp(workspaceId);
  const token = app?.values.WEBHOOK_VERIFY_TOKEN;
  if (
    searchParams.get("hub.mode") === "subscribe" &&
    token &&
    searchParams.get("hub.verify_token") === token
  ) {
    return new NextResponse(searchParams.get("hub.challenge"), { status: 200 });
  }
  return NextResponse.json({ success: false, error: "Verification failed" }, { status: 403 });
}

export async function POST(request: NextRequest, { params }: Params) {
  const { workspaceId } = await params;
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  const app = await agencyWebhookApp(workspaceId);

  if (
    !app ||
    !verifyWebhookSignature(rawBody, signature, [
      app.values.FACEBOOK_APP_SECRET,
      app.values.INSTAGRAM_APP_SECRET,
    ])
  ) {
    await prisma.operationalEvent
      .create({
        data: {
          workspaceId: app ? workspaceId : null,
          source: "SYSTEM",
          level: "WARNING",
          message: "Webhook signature verification failed",
          payload: {
            agencyApp: true,
            hadSignatureHeader: Boolean(signature),
            bodyLength: rawBody.length,
          },
        },
      })
      .catch(() => {});
    return NextResponse.json({ success: false, error: "Invalid signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  try {
    await processInstagramWebhook({
      payload: payload as Parameters<typeof parseCommentEvents>[0],
      provider: "META",
      workspaceId,
      ownMetaApp: true,
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Webhook processing failed" }, { status: 500 });
  }
}
