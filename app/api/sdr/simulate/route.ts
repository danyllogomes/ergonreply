import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { nextSdrTurn } from "@/lib/sdr/agent";
import { aiErrorCode } from "@/lib/sdr/errors";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  settings: z.object({
    skill: z.string().max(3000),
    businessContext: z.string().max(2500),
    guidelines: z.string().max(2500),
    questions: z.array(z.string().max(200)).max(8),
    questionOptions: z.array(z.array(z.string().max(40)).max(13)).max(8).optional(),
    handoffMessage: z.string().max(500).nullable(),
    askPhone: z.boolean().optional(),
  }),
  maxReplies: z.number().int().min(1).max(20),
  history: z
    .array(
      z.object({
        role: z.enum(["LEAD", "SDR"]),
        text: z.string().min(1).max(800),
        /** Optional time of the message, to try a lead who comes back later. */
        createdAt: z.coerce.date().optional(),
      }),
    )
    .min(1)
    .max(40),
  previousStatus: z.enum(["QUALIFIED", "NOT_INTERESTED", "NEEDS_HUMAN", "PAUSED"]).optional(),
  /** What the account already knows about the lead, to try the SDR with it. */
  brief: z.string().max(2000).optional(),
  /** Try a message the SDR writes first: a follow-up or the reply to a comment. */
  moment: z.enum(["reply", "nudge", "comment"]).optional(),
  /** The account's products and topics, and the one in use (from 1; 0 none). */
  topics: z
    .array(
      z.object({
        name: z.string().max(80),
        whenToUse: z.string().max(300),
        info: z.string().max(3000),
        approach: z.string().max(2000),
        questions: z.array(z.string().max(200)).max(8),
        handoffMessage: z.string().max(500).nullable(),
      }),
    )
    .max(20)
    .optional(),
  topic: z.number().int().min(0).max(20).optional(),
});

/** Try the agent on a made-up conversation. Nothing is sent to Instagram. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  const { settings, history, maxReplies, previousStatus, brief, moment, topics, topic } = parsed.data;
  const sent = history.filter((message) => message.role === "SDR").length;

  try {
    const turn = await nextSdrTurn({
      workspaceId: context.workspaceId,
      settings,
      history,
      repliesLeft: Math.max(1, maxReplies - sent),
      budget: "interactive",
      previousStatus,
      brief,
      moment,
      topics,
      topic,
    });
    return NextResponse.json({ success: true, data: turn });
  } catch (error) {
    const { code, status } = aiErrorCode(error);
    if (code === "unavailable") console.error("[sdr] simulate failed:", error);
    return NextResponse.json({ success: false, error: code }, { status });
  }
}
