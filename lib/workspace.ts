import { prisma } from "@/lib/db/client";
import type { Workspace, WorkspaceRole } from "@/app/generated/prisma/client";

function normalizeInviteEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function acceptPendingInvitationsForUser(
  userId: string,
  email?: string | null
): Promise<void> {
  if (!email) return;

  const normalizedEmail = normalizeInviteEmail(email);
  const now = new Date();
  const invitations = await prisma.workspaceInvitation.findMany({
    where: {
      email: normalizedEmail,
      status: "PENDING",
      expiresAt: { gt: now },
    },
  });

  for (const invitation of invitations) {
    await prisma.$transaction([
      prisma.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: invitation.workspaceId,
            userId,
          },
        },
        create: {
          workspaceId: invitation.workspaceId,
          userId,
          role: invitation.role,
        },
        update: {
          role: invitation.role,
        },
      }),
      prisma.workspaceInvitation.update({
        where: { id: invitation.id },
        data: {
          status: "ACCEPTED",
          acceptedAt: now,
        },
      }),
    ]);
  }
}

/** Cookie with the workspace the person chose to work in. */
export const WORKSPACE_COOKIE = "tessera.workspace";

async function chosenWorkspaceId(): Promise<string | null> {
  try {
    const { cookies } = await import("next/headers");
    return (await cookies()).get(WORKSPACE_COOKIE)?.value || null;
  } catch {
    // Outside a request (workers, scripts): there is no choice to honour.
    return null;
  }
}

/**
 * The workspace a user is working in. It is the one they chose (kept in a
 * cookie) when they may open it: as a member, or as an instance administrator,
 * who may open any workspace and acts there as its owner. Otherwise it is
 * their oldest membership.
 */
export async function getWorkspaceMembership(userId: string): Promise<{
  workspace: Workspace;
  role: WorkspaceRole;
} | null> {
  const chosenId = await chosenWorkspaceId();
  if (chosenId) {
    const chosen = await getWorkspaceAccess(userId, chosenId);
    if (chosen) return chosen;
  }

  const membership = await prisma.workspaceMember.findFirst({
    where: { userId },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  });

  if (!membership) return null;

  return {
    workspace: membership.workspace,
    role: membership.role,
  };
}

/** How a user may act in a given workspace, or null when they may not open it. */
export async function getWorkspaceAccess(
  userId: string,
  workspaceId: string
): Promise<{ workspace: Workspace; role: WorkspaceRole } | null> {
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    include: { workspace: true },
  });
  if (membership) {
    return { workspace: membership.workspace, role: membership.role };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  if (!user?.isAdmin) return null;

  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  return workspace ? { workspace, role: "OWNER" } : null;
}

/** The workspaces a user can switch between: all of them for an administrator. */
export async function listAccessibleWorkspaces(
  userId: string
): Promise<{ id: string; name: string }[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  return prisma.workspace.findMany({
    where: user?.isAdmin ? {} : { members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
}

export async function ensureWorkspaceForUser(
  userId: string,
  email?: string | null
): Promise<Workspace> {
  await acceptPendingInvitationsForUser(userId, email);

  const existingMembership = await getWorkspaceMembership(userId);
  if (existingMembership) {
    return existingMembership.workspace;
  }

  const workspaceName = email ? `${email.split("@")[0]}'s workspace` : "My workspace";

  return prisma.workspace.create({
    data: {
      name: workspaceName,
      ownerId: userId,
      members: {
        create: {
          userId,
          role: "OWNER",
        },
      },
    },
  });
}

export async function getPrimaryWorkspace(userId: string): Promise<Workspace | null> {
  const membership = await getWorkspaceMembership(userId);
  return membership?.workspace ?? null;
}
