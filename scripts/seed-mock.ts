/**
 * Fill a workspace with sample data to see the dashboard working before a real
 * Instagram account is connected, and remove it again.
 *
 *   npx tsx --env-file=.env.secrets scripts/seed-mock.ts you@example.com
 *   npx tsx --env-file=.env.secrets scripts/seed-mock.ts you@example.com --remove
 *
 * Everything hangs off Instagram accounts whose instagramId starts with
 * "mock_", so removing those accounts removes all of it. The accounts have no
 * access token: the worker and the crons skip them, and nothing is ever sent
 * to Instagram.
 */
import { randomBytes } from "node:crypto";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_SESSION ?? process.env.DATABASE_URL;

const MOCK_PREFIX = "mock_";
const DAY = 24 * 60 * 60 * 1000;

// Small deterministic generator, so two runs produce the same picture.
let seed = 20261202;
function random() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = <T,>(items: T[]): T => items[Math.floor(random() * items.length)];
const between = (min: number, max: number) =>
  Math.floor(min + random() * (max - min + 1));

const HANDLES = [
  "ana.souza", "bruno.lima", "carla.mendes", "diego.rocha", "fernanda.alves",
  "gabriel.costa", "helena.martins", "igor.santos", "julia.ferreira", "lucas.pereira",
  "mariana.gomes", "nathan.ribeiro", "olivia.barros", "pedro.carvalho", "rafaela.dias",
  "samuel.teixeira", "tati.moraes", "vinicius.araujo", "yasmin.cardoso", "caio.nunes",
  "bia.fonseca", "leo.batista", "duda.pires", "thiago.rezende", "lari.campos",
];
const SUFFIXES = ["", "", "_", ".oficial", "_br", "22", ".adv", ".fit", ".mkt", "07"];

const FAILURES = [
  "This message is sent outside of allowed window. [code=10 sub=2534022 type=IGApiException]",
  "The user has blocked messages from this account. [code=551 type=IGApiException]",
  "Comment was deleted before the reply could be sent. [code=100 sub=33 type=IGApiException]",
];

interface CampaignSeed {
  account: 0 | 1;
  name: string;
  goal: string;
  keywords: string[];
  comments: string[];
  dmMessage: string;
  links: Array<{ label: string; url: string }>;
  volume: number;
  clickRate: number;
  ageDays: number;
  isActive: boolean;
  publicReply?: string;
  requireFollow?: boolean;
  dmTrigger?: boolean;
  share?: boolean;
}

const CAMPAIGNS: CampaignSeed[] = [
  {
    account: 0,
    name: "Guia de automação",
    goal: "Capturar leads com o guia gratuito",
    keywords: ["GUIA"],
    comments: ["GUIA", "guia", "GUIA por favor", "quero o GUIA 🙌", "Guia!", "manda o guia"],
    dmMessage: "Oi, {username}! Aqui está o guia que você pediu 👇",
    links: [
      { label: "Baixar o guia", url: "https://ergon.business/guia" },
      { label: "Falar com um especialista", url: "https://ergon.business/contato" },
    ],
    volume: 310,
    clickRate: 0.46,
    ageDays: 28,
    isActive: true,
    publicReply: "Enviado! Olha a sua DM 📩",
    share: true,
  },
  {
    account: 0,
    name: "Lançamento de dezembro",
    goal: "Vender o novo plano",
    keywords: ["QUERO", "LINK"],
    comments: ["QUERO", "quero", "LINK", "eu quero!!", "link por favor", "QUERO 🔥"],
    dmMessage: "Oi, {username}! O lançamento está no ar. Garanta o seu aqui 👇",
    links: [{ label: "Ver o lançamento", url: "https://ergon.business/lancamento" }],
    volume: 190,
    clickRate: 0.38,
    ageDays: 12,
    isActive: true,
    requireFollow: true,
  },
  {
    account: 0,
    name: "Planilha financeira",
    goal: "Lista de e-mails",
    keywords: ["PLANILHA"],
    comments: ["PLANILHA", "planilha", "quero a planilha", "PLANILHA pfv", "Planilha 📊"],
    dmMessage: "Oi, {username}! Sua planilha está aqui 👇",
    links: [{ label: "Abrir a planilha", url: "https://ergon.business/planilha" }],
    volume: 140,
    clickRate: 0.52,
    ageDays: 21,
    isActive: true,
    publicReply: "Te mandei no direct ✅",
  },
  {
    account: 1,
    name: "Aula gratuita",
    goal: "Inscrições na aula ao vivo",
    keywords: ["AULA"],
    comments: ["AULA", "aula", "quero a AULA", "AULA 🎓", "me inscreve na aula"],
    dmMessage: "Oi, {username}! Sua vaga na aula gratuita está garantida. Entre por aqui 👇",
    links: [{ label: "Entrar na aula", url: "https://ergon.business/aula" }],
    volume: 120,
    clickRate: 0.41,
    ageDays: 9,
    isActive: true,
    dmTrigger: true,
  },
  {
    account: 1,
    name: "Cupom Black Friday",
    goal: "Vendas com cupom",
    keywords: ["CUPOM"],
    comments: ["CUPOM", "cupom", "quero o cupom", "CUPOM 🖤", "tem cupom?"],
    dmMessage: "Oi, {username}! Seu cupom de 20% é BLACK20. Use aqui 👇",
    links: [{ label: "Usar o cupom", url: "https://ergon.business/black" }],
    volume: 85,
    clickRate: 0.33,
    ageDays: 30,
    isActive: false,
  },
];

