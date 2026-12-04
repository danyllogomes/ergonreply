import { prisma } from "@/lib/db/client";
import { hashRecipientId } from "@/lib/tracking/server";
import { ACTIONS, contactWindow, nextAction, type NextAction } from "./action";
import { classifyStage, engagementScore, STAGES, type Stage } from "./stage";

export interface EngagementContact {
  id: string;
  igUserId: string;
  username: string | null;
  accountId: string;
  /** On the list of people the AI never writes to. */
  blocked: boolean;
  /** The product or topic of their SDR conversation, when known. */
  topic: string | null;
  /** The account's proactive SDR does this action by itself. */
  sdrDoesIt: boolean;
  account: string;
  stage: Stage;
  /** What to do about this person now. */
  action: NextAction;
  /** Which of Instagram's windows is open, and until when. */
  window: "dm" | "comment" | "closed";
  windowClosesAt: string | null;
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
  actions: Record<NextAction, number>;
  /** Accounts whose SDR is not proactive: there, every action waits for a person. */
  manualAccounts: string[];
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

  const [contacts, logs, clicks, talks, events] = await Promise.all([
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
      where: { workspaceId },
      select: {
        igUserId: true,
        status: true,
        agent: { select: { instagramAccountId: true } },
        topic: { select: { name: true } },
      },
    }),
    // When each person last commented and last wrote: what opens the windows.
    prisma.contactEvent.groupBy({
      by: ["contactId", "kind"],
      where: { contact: { workspaceId } },
      _max: { createdAt: true },
    }),
  ]);

  const logsByPerson = new Map<string, { requests: number; sent: number; last: Date | null; lastSent: Date | null }>();
  for (const row of logs) {
    const key = `${row.instagramAccountId}:${row.commenterId}`;
    const entry = logsByPerson.get(key) ?? { requests: 0, sent: 0, last: null, lastSent: null };
    if (row.status !== "SKIPPED_NO_MATCH") entry.requests += row._count._all;
    const last = row._max.createdAt;
    if (row.status === "SENT") {
      entry.sent += row._count._all;
      if (last && (!entry.lastSent || last > entry.lastSent)) entry.lastSent = last;
    }
    if (last && (!entry.last || last > entry.last)) entry.last = last;
    logsByPerson.set(key, entry);
  }
  const clicksByHash = new Map(
    clicks.map((row) => [row.recipientHash as string, { count: row._count._all, last: row._max.createdAt }]),
  );
  const sdrByPerson = new Map(talks.map((row) => [`${row.agent.instagramAccountId}:${row.igUserId}`, row.status]));
  const topicByPerson = new Map(talks.map((row) => [`${row.agent.instagramAccountId}:${row.igUserId}`, row.topic?.name ?? null]));
  const lastEvent = new Map<string, Date>();
  for (const row of events) {
    if (row._max.createdAt) lastEvent.set(`${row.contactId}:${row.kind}`, row._max.createdAt);
  }
  const later = (a: Date | null | undefined, b: Date | null | undefined) => (a && b ? (a > b ? a : b) : (a ?? b ?? null));

  // Accounts whose SDR is switched on and proactive carry out most actions
  // without anyone: the panel says so instead of asking a person to.
  const [agents, accounts] = await Promise.all([
    prisma.sdrAgent.findMany({
      where: { workspaceId, enabled: true, proactive: true },
      select: { instagramAccountId: true, commentRepliesPerDay: true },
    }),
    prisma.instagramAccount.findMany({ where: { workspaceId }, select: { id: true, username: true } }),
  ]);
  const proactive = new Map(agents.map((agent) => [agent.instagramAccountId, agent]));
  const stages = Object.fromEntries(STAGES.map((stage) => [stage, 0])) as Record<Stage, number>;
  const actions = Object.fromEntries(ACTIONS.map((action) => [action, 0])) as Record<NextAction, number>;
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
      qualified: sdrByPerson.get(key) === "QUALIFIED",
    };
    const stage = classifyStage(activity, now);
    stages[stage] += 1;
    const window = contactWindow(
      {
        lastMessageAt: lastEvent.get(`${contact.id}:message`) ?? null,
        // A comment that matched a campaign is in the log even when the
        // contact was adopted from it and has no event of its own.
        lastCommentAt: later(lastEvent.get(`${contact.id}:comment`), log?.last),
        lastReplyAt: log?.lastSent ?? null,
      },
      now,
    );
    const action = nextAction({
      stage,
      window,
      sdrStatus: sdrByPerson.get(key) ?? null,
      blocked: contact.aiBlocked,
      requests,
      clicks: activity.clicks,
    });
    actions[action] += 1;
    return {
      accountId: contact.instagramAccountId,
      blocked: contact.aiBlocked,
      topic: topicByPerson.get(key) ?? null,
      sdrDoesIt:
        proactive.has(contact.instagramAccountId) &&
        (action === "start_sdr" ||
          action === "resend" ||
          action === "with_sdr" ||
          (action === "private_reply" && (proactive.get(contact.instagramAccountId)?.commentRepliesPerDay ?? 0) > 0)),
      action,
      window: window.kind,
      windowClosesAt: window.kind === "closed" ? null : window.closesAt.toISOString(),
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
  return {
    contacts: rows,
    total: rows.length,
    stages,
    actions,
    manualAccounts: accounts.filter((account) => !proactive.has(account.id)).map((account) => account.username),
  };
}
