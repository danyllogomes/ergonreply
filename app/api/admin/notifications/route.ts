import { NextResponse } from "next/server";
import { getCurrentAdminUserId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";

export const runtime = "nodejs";

function forbidden() {
  return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
}

/** The latest notes for the instance administrators, and how many are unread. */
export async function GET() {
  if (!(await getCurrentAdminUserId())) return forbidden();
  const [notifications, unread] = await Promise.all([
    prisma.adminNotification.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.adminNotification.count({ where: { readAt: null } }),
  ]);
  return NextResponse.json({ success: true, data: { notifications, unread } });
}

/** Marks every note read. */
export async function POST() {
  if (!(await getCurrentAdminUserId())) return forbidden();
  await prisma.adminNotification.updateMany({
    where: { readAt: null },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ success: true });
}
