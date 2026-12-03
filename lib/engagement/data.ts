import { prisma } from "@/lib/db/client";
import { hashRecipientId } from "@/lib/tracking/server";
import { classifyStage, engagementScore, STAGES, type Stage } from "./stage";

export interface EngagementContact {
  id: string;
  igUserId: string;
  username: string | null;
  account: string;
  stage: Stage;
  score: number;
  comments: number;
  messages: number;
  requests: number;
  dmsReceived: number;
  clicks: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface EngagementData {
  contacts: EngagementContact[];
  total: number;
  stages: Record<Stage, number>;
}

/**
 * People who were answered by a campaign before contacts existed are in the
 * DM log only. This copies them over once; later calls find nothing to add.
 */
async function adoptContactsFromLogs(workspaceId: string) {
  await prisma.$executeRaw`
    INSERT INTO "Contact" ("id", "workspaceId", "instagramAccountId", "igUserId", "username", "firstSeenAt", "lastSeenAt")
    SELECT 'log_' || md5(l."instagramAccountId" || ':' || l."commenterId"), ${workspaceId}, l."instagramAccountId",
           l."commenterId", max(l."commenterName"), min(l."createdAt"), max(l."createdAt")
    FROM "DmLog" l
    WHERE l."workspaceId" = ${workspaceId}
    GROUP BY l."instagramAccountId", l."commenterId"
    ON CONFLICT ("instagramAccountId", "igUserId") DO NOTHING`;
}

export async function getEngagement(workspaceId: string, now = new Date()): Promise<EngagementData> {
  await adoptContactsFromLogs(workspaceId);

  const [contacts, logs, clicks, qualified] = await Promise.all([
    prisma.contact.findMany({
      where: { workspaceId },
      orderBy: { lastSeenAt: "desc" },
      take: 2000,
      include: { instagramAccount: { select: { username: true } } },
    }),
    prisma.dmLog.groupBy({
      by: ["instagramAccountId", "commenterId", "status"],
      where: { workspaceId },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.linkClick.groupBy({
      by: ["recipientHash"],
      where: { workspaceId, recipientHash: { not: null } },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.sdrConversation.findMany({
      where: { workspaceId, status: "QUALIFIED" },
      select: { igUserId: true, agent: { select: { instagramAccountId: true } } },
    }),
  ]);

  const logsByPerson = new Map<string, { requests: number; sent: number; last: Date | null }>();
  for (const row of logs) {
    const key = `${row.instagramAccountId}:${row.commenterId}`;
    const entry = logsByPerson.get(key) ?? { requests: 0, sent: 0, last: null };
    if (row.status !== "SKIPPED_NO_MATCH") entry.requests += row._count._all;
    if (row.status === "SENT") entry.sent += row._count._all;
    const last = row._max.createdAt;
    if (last && (!entry.last || last > entry.last)) entry.last = last;
    logsByPerson.set(key, entry);
  }
  const clicksByHash = new Map(
    clicks.map((row) => [row.recipientHash as string, { count: row._count._all, last: row._max.createdAt }]),
  );
  const qualifiedKeys = new Set(qualified.map((row) => `${row.agent.instagramAccountId}:${row.igUserId}`));

  const stages = Object.fromEntries(STAGES.map((stage) => [stage, 0])) as Record<Stage, number>;
  const rows: EngagementContact[] = contacts.map((contact) => {
    const key = `${contact.instagramAccountId}:${contact.igUserId}`;
    const log = logsByPerson.get(key);
    const click = clicksByHash.get(hashRecipientId(contact.igUserId));
    const lastSeenAt = log?.last && log.last > contact.lastSeenAt ? log.last : contact.lastSeenAt;
    const requests = log?.requests ?? 0;
    const activity = {
      // Someone known only from the log still commented once per request.
      comments: Math.max(contact.comments, contact.messages === 0 ? requests : 0),
      messages: contact.messages,
      requests,
      dmsReceived: log?.sent ?? 0,
      clicks: click?.count ?? 0,
      firstSeenAt: contact.firstSeenAt,
      lastSeenAt,
      lastClickAt: click?.last ?? null,
      qualified: qualifiedKeys.has(key),
    };
    const stage = classifyStage(activity, now);
    stages[stage] += 1;
    return {
      id: contact.id,
      igUserId: contact.igUserId,
      username: contact.username,
      account: contact.instagramAccount.username,
      stage,
      score: engagementScore(activity, now),
      comments: activity.comments,
      messages: activity.messages,
      requests: activity.requests,
      dmsReceived: activity.dmsReceived,
      clicks: activity.clicks,
      firstSeenAt: contact.firstSeenAt.toISOString(),
      lastSeenAt: lastSeenAt.toISOString(),
    };
  });

  rows.sort((a, b) => b.score - a.score || b.lastSeenAt.localeCompare(a.lastSeenAt));
  return { contacts: rows.slice(0, 500), total: rows.length, stages };
}
