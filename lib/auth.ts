import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/db/client";
import { ensureWorkspaceForUser, getPrimaryWorkspace } from "@/lib/workspace";
import { isEmailAllowedToSignIn } from "@/lib/env";
import { verifyAgainstDecoy, verifyPassword } from "@/lib/password";
import {
  clearLoginFailures,
  isLoginBlocked,
  recordLoginFailure,
} from "@/lib/login-rate-limit";

/** Provider id the login form signs in with. */
export const CREDENTIALS_PROVIDER_ID = "credentials";

function clientAddressOf(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0]?.trim() || "unknown";
}

// Stamped into the session token and compared on every request, so changing
// or resetting a password signs out every session issued before it.
function passwordVersion(changedAt: Date | null): number {
  return changedAt?.getTime() ?? 0;
}

export const authConfig = {
  providers: [
    // Sign-in is email and password. Accounts are created by an instance
    // administrator (Settings, Users) or scripts/create-user.ts; nobody can
    // register themselves, so no email delivery is needed.
    Credentials({
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials, request) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        const clientAddress = clientAddressOf(request);
        if (await isLoginBlocked(email, clientAddress)) return null;

        const user = await prisma.user.findUnique({
          where: { email },
          select: {
            id: true,
            email: true,
            name: true,
            passwordHash: true,
            passwordChangedAt: true,
          },
        });

        if (!user?.passwordHash) {
          await verifyAgainstDecoy(password);
          await recordLoginFailure(email, clientAddress);
          return null;
        }
        if (!(await verifyPassword(password, user.passwordHash))) {
          await recordLoginFailure(email, clientAddress);
          return null;
        }

        await clearLoginFailures(email, clientAddress);
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          passwordVersion: passwordVersion(user.passwordChangedAt),
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      return isEmailAllowedToSignIn(user?.email);
    },
    async jwt({ token, user }) {
      if (user?.id) {
        token.sub = user.id;
        token.passwordVersion =
          (user as { passwordVersion?: number }).passwordVersion ?? 0;
      }
      if (!token.sub) return null;

      // Checked on every request: a deleted user, or a password changed after
      // this token was issued, ends the session.
      const current = await prisma.user.findUnique({
        where: { id: token.sub },
        select: { passwordChangedAt: true },
      });
      if (!current) return null;
      if (passwordVersion(current.passwordChangedAt) !== token.passwordVersion) {
        return null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  trustHost: true,
  secret: process.env.NEXTAUTH_SECRET,
} satisfies NextAuthConfig;

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);

export async function getCurrentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

/** The signed-in user's id when they are an instance administrator. */
export async function getCurrentAdminUserId(): Promise<string | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  return user?.isAdmin ? userId : null;
}

export async function getCurrentWorkspaceId(): Promise<string | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const workspace = await getPrimaryWorkspace(userId);
  if (workspace) return workspace.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  const createdWorkspace = await ensureWorkspaceForUser(userId, user?.email);
  return createdWorkspace.id;
}
