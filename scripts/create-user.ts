/**
 * Create a user, or set the password of an existing one, from the terminal.
 * This is how the first administrator gets in: nobody can register through
 * the login page.
 *
 *   npx tsx --env-file=.env.secrets scripts/create-user.ts you@example.com --admin
 *
 * The password is asked for without echo and never appears in the command
 * line. It can also be piped on stdin.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

// The database client reads DATABASE_URL when first used. A session-mode
// connection, when the env file has one, suits a one-off script better.
process.env.DATABASE_URL =
  process.env.DATABASE_URL_SESSION ?? process.env.DATABASE_URL;

function readPiped(): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data.split(/\r?\n/)[0] ?? ""));
  });
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    let muted = false;
    const output = new Writable({
      write(chunk, _encoding, callback) {
        if (!muted) process.stdout.write(chunk);
        callback();
      },
    });
    const rl = createInterface({ input: process.stdin, output, terminal: true });
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  const args = process.argv.slice(2);
  const email = args.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();
  const admin = args.includes("--admin");
  if (!email || !email.includes("@")) {
    throw new Error("Usage: create-user.ts <email> [--admin]");
  }
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL (or DATABASE_URL_SESSION) is required");
  }

  const { isValidPassword, hashPassword } = await import("../lib/password");

  let password: string;
  if (process.stdin.isTTY) {
    password = await askHidden(`Password for ${email}: `);
    if ((await askHidden("Repeat password: ")) !== password) {
      throw new Error("The passwords do not match");
    }
  } else {
    password = await readPiped();
  }
  if (!isValidPassword(password)) {
    throw new Error("The password must have between 8 and 200 characters");
  }

  const { prisma } = await import("../lib/db/client");
  const { ensureWorkspaceForUser } = await import("../lib/workspace");

  const credentials = {
    passwordHash: await hashPassword(password),
    passwordChangedAt: new Date(),
    ...(admin ? { isAdmin: true } : {}),
  };
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, ...credentials },
    update: credentials,
    select: { id: true, isAdmin: true },
  });
  const workspace = await ensureWorkspaceForUser(user.id, email);

  console.log(
    `Ready: ${email}${user.isAdmin ? " (administrator)" : ""}, workspace "${workspace.name}".`
  );
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