async function main() {
  const args = process.argv.slice(2);
  const email = args.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();
  const remove = args.includes("--remove");
  if (!email) throw new Error("Usage: seed-mock.ts <email> [--remove]");
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL (or DATABASE_URL_SESSION) is required");
  }

  const { prisma } = await import("../lib/db/client");
  const { getPrimaryWorkspace } = await import("../lib/workspace");

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error(`No user with the email ${email}`);
  const workspace = await getPrimaryWorkspace(user.id);
  if (!workspace) throw new Error(`${email} has no workspace`);

  // Accounts cascade to their campaigns, logs, links, clicks and snapshots.
  const removed = await prisma.instagramAccount.deleteMany({
    where: { workspaceId: workspace.id, instagramId: { startsWith: MOCK_PREFIX } },
  });

  async function syncUsage() {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const sent = await prisma.dmLog.count({
      where: { workspaceId: workspace!.id, status: "SENT", dmSentAt: { gte: monthStart } },
    });
    await prisma.workspace.update({
      where: { id: workspace!.id },
      data: { dmsSentThisPeriod: sent, usagePeriodStart: monthStart },
    });
    return sent;
  }

  if (remove) {
    await syncUsage();
    console.log(`Removed ${removed.count} sample account(s) and everything under them.`);
    await prisma.$disconnect();
    return;
  }

  const now = Date.now();
  const accounts = [];
  for (const [index, profile] of [
    { username: "ergon.business", name: "Ergon Business", followers: 18400, growth: 46 },
    { username: "ergon.studio", name: "Ergon Studio", followers: 6200, growth: 19 },
  ].entries()) {
    const account = await prisma.instagramAccount.create({
      data: {
        workspaceId: workspace.id,
        instagramId: `${MOCK_PREFIX}${1001 + index}`,
        username: profile.username,
        name: profile.name,
        accessToken: "",
        tokenExpiresAt: new Date(now + 52 * DAY),
        webhookSubscribed: true,
        connectedAt: new Date(now + (-34 + index * 9) * DAY),
      },
    });
    accounts.push(account);

    let followers = profile.followers - profile.growth * 60;
    const snapshots = [];
    for (let daysAgo = 60; daysAgo >= 0; daysAgo--) {
      followers += between(Math.floor(profile.growth * 0.2), Math.floor(profile.growth * 1.9));
      const date = new Date(now - daysAgo * DAY);
      date.setUTCHours(0, 0, 0, 0);
      snapshots.push({ instagramAccountId: account.id, date, followersCount: followers });
    }
    await prisma.followerSnapshot.createMany({ data: snapshots });
  }

  let totalLogs = 0;
  let totalClicks = 0;
  for (const [index, campaign] of CAMPAIGNS.entries()) {
    const account = accounts[campaign.account];
    const createdAt = new Date(now - campaign.ageDays * DAY);
    const automation = await prisma.automation.create({
      data: {
        workspaceId: workspace.id,
        instagramAccountId: account.id,
        name: campaign.name,
        goal: campaign.goal,
        postId: `${MOCK_PREFIX}media_${index + 1}`,
        postUrl: `https://www.instagram.com/p/${MOCK_PREFIX}${index + 1}/`,
        keywords: campaign.keywords,
        dmMessage: campaign.dmMessage,
        dmTriggerEnabled: campaign.dmTrigger ?? false,
        requireFollow: campaign.requireFollow ?? false,
        followPromptMessage: campaign.requireFollow
          ? "Antes de eu te mandar o link, segue o perfil e toca no botão aqui embaixo 👇"
          : null,
        followPromptButtonLabel: campaign.requireFollow ? "Já estou seguindo" : null,
        linkButtonLabel: campaign.links[0].label,
        publicReplyEnabled: Boolean(campaign.publicReply),
        publicReplyMessage: campaign.publicReply ?? null,
        isActive: campaign.isActive,
        reportShareSlug: campaign.share ? `${MOCK_PREFIX}${randomBytes(6).toString("hex")}` : null,
        createdAt,
      },
    });

    const links = [];
    for (const [position, link] of campaign.links.entries()) {
      links.push(
        await prisma.trackedLink.create({
          data: {
            workspaceId: workspace.id,
            automationId: automation.id,
            slug: `${MOCK_PREFIX}${randomBytes(5).toString("hex")}`,
            label: link.label,
            destinationUrl: link.url,
            position,
            createdAt,
          },
        })
      );
    }

    const logs = [];
    const clicks = [];
    for (let i = 0; i < campaign.volume; i++) {
      // Most comments arrive in the first days after a post goes up.
      const age = Math.pow(random(), 1.8) * campaign.ageDays * DAY;
      const commentedAt = new Date(createdAt.getTime() + age);
      if (commentedAt.getTime() > now) continue;

      const handle = `${pick(HANDLES)}${pick(SUFFIXES)}`;
      const roll = random();
      const status =
        roll < 0.84 ? "SENT"
        : roll < 0.9 ? "FAILED"
        : roll < 0.95 ? "SKIPPED_RATE_LIMIT"
        : roll < 0.985 ? "SKIPPED_DEDUP"
        : "PENDING";
      const sentAt = new Date(commentedAt.getTime() + between(2, 45) * 1000);
      const commentText = pick(campaign.comments);

      logs.push({
        workspaceId: workspace.id,
        automationId: automation.id,
        instagramAccountId: account.id,
        commenterId: `${MOCK_PREFIX}user_${index}_${i}`,
        commenterName: handle,
        commentText,
        commentId: `${MOCK_PREFIX}comment_${index}_${i}`,
        matchedKeyword:
          campaign.keywords.find((keyword) =>
            commentText.toUpperCase().includes(keyword)
          ) ?? campaign.keywords[0],
        status: status as "SENT",
        attempts: status === "FAILED" ? 3 : status === "PENDING" ? 0 : 1,
        dmSentAt: status === "SENT" ? sentAt : null,
        errorMessage: status === "FAILED" ? pick(FAILURES) : null,
        publicReplySentAt: campaign.publicReply && status === "SENT" ? sentAt : null,
        createdAt: commentedAt,
      });

      if (status === "SENT" && random() < campaign.clickRate) {
        const recipientHash = randomBytes(16).toString("base64url").slice(0, 22);
        const clicked = links.length > 1 && random() < 0.27 ? links[1] : links[0];
        const clickCount = random() < 0.18 ? 2 : 1;
        for (let n = 0; n < clickCount; n++) {
          const clickedAt = new Date(sentAt.getTime() + between(20, 6 * 3600) * 1000 + n * 90_000);
          if (clickedAt.getTime() > now) continue;
          clicks.push({
            workspaceId: workspace.id,
            automationId: automation.id,
            instagramAccountId: account.id,
            trackedLinkId: clicked.id,
            recipientHash,
            userAgent: "Instagram 350.0 (iPhone; iOS 18_1)",
            createdAt: clickedAt,
          });
        }
      }
    }

    await prisma.dmLog.createMany({ data: logs });
    if (clicks.length) await prisma.linkClick.createMany({ data: clicks });
    totalLogs += logs.length;
    totalClicks += clicks.length;
  }

  const sentThisMonth = await syncUsage();
  console.log(
    `Sample data in "${workspace.name}": ${accounts.length} accounts, ${CAMPAIGNS.length} campaigns, ${totalLogs} comments, ${totalClicks} clicks, ${sentThisMonth} DMs sent this month.`
  );
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
