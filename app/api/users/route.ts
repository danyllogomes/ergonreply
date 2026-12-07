import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdminUserId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import {
  hashPassword,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/lib/password";
import { ensureWorkspaceForUser, getPrimaryWorkspace } from "@/lib/workspace";

export const runtime = "nodejs";

const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH)
  .max(MAX_PASSWORD_LENGTH);

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().max(120).optional(),
  password: passwordSchema,
  // "mine" adds the user to the administrator's current workspace and
  // "workspace" to `workspaceId`, both with `role`; "own" gives them a
  // separate workspace they own, and "agency" a new agency they own.
  placement: z.enum(["mine", "workspace", "own", "agency"]).default("mine"),
  workspaceId: z.string().min(1).optional(),
  agencyName: z.string().trim().min(1).max(80).optional(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

const deleteSchema = z.object({ userId: z.string().min(1) });

const resetSchema = z.object({
  userId: z.string().min(1),
  password: passwordSchema,
});

function unauthorized() {
  return NextResponse.json(
    { success: false, error: "forbidden" },
    { status: 403 }
  );
}

async function listUsers() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      name: true,
      isAdmin: true,
      createdAt: true,
      workspaceMembers: {
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { role: true, workspace: { select: { name: true } } },
      },
      ownedWorkspaces: {
        select: { name: true, _count: { select: { members: true } } },
      },
    },
  });

  return users.map(({ workspaceMembers, ownedWorkspaces, ...user }) => ({
    ...user,
    workspaceName: workspaceMembers[0]?.workspace.name ?? null,
    role: workspaceMembers[0]?.role ?? null,
    // Workspaces nobody else is in: deleting the user deletes them too.
    soleWorkspaces: ownedWorkspaces
      .filter((workspace) => workspace._count.members <= 1)
      .map((workspace) => workspace.name),
  }));
}

export async function GET() {
  if (!(await getCurrentAdminUserId())) return unauthorized();
  return NextResponse.json({ success: true, data: { users: await listUsers() } });
}

export async function POST(request: NextRequest) {
  const adminId = await getCurrentAdminUserId();
  if (!adminId) return unauthorized();

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "invalid" },
      { status: 400 }
    );
  }
  const { email, name, password, placement, role, workspaceId, agencyName } = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { success: false, error: "email_taken" },
      { status: 409 }
    );
  }

  const joinWorkspaceId =
    placement === "workspace"
      ? workspaceId
      : placement === "mine"
        ? (await getPrimaryWorkspace(adminId))?.id
        : undefined;
  if (placement === "workspace") {
    const target = joinWorkspaceId
      ? await prisma.workspace.findUnique({ where: { id: joinWorkspaceId }, select: { id: true } })
      : null;
    if (!target) {
      return NextResponse.json(
        { success: false, error: "invalid" },
        { status: 400 }
      );
    }
  }

  const user = await prisma.user.create({
    data: {
      email,
      name: name || null,
      passwordHash: await hashPassword(password),
      passwordChangedAt: new Date(),
      ...(joinWorkspaceId
        ? {
            workspaceMembers: {
              create: { workspaceId: joinWorkspaceId, role },
            },
          }
        : {}),
    },
    select: { id: true },
  });

  if (placement === "agency") {
    await prisma.workspace.create({
      data: {
        name: agencyName || `${email.split("@")[0]}'s agency`,
        isAgency: true,
        ownerId: user.id,
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
  } else if (!joinWorkspaceId) {
    await ensureWorkspaceForUser(user.id, email);
  }

  return NextResponse.json({ success: true, data: { users: await listUsers() } });
}

export async function PATCH(request: NextRequest) {
  if (!(await getCurrentAdminUserId())) return unauthorized();

  const parsed = resetSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "invalid" },
      { status: 400 }
    );
  }

  const updated = await prisma.user.updateMany({
    where: { id: parsed.data.userId },
    data: {
      passwordHash: await hashPassword(parsed.data.password),
      // Ends every session the user already had.
      passwordChangedAt: new Date(),
    },
  });
  if (updated.count === 0) {
    return NextResponse.json(
      { success: false, error: "not_found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true });
}

/**
 * Deletes a user. A workspace they own passes to its longest-standing other
 * member (an admin first); a workspace with nobody else in it is deleted with
 * everything in it.
 */
export async function DELETE(request: NextRequest) {
  const adminId = await getCurrentAdminUserId();
  if (!adminId) return unauthorized();

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "invalid" },
      { status: 400 }
    );
  }
  const { userId } = parsed.data;
  if (userId === adminId) {
    return NextResponse.json(
      { success: false, error: "self" },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ownedWorkspaces: {
        select: {
          id: true,
          members: {
            where: { userId: { not: userId } },
            orderBy: { createdAt: "asc" },
            select: { id: true, userId: true, role: true },
          },
        },
      },
    },
  });
  if (!user) {
    return NextResponse.json(
      { success: false, error: "not_found" },
      { status: 404 }
    );
  }

  await prisma.$transaction(async (tx) => {
    for (const workspace of user.ownedWorkspaces) {
      const heir =
        workspace.members.find((member) => member.role === "ADMIN") ??
        workspace.members[0];
      if (!heir) continue;
      await tx.workspace.update({
        where: { id: workspace.id },
        data: { ownerId: heir.userId },
      });
      await tx.workspaceMember.update({
        where: { id: heir.id },
        data: { role: "OWNER" },
      });
    }
    await tx.user.delete({ where: { id: userId } });
  });

  return NextResponse.json({ success: true, data: { users: await listUsers() } });
}
