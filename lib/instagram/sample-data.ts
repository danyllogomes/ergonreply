import type {
  InstagramMedia,
  InstagramMediaInsights,
} from "@/lib/meta/client";

/**
 * Sample accounts, created by scripts/seed-mock.ts, show the product working
 * before a real Instagram account is connected. They have no access token, so
 * the routes that read Instagram live answer from this file instead. Nothing
 * here is ever sent to Instagram.
 */
export const SAMPLE_ACCOUNT_PREFIX = "mock_";

export function isSampleAccount(account: { instagramId: string }): boolean {
  return account.instagramId.startsWith(SAMPLE_ACCOUNT_PREFIX);
}

export const SAMPLE_SEND_ERROR =
  "Esta é uma conta de exemplo: as mensagens não são enviadas ao Instagram.";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// The same account always gets the same numbers.
function generator(seedText: string) {
  let seed = 7;
  for (const char of seedText) seed = (seed * 31 + char.charCodeAt(0)) % 4294967296;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const POSTS: Array<{ caption: string; kind: "REELS" | "FEED"; word: string }> = [
  { caption: "Comente GUIA e receba o nosso guia de automação no direct 📩", kind: "REELS", word: "GUIA" },
  { caption: "O lançamento de dezembro chegou. Comente QUERO que eu te mando o link 🔥", kind: "REELS", word: "QUERO" },
  { caption: "Planilha financeira gratuita para organizar o seu mês. Comente PLANILHA 📊", kind: "FEED", word: "PLANILHA" },
  { caption: "Aula gratuita ao vivo na quinta. Comente AULA para garantir a vaga 🎓", kind: "REELS", word: "AULA" },
  { caption: "Black Friday: comente CUPOM e receba 20% de desconto 🖤", kind: "FEED", word: "CUPOM" },
  { caption: "3 erros que travam o crescimento do seu perfil (o 2º quase todo mundo comete)", kind: "REELS", word: "3 erros" },
  { caption: "Bastidores da nossa semana de gravações 🎬", kind: "REELS", word: "Bastidores" },
  { caption: "Como responder 200 comentários por dia sem perder o fim de semana", kind: "FEED", word: "Como" },
  { caption: "Antes e depois: o perfil de uma cliente em 60 dias", kind: "FEED", word: "Antes" },
  { caption: "Você ainda responde direct por direct? Assista até o final", kind: "REELS", word: "Direct" },
  { caption: "Checklist do post que vende: salve para consultar depois ✅", kind: "FEED", word: "Checklist" },
  { caption: "O que mudou no algoritmo neste mês, em 40 segundos", kind: "REELS", word: "Algoritmo" },
  { caption: "Depoimento da Mariana: de 2 para 30 leads por semana", kind: "REELS", word: "Depoimento" },
  { caption: "5 ideias de conteúdo para a sua próxima semana", kind: "FEED", word: "5 ideias" },
  { caption: "Respondendo as dúvidas de vocês sobre automação 💬", kind: "REELS", word: "Dúvidas" },
  { caption: "Por que o seu link na bio não converte", kind: "FEED", word: "Link" },
];

const TINTS = ["#c98a5e", "#7a5c8a", "#4a6b73", "#8a5c4a", "#5c7a4a", "#3f5a8a"];

function thumbnail(word: string, index: number): string {
  const tint = TINTS[index % TINTS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="${tint}"/><circle cx="250" cy="70" r="90" fill="#ffffff" fill-opacity="0.14"/><text x="24" y="290" font-family="sans-serif" font-size="34" font-weight="700" fill="#ffffff">${word}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface SampleMedia extends InstagramMedia {
  insights: InstagramMediaInsights;
}

/** Recent posts, newest first. The first five are the seeded campaigns' posts. */
export function getSampleMedia(
  account: { instagramId: string },
  max: number
): SampleMedia[] {
  const random = generator(account.instagramId);
  // A larger account gets larger numbers.
  const scale = account.instagramId.endsWith("1") ? 1 : 0.38;
  const now = Date.now();

  return POSTS.slice(0, Math.max(1, max)).map((post, index) => {
    const reach = Math.round((4200 + random() * 21000) * scale);
    const views = post.kind === "REELS" ? Math.round(reach * (1.3 + random() * 1.4)) : undefined;
    const likes = Math.round(reach * (0.045 + random() * 0.05));
    const comments = Math.round(reach * (0.006 + random() * 0.02) * (index < 5 ? 2.4 : 1));
    const saved = Math.round(reach * (0.008 + random() * 0.02));
    const shares = Math.round(reach * (0.004 + random() * 0.015));
    const image = thumbnail(post.word, index);

    return {
      id: `${SAMPLE_ACCOUNT_PREFIX}media_${index + 1}`,
      caption: post.caption,
      media_type: post.kind === "REELS" ? "VIDEO" : "IMAGE",
      media_product_type: post.kind,
      media_url: image,
      thumbnail_url: image,
      timestamp: new Date(now - (1 + index * 2.7) * DAY).toISOString(),
      like_count: likes,
      comments_count: comments,
      insights: {
        views,
        reach,
        saved,
        shares,
        total_interactions: likes + comments + saved + shares,
      },
    };
  });
}

interface SampleThread {
  username: string;
  hoursAgo: number;
  messages: Array<{ fromMe: boolean; text: string }>;
}

const THREADS: SampleThread[] = [
  {
    username: "ana.souza",
    hoursAgo: 0.2,
    messages: [
      { fromMe: false, text: "GUIA" },
      { fromMe: true, text: "Oi, ana.souza! Aqui está o guia que você pediu 👇" },
      { fromMe: false, text: "Recebi, obrigada! Vocês atendem empresas pequenas também?" },
    ],
  },
  {
    username: "bruno.lima",
    hoursAgo: 1.5,
    messages: [
      { fromMe: false, text: "QUERO" },
      { fromMe: true, text: "Antes de eu te mandar o link, segue o perfil e toca no botão aqui embaixo 👇" },
      { fromMe: false, text: "Já estou seguindo" },
      { fromMe: true, text: "Oi, bruno.lima! O lançamento está no ar. Garanta o seu aqui 👇" },
      { fromMe: false, text: "Qual é o valor do plano anual?" },
    ],
  },
  {
    username: "carla.mendes",
    hoursAgo: 3,
    messages: [
      { fromMe: false, text: "PLANILHA pfv" },
      { fromMe: true, text: "Oi, carla.mendes! Sua planilha está aqui 👇" },
      { fromMe: false, text: "Amei 😍 funciona no celular?" },
      { fromMe: true, text: "Funciona sim! É só abrir pelo Google Planilhas." },
    ],
  },
  {
    username: "diego.rocha_br",
    hoursAgo: 7,
    messages: [
      { fromMe: false, text: "Vi o story de hoje, tem como me explicar melhor como funciona?" },
      { fromMe: true, text: "Claro! Você posta, as pessoas comentam a palavra-chave e a gente responde no direct na hora." },
      { fromMe: false, text: "Show, vou testar essa semana" },
    ],
  },
  {
    username: "fernanda.alves",
    hoursAgo: 20,
    messages: [
      { fromMe: false, text: "AULA" },
      { fromMe: true, text: "Oi, fernanda.alves! Sua vaga na aula gratuita está garantida. Entre por aqui 👇" },
      { fromMe: false, text: "A aula fica gravada?" },
    ],
  },
  {
    username: "gabriel.costa",
    hoursAgo: 28,
    messages: [
      { fromMe: false, text: "CUPOM" },
      { fromMe: true, text: "Oi, gabriel.costa! Seu cupom de 20% é BLACK20. Use aqui 👇" },
      { fromMe: false, text: "Usei, deu certo. Valeu!" },
    ],
  },
  {
    username: "helena.martins.adv",
    hoursAgo: 50,
    messages: [
      { fromMe: false, text: "Boa tarde! Vocês fazem a gestão para escritórios de advocacia?" },
      { fromMe: true, text: "Boa tarde, Helena! Fazemos sim. Posso te mandar um material com exemplos?" },
      { fromMe: false, text: "Pode, por favor" },
      { fromMe: true, text: "Enviado no seu e-mail 📩" },
    ],
  },
  {
    username: "igor.santos",
    hoursAgo: 76,
    messages: [
      { fromMe: false, text: "guia" },
      { fromMe: true, text: "Oi, igor.santos! Aqui está o guia que você pediu 👇" },
    ],
  },
];

export interface SampleConversation {
  id: string;
  contact: { id: string; username: string };
  updatedTime: string;
  lastMessage: { text: string; fromMe: boolean; createdTime: string };
}

export function getSampleConversations(): SampleConversation[] {
  const now = Date.now();
  return THREADS.map((thread, index) => {
    const last = thread.messages[thread.messages.length - 1];
    const updatedTime = new Date(now - thread.hoursAgo * HOUR).toISOString();
    return {
      id: `${SAMPLE_ACCOUNT_PREFIX}thread_${index + 1}`,
      contact: {
        id: `${SAMPLE_ACCOUNT_PREFIX}contact_${index + 1}`,
        username: thread.username,
      },
      updatedTime,
      lastMessage: { text: last.text, fromMe: last.fromMe, createdTime: updatedTime },
    };
  });
}

export interface SampleMessage {
  id: string;
  text: string;
  fromMe: boolean;
  fromUsername: string;
  createdTime: string;
}

/** One conversation's messages, oldest first. Empty for an unknown id. */
export function getSampleMessages(
  conversationId: string,
  accountUsername: string
): SampleMessage[] {
  const index = Number(conversationId.replace(`${SAMPLE_ACCOUNT_PREFIX}thread_`, "")) - 1;
  const thread = THREADS[index];
  if (!thread) return [];

  const end = Date.now() - thread.hoursAgo * HOUR;
  const count = thread.messages.length;
  return thread.messages.map((message, position) => ({
    id: `${conversationId}_${position + 1}`,
    text: message.text,
    fromMe: message.fromMe,
    fromUsername: message.fromMe ? accountUsername : thread.username,
    // A few minutes between messages, ending at the thread's last activity.
    createdTime: new Date(end - (count - 1 - position) * 4 * 60 * 1000).toISOString(),
  }));
}

const SAMPLE_COMMENTS: Array<{ username: string; text: string }> = [
  { username: "ana.souza", text: "Como faço pra receber?" },
  { username: "bruno.lima", text: "Quanto custa o plano mensal?" },
  { username: "carla.mendes", text: "Amei esse conteúdo, muito útil 👏" },
  { username: "diego.rocha_br", text: "Tenho interesse, pode me mandar?" },
  { username: "fernanda.alves", text: "Comentei ontem e até agora não recebi nada no direct" },
  { username: "gabriel.costa", text: "@joao.pedro olha isso aqui" },
  { username: "helena.martins.adv", text: "Funciona para escritório de advocacia?" },
  { username: "igor.santos", text: "🔥🔥🔥" },
  { username: "ganhe.seguidores.ja", text: "Ganhe 10 mil seguidores em 24h, link no meu perfil!!!" },
  { username: "julia.ferreira", text: "Melhor explicação que já vi sobre o assunto" },
  { username: "lucas.oliveira", text: "Vocês atendem em Recife?" },
  { username: "mariana.dias", text: "Manda o link por favor" },
  { username: "nathalia.reis", text: "O link que chegou pra mim está dando erro" },
  { username: "otavio.pires", text: "Tem versão para quem está começando do zero?" },
  { username: "paula.ribeiro", text: "Obrigada por compartilhar 🙏" },
  { username: "renda.extra.oficial", text: "Trabalhe de casa e ganhe R$ 500 por dia, me chama" },
  { username: "rafael.teixeira", text: "Achei o preço alto para o que entrega" },
  { username: "sabrina.lopes", text: "Quero muito!" },
  { username: "thiago.barros", text: "Até quando vai a promoção?" },
  { username: "vanessa.cardoso", text: "Salvei pra ver depois" },
  { username: "wesley.nunes", text: "Dá pra parcelar?" },
  { username: "yasmin.moraes", text: "Top demais, parabéns pelo trabalho" },
  { username: "andre.vieira", text: "Já sou cliente e o suporte demorou 3 dias pra me responder" },
  { username: "bianca.farias", text: "Me manda também 🙋‍♀️" },
];

export interface SampleComment {
  id: string;
  text: string;
  username: string;
  timestamp: string;
}

/** Comments under a sample post, newest first. */
export function getSampleComments(mediaId: string): SampleComment[] {
  const random = generator(mediaId);
  const now = Date.now();
  return SAMPLE_COMMENTS.map((comment, index) => ({
    id: `${mediaId}_comment_${index + 1}`,
    text: comment.text,
    username: comment.username,
    timestamp: new Date(now - (index * 3 + random() * 3) * HOUR).toISOString(),
  }));
}
