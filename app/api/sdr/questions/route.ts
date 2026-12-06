import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { optionsOf } from "@/lib/sdr/agent";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const runtime = "nodejs";

/** The account's qualifying questions with their buttons, to send by hand from the inbox. */
export async function GET(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const accountId = request.nextUrl.searchParams.get("instagramAccountId") ?? "";
  const agent = await prisma.sdrAgent.findFirst({
    where: { workspaceId: context.workspaceId, instagramAccountId: accountId },
    select: { questions: true, questionOptions: true },
  });
  const questions = agent?.questions ?? [];
  const options = optionsOf(agent?.questionOptions, questions.length);
  return NextResponse.json({
    success: true,
    data: { questions: questions.map((text, index) => ({ text, options: options[index] })) },
  });
}
