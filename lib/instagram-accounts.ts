import { prisma } from "@/lib/db/client";

export async function canConnectInstagramAccount({
  workspaceId,
  instagramId,
}: {
  workspaceId: string;
  instagramId: string;
}) {
  const existingAccount = await prisma.instagramAccount.findUnique({
    where: { instagramId },
    select: { workspaceId: true, provider: true },
  });

  if (existingAccount && (existingAccount.workspaceId !== workspaceId || existingAccount.provider === "ZERNIO")) {
    return {
      allowed: false,
      reason: "already_connected" as const,
    };
  }

  // Reconnecting an account the workspace already has is always allowed.
  if (!existingAccount && (await getInstagramAccountLimit(workspaceId)).full) {
    return {
      allowed: false,
      reason: "account_limit" as const,
    };
  }

  return {
    allowed: true,
    reason: null,
  };
}

/**
 * Whether a workspace can take another Instagram account: an agency takes any
 * number, any other workspace one.
 */
export async function getInstagramAccountLimit(workspaceId: string) {
  const [workspace, count] = await Promise.all([
    prisma.workspace.findUnique({ where: { id: workspaceId }, select: { isAgency: true } }),
    prisma.instagramAccount.count({ where: { workspaceId } }),
  ]);
  const isAgency = workspace?.isAgency ?? false;
  return { isAgency, count, full: !isAgency && count >= 1 };
}

export async function getWorkspaceInstagramAccount(
  workspaceId: string,
  instagramAccountId?: string | null
) {
  if (instagramAccountId && instagramAccountId !== "all") {
    return prisma.instagramAccount.findFirst({
      where: { id: instagramAccountId, workspaceId },
    });
  }

  return prisma.instagramAccount.findFirst({
    where: { workspaceId },
    orderBy: { connectedAt: "desc" },
  });
}

