import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { cleanNumbers } from "@/lib/leads/numbers";

export const runtime = "nodejs";

const save = z.object({
  averageTicket: z.union([z.number(), z.string(), z.null()]).optional(),
  marginPct: z.union([z.number(), z.string(), z.null()]).optional(),
  maxCostPerClient: z.union([z.number(), z.string(), z.null()]).optional(),
});

/** The client fills in their numbers through the link the team sent: no login. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const numbers = await prisma.businessNumbers.findUnique({ where: { numbersSlug: slug }, select: { id: true } });
  if (!numbers) return NextResponse.json({ success: false, error: "not found" }, { status: 404 });
  const parsed = save.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  await prisma.businessNumbers.update({
    where: { id: numbers.id },
    data: { ...cleanNumbers(parsed.data), updatedBy: "client" },
  });
  return NextResponse.json({ success: true });
}
