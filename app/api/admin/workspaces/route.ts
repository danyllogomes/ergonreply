import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdminUserId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";

export const runtime = "nodejs";

const createSchema = z.object({ name: z.string().trim().min(1).max(80) });

const updateSchema = z.object({
  workspaceId: z.string().min(1),
  isAgency: z.boolean().optional(),
  name: z.string().trim().min(1).max(80).optional(),
});

function forbidden() {
  return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
}

/** Every workspace, for the instance administrator to manage. */
async function listWorkspaces() {
  const workspaces = await prisma.workspace.findMany({
    orderBy: [{ isAgency: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      isAgency: true,
      owner: { select: { email: true } },
      _count: { select: { members: true, instagramAccounts: true } },
    },
  });
  return workspaces.map(({ owner, _count, ...workspace }) => ({
    ...workspace,
    ownerEmail: owner.email,
    memberCount: _count.members,
    instagramAccountCount: _count.instagramAccounts,
  }));
}

export async function GET() {
  if (!(await getCurrentAdminUserId())) return forbidden();
  return NextResponse.json({ success: true, data: { workspaces: await listWorkspaces() } });
}

/** Creates an agency owned by the administrator, who then adds its people. */
export async function POST(request: NextRequest) {
  const adminId = await getCurrentAdminUserId();
  if (!adminId) return forbidden();
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  await prisma.workspace.create({
    data: {
      name: parsed.data.name,
      isAgency: true,
      ownerId: adminId,
      members: { create: { userId: adminId, role: "OWNER" } },
    },
  });
  return NextResponse.json({ success: true, data: { workspaces: await listWorkspaces() } });
}

/** Renames a workspace or turns it into an agency, or back. */
export async function PATCH(request: NextRequest) {
  if (!(await getCurrentAdminUserId())) return forbidden();
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
  }
  const { workspaceId, isAgency, name } = parsed.data;

  // Back to one account only when it holds at most one.
  if (isAgency === false) {
    const accounts = await prisma.instagramAccount.count({ where: { workspaceId } });
    if (accounts > 1) {
      return NextResponse.json({ success: false, error: "too_many_accounts" }, { status: 409 });
    }
  }

  const updated = await prisma.workspace.updateMany({
    where: { id: workspaceId },
    data: { ...(isAgency === undefined ? {} : { isAgency }), ...(name ? { name } : {}) },
  });
  if (!updated.count) {
    return NextResponse.json({ success: false, error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: { workspaces: await listWorkspaces() } });
}
