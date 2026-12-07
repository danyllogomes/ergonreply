import { prisma } from "@/lib/db/client";

/**
 * E-mail through Resend, when the installation has a key (RESEND_API_KEY) and
 * a sender on a verified domain (EMAIL_FROM). Without them nothing is sent and
 * the notice stays inside Tessera only.
 */
export function emailEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail({ to, subject, text }: { to: string[]; subject: string; text: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key || to.length === 0) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "Tessera <avisos@ergon.business>",
        to,
        subject,
        text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) console.error("[email] Resend answered", response.status, await response.text().catch(() => ""));
    return response.ok;
  } catch (error) {
    console.error("[email] could not send", error);
    return false;
  }
}

/** The e-mail of the workspace's owner and admins. */
export async function workspaceManagers(workspaceId: string): Promise<string[]> {
  const members = await prisma.workspaceMember.findMany({
    where: { workspaceId, role: { in: ["OWNER", "ADMIN"] } },
    select: { user: { select: { email: true } } },
  });
  return members.map((member) => member.user.email).filter((email): email is string => Boolean(email));
}
