import { prisma } from "@/lib/db/client";
import { leadCounts } from "@/lib/ads/results";
import { optionsOf } from "@/lib/sdr/agent";

/**
 * "What works": groups of leads that do much better or much worse than the
 * rest of the account, with how sure Tessera is.
 *
 * A learning is only "proven" with enough people on both sides (30 each), a
 * difference of at least 30%, and the same direction in both halves of the
 * period. With 10 or more people it is a "signal"; below that, too little data.
 */

export type Confidence = "proven" | "signal" | "weak";
export type Dimension = "source" | "ad" | "topic" | "answer" | "daypart";
export type Measure = "qualified" | "won";

export interface Learning {
  dimension: Dimension;
  /** What the group is: "ad", an ad's name, a topic, "question → answer", a part of the day. */
  label: string;
  question?: string;
  measure: Measure;
  people: number;
  rate: number;
  /** The same rate for everyone else. */
  baseline: number;
  /** rate / baseline − 1. */
  lift: number;
  confidence: Confidence;
}

interface Lead {
  firstSeenAt: Date;
  qualified: boolean;
  won: boolean;
}

export const PROVEN_MIN = 30;
export const SIGNAL_MIN = 10;
export const MIN_LIFT = 0.3;

/** Compare one group of leads with the rest. Pure, for tests. */
export function compareGroup(
  group: Lead[],
  rest: Lead[],
  measure: Measure,
  splitAt: Date,
): Omit<Learning, "dimension" | "label" | "question"> | null {
  if (group.length === 0 || rest.length === 0) return null;
  const rateOf = (leads: Lead[]) => {
    const base = measure === "won" ? leads.filter((lead) => lead.qualified) : leads;
    if (base.length === 0) return null;
    return base.filter((lead) => (measure === "won" ? lead.won : lead.qualified)).length / base.length;
  };
  const rate = rateOf(group);
  const baseline = rateOf(rest);
  if (rate === null || baseline === null) return null;
  const lift = baseline > 0 ? rate / baseline - 1 : rate > 0 ? 1 : 0;
  const size = measure === "won" ? group.filter((lead) => lead.qualified).length : group.length;
  const restSize = measure === "won" ? rest.filter((lead) => lead.qualified).length : rest.length;
  let confidence: Confidence = "weak";
  if (Math.abs(lift) >= MIN_LIFT && size >= SIGNAL_MIN) confidence = "signal";
  if (confidence === "signal" && size >= PROVEN_MIN && restSize >= PROVEN_MIN) {
    // The same direction in both halves of the period.
    const halves = [
      (lead: Lead) => lead.firstSeenAt < splitAt,
      (lead: Lead) => lead.firstSeenAt >= splitAt,
    ].map((inHalf) => {
      const a = rateOf(group.filter(inHalf));
      const b = rateOf(rest.filter(inHalf));
      return a === null || b === null ? null : a - b;
    });
    if (halves.every((difference) => difference !== null && Math.sign(difference) === Math.sign(lift) && difference !== 0)) {
      confidence = "proven";
    }
  }
  return { measure, people: size, rate, baseline, lift, confidence };
}

const DAYPARTS: Array<[string, number, number]> = [
  ["night", 0, 6],
  ["morning", 6, 12],
  ["afternoon", 12, 18],
  ["evening", 18, 24],
];

function daypart(date: Date): string {
  const hour = Number(date.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false })) % 24;
  return DAYPARTS.find(([, from, to]) => hour >= from && hour < to)?.[0] ?? "night";
}

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

