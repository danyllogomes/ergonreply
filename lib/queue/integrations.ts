import { Queue, Worker, type Job } from "bullmq";
import { getRedisConnection } from "@/lib/queue/client";

/**
 * Work that talks to systems outside Instagram: the workspace's CRM and
 * Meta's ads and Conversions APIs. Kept apart from the DM queue so a slow CRM
 * never holds back a reply, and retried for longer, since a CRM can be down
 * for a while.
 */

export type CrmEvent = "NEW" | "QUALIFIED" | "NEEDS_HUMAN";

export type IntegrationJob =
  | { kind: "crm-send"; contactId: string; event: CrmEvent }
  | { kind: "capi-send"; contactId: string; eventName: string }
  | { kind: "ads-sync"; linkId: string };

const QUEUE = "integrations";
let queue: Queue<IntegrationJob> | null = null;

export function getIntegrationsQueue(): Queue<IntegrationJob> {
  if (!queue) {
    queue = new Queue<IntegrationJob>(QUEUE, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 6,
        // 1, 2, 4, 8, 16 minutes: about half an hour of retries.
        backoff: { type: "exponential", delay: 60_000 },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return queue;
}

/** Queue a job. Never throws: a lead is never lost because the queue was unreachable. */
export async function queueIntegration(job: IntegrationJob, jobId?: string): Promise<void> {
  try {
    await getIntegrationsQueue().add(job.kind, job, jobId ? { jobId } : undefined);
  } catch (error) {
    console.error("[integrations] could not queue", job.kind, error);
  }
}

async function run(job: Job<IntegrationJob>): Promise<void> {
  const data = job.data;
  if (data.kind === "crm-send") {
    const { deliverToCrm } = await import("@/lib/crm/outbound");
    const result = await deliverToCrm(data.contactId, data.event);
    if (result === "retry") throw new Error("CRM did not accept the lead");
    return;
  }
  if (data.kind === "capi-send") {
    const { sendConversion } = await import("@/lib/ads/conversions");
    const result = await sendConversion(data.contactId, data.eventName);
    if (result === "retry") throw new Error("Meta did not accept the event");
    return;
  }
  if (data.kind === "ads-sync") {
    const { syncAdAccount } = await import("@/lib/ads/sync");
    await syncAdAccount(data.linkId);
  }
}

export function createIntegrationsWorker(): Worker<IntegrationJob> {
  const worker = new Worker<IntegrationJob>(QUEUE, run, {
    connection: getRedisConnection(),
    concurrency: 3,
  });
  worker.on("failed", (job, error) => {
    console.error(`[Integrations] ${job?.name} ${job?.id} failed (attempt ${job?.attemptsMade}):`, error.message);
  });
  return worker;
}
