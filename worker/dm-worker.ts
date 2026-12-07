import { createDMWorker } from "@/lib/queue/dm-worker";
import { recordWorkerHeartbeat } from "@/lib/ops/worker-health";
import { reconcileComments } from "@/lib/polling/comment-reconciler";
import { attachPendingNextReels } from "@/lib/automation/attach-next-reel";
import { runProactiveSweep } from "@/lib/sdr/proactive";
import { classifyPendingContacts } from "@/lib/engagement/intent";
import { createIntegrationsWorker } from "@/lib/queue/integrations";
import { syncDueAdAccounts } from "@/lib/ads/sync";
import os from "node:os";

const worker = createDMWorker();
// The CRM, Meta's ads and Conversions APIs.
const integrations = createIntegrationsWorker();
const startedAt = new Date().toISOString();
const HEARTBEAT_INTERVAL_MS = 30_000;
// Polling safety net for comments that webhooks miss. Runs in the worker because
// it must fire every few minutes and Vercel's free crons only run once a day.
const POLL_INTERVAL_MS = Number(
  process.env.COMMENT_POLL_INTERVAL_MS ?? 5 * 60_000
);

console.log("[DM Worker] Started");

async function heartbeat() {
  try {
    await recordWorkerHeartbeat({
      pid: process.pid,
      hostname: os.hostname(),
      startedAt,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[DM Worker] Heartbeat failed:", message);
  }
}

void heartbeat();
const heartbeatTimer = setInterval(() => void heartbeat(), HEARTBEAT_INTERVAL_MS);

async function poll() {
  try {
    const attached = await attachPendingNextReels();
    if (attached.bound > 0 || attached.failedAccounts > 0) {
      console.log("[DM Worker] Next-reel attachment:", attached);
    }
    await reconcileComments();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[DM Worker] Comment reconciliation failed:", message);
  }
  // On its own, so a failed comment sweep never holds back a follow-up that
  // has only hours left to go out.
  try {
    const sdr = await runProactiveSweep();
    if (sdr.started + sdr.nudged + sdr.reminded > 0) {
      console.log("[DM Worker] Proactive SDR:", sdr);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[DM Worker] Proactive SDR sweep failed:", message);
  }
  // What new conversations are about, for the Engagement ranking.
  try {
    const read = await classifyPendingContacts(40);
    if (read > 0) console.log("[DM Worker] Conversations read:", read);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[DM Worker] Reading conversations failed:", message);
  }
  // Connected ad accounts are read again every few hours.
  try {
    const queued = await syncDueAdAccounts();
    if (queued > 0) console.log("[DM Worker] Ad accounts to read:", queued);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[DM Worker] Ad account sync failed:", message);
  }
}

// Kick off one sweep shortly after boot, then on a fixed interval.
setTimeout(() => void poll(), 10_000);
const pollTimer = setInterval(() => void poll(), POLL_INTERVAL_MS);

async function shutdown(signal: string) {
  console.log(`[DM Worker] ${signal} received, closing worker`);
  clearInterval(heartbeatTimer);
  clearInterval(pollTimer);
  await worker.close();
  await integrations.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