export async function learningsFor({
  workspaceId,
  instagramAccountId,
  days = 90,
}: {
  workspaceId: string;
  instagramAccountId?: string | null;
  days?: number;
}): Promise<{ learnings: Learning[]; people: number; qualified: number; won: number; days: number }> {
  const since = new Date(Date.now() - days * 86_400_000);
  const splitAt = new Date(Date.now() - (days / 2) * 86_400_000);
  const contacts = await prisma.contact.findMany({
    where: {
      workspaceId,
      ...(instagramAccountId ? { instagramAccountId } : {}),
      firstSeenAt: { gte: since },
      OR: [{ messages: { gt: 0 } }, { adId: { not: null } }, { stage: { not: "NEW" } }],
    },
    select: {
      igUserId: true,
      instagramAccountId: true,
      firstSeenAt: true,
      stage: true,
      crmSentAt: true,
      adId: true,
      adTitle: true,
    },
  });
  const [campaignLogs, conversations, agents] = await Promise.all([
    prisma.dmLog.findMany({
      where: { workspaceId, status: "SENT", createdAt: { gte: since } },
      select: { instagramAccountId: true, commenterId: true },
      distinct: ["instagramAccountId", "commenterId"],
    }),
    prisma.sdrConversation.findMany({
      where: { workspaceId, createdAt: { gte: since } },
      select: { igUserId: true, answers: true, agent: { select: { instagramAccountId: true } }, topic: { select: { name: true } } },
    }),
    prisma.sdrAgent.findMany({
      where: { workspaceId, ...(instagramAccountId ? { instagramAccountId } : {}) },
      select: { instagramAccountId: true, questions: true, questionOptions: true },
    }),
  ]);
  const adNames = new Map(
    (await prisma.adObject.findMany({ where: { level: "ad", link: { workspaceId } }, select: { id: true, name: true } })).map((ad) => [ad.id, ad.name]),
  );
  const fromCampaign = new Set(campaignLogs.map((log) => `${log.instagramAccountId}:${log.commenterId}`));
  const conversationOf = new Map(conversations.map((item) => [`${item.agent.instagramAccountId}:${item.igUserId}`, item]));

  const leads = contacts.map((contact) => {
    const counts = leadCounts(contact);
    const key = `${contact.instagramAccountId}:${contact.igUserId}`;
    return {
      contact,
      key,
      lead: { firstSeenAt: contact.firstSeenAt, qualified: counts.qualified, won: counts.won } satisfies Lead,
      source: contact.adId ? "ad" : fromCampaign.has(key) ? "campaign" : "organic",
      conversation: conversationOf.get(key),
    };
  });
  const totalWon = leads.filter((item) => item.lead.won).length;
  const deepMeasure: Measure = totalWon >= 5 ? "won" : "qualified";
  const found: Learning[] = [];

  const compareBy = (dimension: Dimension, labelOf: (item: (typeof leads)[number]) => string | null, measure: Measure, minGroup = 1, question?: string) => {
    const groups = new Map<string, Lead[]>();
    const all: Array<[string | null, Lead]> = leads.map((item) => [labelOf(item), item.lead]);
    for (const [label, lead] of all) {
      if (!label) continue;
      groups.set(label, [...(groups.get(label) ?? []), lead]);
    }
    for (const [label, group] of groups) {
      if (group.length < minGroup) continue;
      const rest = all.filter(([other]) => other !== label && other !== null).map(([, lead]) => lead);
      const result = compareGroup(group, rest, measure, splitAt);
      if (result) found.push({ dimension, label, question, ...result });
    }
  };

  compareBy("source", (item) => item.source, "qualified");
  compareBy("ad", (item) => (item.contact.adId ? adNames.get(item.contact.adId) ?? item.contact.adTitle ?? item.contact.adId : null), "qualified", 3);
  compareBy("topic", (item) => item.conversation?.topic?.name ?? null, deepMeasure, 3);
  compareBy("daypart", (item) => daypart(item.contact.firstSeenAt), "qualified");

  // Answers to the qualifying questions, matched to the buttons offered.
  for (const agent of agents) {
    const options = optionsOf(agent.questionOptions, agent.questions.length);
    agent.questions.forEach((question, index) => {
      const choices = options[index];
      if (!choices?.length) return;
      const byNormal = new Map(choices.map((choice) => [normalize(choice), choice]));
      compareBy(
        "answer",
        (item) => {
          if (item.contact.instagramAccountId !== agent.instagramAccountId) return null;
          const answers = Array.isArray(item.conversation?.answers) ? (item.conversation!.answers as Array<{ question?: string; answer?: string }>) : [];
          const answer = answers.find((entry) => entry.question && normalize(entry.question) === normalize(question))?.answer;
          return answer ? byNormal.get(normalize(answer)) ?? null : null;
        },
        deepMeasure,
        3,
        question,
      );
    });
  }

  const order: Record<Confidence, number> = { proven: 0, signal: 1, weak: 2 };
  found.sort((a, b) => order[a.confidence] - order[b.confidence] || Math.abs(b.lift) - Math.abs(a.lift));
  return {
    learnings: found,
    people: leads.length,
    qualified: leads.filter((item) => item.lead.qualified).length,
    won: totalWon,
    days,
  };
}
