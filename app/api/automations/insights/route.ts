import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";

export const runtime = "nodejs";

const TIME_ZONE = "America/Sao_Paulo";
const MAX_DAYS = 60;

const dayOf = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
const hourOf = (date: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE }).format(date));

export interface CampaignDay {
  date: string;
  comments: number;
  sent: number;
  clicks: number;
}

export interface CampaignInsights {
  days: CampaignDay[];
  hours: Array<{ hour: number; comments: number }>;
  keywords: Array<{ keyword: string; count: number }>;
  funnel: { comments: number; sent: number; clicked: number };
  outcomes: { sent: number; skipped: number; failed: number; pending: number };
  publicReplies: number;
}

/** One campaign's activity over time, for the charts on its page. */
export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const campaign = await prisma.automation.findFirst({ where: { id, workspaceId }, select: { id: true, createdAt: true } });
  if (!campaign) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

  const [logs, clicks] = await Promise.all([
    prisma.dmLog.findMany({
      where: { automationId: id },
      select: { status: true, createdAt: true, matchedKeyword: true, publicReplySentAt: true },
      orderBy: { createdAt: "desc" },
      take: 20000,
    }),
    prisma.linkClick.findMany({
      where: { automationId: id },
      select: { createdAt: true, recipientHash: true, ipHash: true },
      take: 50000,
    }),
  ]);

  // Every day from the campaign's start (at most 60 days back) to today.
  const today = new Date();
  const first = new Date(Math.max(campaign.createdAt.getTime(), today.getTime() - (MAX_DAYS - 1) * 86_400_000));
  const firstActivity = [logs.at(-1)?.createdAt, ...clicks.map((c) => c.createdAt)]
    .filter((d): d is Date => Boolean(d))
    .reduce((min, d) => (d < min ? d : min), first);
  const start = new Date(Math.max(firstActivity.getTime(), today.getTime() - (MAX_DAYS - 1) * 86_400_000));
  const byDay = new Map<string, CampaignDay>();
  for (let t = start.getTime(); dayOf(new Date(t)) <= dayOf(today); t += 86_400_000) {
    const date = dayOf(new Date(t));
    byDay.set(date, { date, comments: 0, sent: 0, clicks: 0 });
  }
  byDay.set(dayOf(today), byDay.get(dayOf(today)) ?? { date: dayOf(today), comments: 0, sent: 0, clicks: 0 });

  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, comments: 0 }));
  const keywords = new Map<string, number>();
  const outcomes = { sent: 0, skipped: 0, failed: 0, pending: 0 };
  let publicReplies = 0;
  for (const log of logs) {
    const day = byDay.get(dayOf(log.createdAt));
    if (day) {
      day.comments += 1;
      if (log.status === "SENT") day.sent += 1;
    }
    hours[hourOf(log.createdAt)].comments += 1;
    if (log.matchedKeyword) {
      const word = log.matchedKeyword.toLowerCase();
      keywords.set(word, (keywords.get(word) ?? 0) + 1);
    }
    if (log.status === "SENT") outcomes.sent += 1;
    else if (log.status === "FAILED") outcomes.failed += 1;
    else if (log.status === "PENDING") outcomes.pending += 1;
    else if (log.status.startsWith("SKIPPED")) outcomes.skipped += 1;
    if (log.publicReplySentAt) publicReplies += 1;
  }
  const people = new Set<string>();
  for (const click of clicks) {
    const day = byDay.get(dayOf(click.createdAt));
    if (day) day.clicks += 1;
    const who = click.recipientHash ?? click.ipHash;
    if (who) people.add(who);
  }

  const data: CampaignInsights = {
    days: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    hours,
    keywords: [...keywords.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([keyword, count]) => ({ keyword, count })),
    funnel: { comments: logs.length, sent: outcomes.sent, clicked: people.size },
    outcomes,
    publicReplies,
  };
  return NextResponse.json({ success: true, data });
}
