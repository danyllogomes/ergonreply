/**
 * Open Instagram's contact windows for some people of the sample accounts:
 * recent direct messages (24 hours) and recent comments (7 days), so the
 * Engagement panel has someone under every next action.
 *
 *   npx tsx --env-file=.env.secrets scripts/seed-mock-windows.ts you@example.com
 *
 * The windows are relative to now and close on their own: run it again to
 * refresh them. Run seed-mock.ts and seed-mock-engagement.ts first.
 */
process.env.DATABASE_URL =
  process.env.DATABASE_URL_SESSION ?? process.env.DATABASE_URL;

const HOUR = 60 * 60 * 1000;
export {};

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: seed-mock-windows.ts <email>");
  const { prisma } = await import("../lib/db/client");
  const { getEngagement } = await import("../lib/engagement/data");

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`No user ${email}`);
  const member = await prisma.workspaceMember.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: { workspaceId: true },
  });
  if (!member) throw new Error("User has no workspace");

  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId: member.workspaceId, instagramId: { startsWith: "mock_" } },
    select: { id: true },
  });
  const people = await prisma.contact.findMany({
    where: { instagramAccountId: { in: accounts.map((account) => account.id) } },
    select: { id: true, igUserId: true },
    orderBy: { id: "asc" },
  });

  const now = Date.now();
  async function mark(contactId: string, kind: "message" | "comment", hoursAgo: number) {
    const createdAt = new Date(now - hoursAgo * HOUR);
    const externalId = `sample_${kind}`;
    await prisma.contactEvent.upsert({
      where: { contactId_kind_externalId: { contactId, kind, externalId } },
      create: { contactId, kind, externalId, createdAt },
      update: { createdAt },
    });
    await prisma.contact.update({ where: { id: contactId }, data: { lastSeenAt: createdAt } });
  }

  const leads = people.filter((person) => person.igUserId.startsWith("mock_lead_"));
  for (const [index, lead] of leads.entries()) await mark(lead.id, "message", 2 + index * 5);
  const fans = people.filter((person) => person.igUserId.startsWith("mock_fan_"));
  for (const [index, fan] of fans.slice(0, 8).entries()) await mark(fan.id, "message", 1 + index * 2.5);
  for (const [index, fan] of fans.slice(30, 44).entries()) await mark(fan.id, "comment", 6 + index * 11);
  // People a campaign answered who then wrote back: some clicked, some did not.
  const before = await getEngagement(member.workspaceId);
  const answered = before.contacts.filter((contact) => contact.id.startsWith("log_") && contact.requests > 0);
  const clicked = answered.filter((contact) => contact.clicks > 0).slice(0, 6);
  const unclicked = answered.filter((contact) => contact.clicks === 0).slice(0, 7);
  for (const [index, person] of [...clicked, ...unclicked].entries()) await mark(person.id, "message", 0.5 + index * 1.7);

  const result = await getEngagement(member.workspaceId);
  console.log(result.actions);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(String(error).slice(0, 600));
  process.exit(1);
});
