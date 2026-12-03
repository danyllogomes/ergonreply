/**
 * Give the sample accounts a believable Engagement panel and a few SDR Reply
 * conversations. Run after seed-mock.ts; safe to run again.
 *
 *   npx tsx --env-file=.env.secrets scripts/seed-mock-engagement.ts you@example.com
 *
 * Only touches Instagram accounts whose instagramId starts with "mock_", so
 * `seed-mock.ts --remove` removes all of this too.
 */
process.env.DATABASE_URL =
  process.env.DATABASE_URL_SESSION ?? process.env.DATABASE_URL;

const DAY = 24 * 60 * 60 * 1000;
export {};
let seed = 20261203;
function random() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const between = (min: number, max: number) => Math.floor(min + random() * (max - min + 1));

const FANS = [
  "paula.viana", "ricardo.melo", "sofia.antunes", "tales.borges", "ursula.prado",
  "valter.lins", "wanda.reis", "xande.motta", "yuri.falcao", "zeca.amaral",
  "alice.torres", "beto.sampaio", "cris.vidal", "dani.leal", "edu.paiva",
];

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: seed-mock-engagement.ts <email>");
  const { prisma } = await import("../lib/db/client");
  const { hashRecipientId } = await import("../lib/tracking/server");
  const { getEngagement } = await import("../lib/engagement/data");

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`No user ${email}`);
  const member = await prisma.workspaceMember.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: { workspaceId: true },
  });
  if (!member) throw new Error("User has no workspace");
  const workspaceId = member.workspaceId;

  const accounts = await prisma.instagramAccount.findMany({
    where: { workspaceId, instagramId: { startsWith: "mock_" } },
    select: { id: true, username: true },
  });
  if (accounts.length === 0) throw new Error("No sample accounts. Run seed-mock.ts first.");
  const accountIds = accounts.map((account) => account.id);

  // Adopt everyone already in the DM log, then vary what they did.
  await getEngagement(workspaceId);
  const contacts = await prisma.contact.findMany({
    where: { instagramAccountId: { in: accountIds } },
    select: { id: true, igUserId: true, instagramAccountId: true },
    orderBy: { id: "asc" },
  });
  for (const contact of contacts) {
    const roll = random();
    if (roll < 0.3) {
      await prisma.contact.update({
        where: { id: contact.id },
        data: { comments: between(2, 9), messages: roll < 0.1 ? between(1, 4) : 0 },
      });
    }
  }

  // Tie the sample clicks to real sample people, so some of them are "ready".
  const clicks = await prisma.linkClick.findMany({
    where: { instagramAccountId: { in: accountIds } },
    select: { id: true, instagramAccountId: true },
    take: 400,
  });
  const byAccount = new Map<string, typeof contacts>();
  for (const contact of contacts) {
    // Only people a campaign answered can have clicked its link.
    if (!contact.id.startsWith("log_")) continue;
    byAccount.set(contact.instagramAccountId, [...(byAccount.get(contact.instagramAccountId) ?? []), contact]);
  }
  for (const click of clicks) {
    const pool = byAccount.get(click.instagramAccountId) ?? [];
    if (pool.length === 0) continue;
    // A fifth of the people account for the clicks, a few of them repeatedly.
    const person = pool[Math.floor(random() * Math.max(1, Math.floor(pool.length / 8)))];
    await prisma.linkClick.update({
      where: { id: click.id },
      data: { recipientHash: hashRecipientId(person.igUserId) },
    });
  }

  // People who never asked for an offer: regulars, newcomers and gone-quiet.
  const now = Date.now();
  let made = 0;
  for (const account of accounts) {
    for (let index = 0; index < 60; index += 1) {
      const kind = index < 25 ? "engaged" : index < 40 ? "new" : "cooling";
      const lastSeenAt = new Date(now - (kind === "cooling" ? between(35, 90) : between(0, 6)) * DAY);
      const firstSeenAt =
        kind === "new" ? new Date(lastSeenAt.getTime() - between(0, 1) * DAY) : new Date(lastSeenAt.getTime() - between(20, 120) * DAY);
      const igUserId = `mock_fan_${account.id.slice(-6)}_${index}`;
      await prisma.contact.upsert({
        where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId } },
        create: {
          workspaceId,
          instagramAccountId: account.id,
          igUserId,
          username: `${FANS[index % FANS.length]}${index >= FANS.length ? index : ""}`,
          comments: kind === "new" ? between(1, 2) : between(3, 14),
          messages: kind === "engaged" && random() < 0.3 ? between(1, 3) : 0,
          firstSeenAt,
          lastSeenAt,
        },
        update: {},
      });
      made += 1;
    }
  }

  // SDR Reply: an agent on the first sample account and three conversations.
  const account = accounts[0];
  const agent = await prisma.sdrAgent.upsert({
    where: { instagramAccountId: account.id },
    create: {
      workspaceId,
      instagramAccountId: account.id,
      enabled: false,
      mode: "AUTO",
      businessContext:
        "Concessionária de exemplo. Carros novos e seminovos, aceitamos troca e financiamento por bancos parceiros. Aberto de segunda a sábado, das 9h às 18h.",
      guidelines:
        "Seja informal e breve. Nunca informe preços nem prometa descontos. Se o lead quiser test drive, passe para um vendedor.",
      questions: ["Você está pensando em trocar de carro?", "É para agora ou ainda está pesquisando?", "O que você procura?"],
      handoffMessage: "Perfeito! Um dos nossos vendedores vai te chamar aqui em alguns minutos.",
    },
    update: {},
  });

  const talks = [
    {
      igUserId: "mock_lead_marina",
      username: "marina.alves",
      status: "QUALIFIED",
      summary: "Marina quer trocar de carro até o mês que vem e procura um SUV automático seminovo.",
      answers: [
        { question: "Você está pensando em trocar de carro?", answer: "Sim, o atual está velho" },
        { question: "É para agora ou ainda está pesquisando?", answer: "Até o mês que vem" },
        { question: "O que você procura?", answer: "SUV automático, seminovo" },
      ],
      messages: [
        ["LEAD", "Oi! Vi o reel do SUV 😍", "RECEIVED"],
        ["SDR", "Oi, Marina! Que bom te ver por aqui 😊 Você está pensando em trocar de carro?", "SENT"],
        ["LEAD", "Tô sim, o meu já está pedindo aposentadoria", "RECEIVED"],
        ["SDR", "Entendi! É para agora ou você ainda está pesquisando?", "SENT"],
        ["LEAD", "Quero resolver até o mês que vem", "RECEIVED"],
        ["SDR", "Perfeito. E o que você procura: SUV, sedã, automático?", "SENT"],
        ["LEAD", "SUV automático, de preferência seminovo", "RECEIVED"],
        ["SDR", "Perfeito! Um dos nossos vendedores vai te chamar aqui em alguns minutos.", "SENT"],
      ],
    },
    {
      igUserId: "mock_lead_otavio",
      username: "otavio.ramos",
      status: "ACTIVE",
      summary: "Otávio tem interesse e ainda não disse quando pretende comprar.",
      answers: [{ question: "Você está pensando em trocar de carro?", answer: "Sim" }],
      messages: [
        ["LEAD", "Boa tarde, vocês aceitam carro na troca?", "RECEIVED"],
        ["SDR", "Boa tarde, Otávio! Aceitamos sim 🙂 Você está pensando em trocar de carro?", "SENT"],
        ["LEAD", "Estou, quero algo mais novo", "RECEIVED"],
        ["SDR", "Que ótimo! É para agora ou você ainda está pesquisando?", "SENT"],
      ],
    },
    {
      igUserId: "mock_lead_livia",
      username: "livia.couto",
      status: "NEEDS_HUMAN",
      summary: "Lívia perguntou o valor da parcela de um modelo específico. Precisa de um vendedor.",
      answers: [],
      messages: [
        ["LEAD", "Qual o valor da parcela do sedã branco do último post?", "RECEIVED"],
        ["SDR", "Oi, Lívia! Valores e parcelas quem confirma é o nosso time. Já chamei uma pessoa para te responder aqui.", "SENT"],
      ],
    },
    {
      igUserId: "mock_lead_renato",
      username: "renato.farias",
      status: "WAITING",
      summary: null,
      answers: [],
      messages: [["LEAD", "Oi, tudo bem? Vocês têm hatch automático seminovo?", "RECEIVED"]],
    },
  ] as const;

  for (const [order, talk] of talks.entries()) {
    const existing = await prisma.sdrConversation.findUnique({
      where: { agentId_igUserId: { agentId: agent.id, igUserId: talk.igUserId } },
    });
    if (existing) continue;
    const start = now - (order + 1) * 3 * 60 * 60 * 1000;
    await prisma.sdrConversation.create({
      data: {
        workspaceId,
        agentId: agent.id,
        igUserId: talk.igUserId,
        username: talk.username,
        status: talk.status,
        summary: talk.summary,
        answers: [...talk.answers],
        replies: talk.messages.filter(([role, , status]) => role === "SDR" && status === "SENT").length,
        lastMessageAt: new Date(start + talk.messages.length * 60_000),
        messages: {
          create: talk.messages.map(([role, text, status], index) => ({
            role,
            text,
            status,
            createdAt: new Date(start + index * 60_000),
          })),
        },
      },
    });
    await prisma.contact.upsert({
      where: { instagramAccountId_igUserId: { instagramAccountId: account.id, igUserId: talk.igUserId } },
      create: {
        workspaceId,
        instagramAccountId: account.id,
        igUserId: talk.igUserId,
        username: talk.username,
        messages: talk.messages.filter(([role]) => role === "LEAD").length,
      },
      update: {},
    });
  }

  const result = await getEngagement(workspaceId);
  console.log(`Sample engagement ready: ${contacts.length} varied, ${made} added, ${clicks.length} clicks tied.`);
  console.log(result.stages);
  console.log("Now run seed-mock-windows.ts to open some contact windows.");
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
