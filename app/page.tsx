import type { Metadata } from "next";
import { zernioLink } from "@/lib/zernio-links";
import {
  GITHUB_URL,
  SETUP_DOCS_URL,
  ZERNIO_DOCS_URL,
} from "@/components/site/github";
import {
  ArrowDownIcon,
  ArrowUpRightIcon,
  CheckIcon,
  StarIcon,
} from "@/components/site/icons";
import {
  DmBubbles,
  DmPanel,
  InboxList,
  InstagramDm,
  InstagramPost,
} from "@/components/site/instagram";
import { Carousel } from "@/components/site/carousel";
import { Faq } from "@/components/site/faq";
import { Reveal, TaglineReveal } from "@/components/site/reveal";
import { SiteFooter, SiteHeader, siteClass } from "@/components/site/shell";
import { SponsorCredit } from "@/components/site/sponsor";
import { DemoNotice } from "@/components/demo-notice";
import "./site.css";

export const metadata: Metadata = {
  title: "OpenReply - Automação open source de comentário para DM no Instagram",
  description:
    "Uma alternativa gratuita e auto-hospedada ao ManyChat. Transforme comentários com palavras-chave no Instagram em respostas privadas automáticas. Conecte pelo seu próprio app da Meta ou pela Zernio, um provedor pago opcional.",
};

const faqs: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: "O OpenReply é gratuito?",
    a: "Sim. O OpenReply é um software com licença MIT, sem assinatura e sem limite de usuários. Você paga pela sua própria infraestrutura e pelos serviços opcionais que escolher, incluindo a Zernio.",
  },
  {
    q: "Posso usar a demonstração pública para enviar DMs?",
    a: (
      <>
        Não. Primeiro publique a sua própria instância. A demonstração pública
        mostra a interface; ela não é um serviço de automação hospedado. O{" "}
        <a href={SETUP_DOCS_URL}>guia de instalação</a> explica os dois
        processos, os bancos de dados e a escolha do provedor.
      </>
    ),
  },
  {
    q: "Preciso da Zernio?",
    a: (
      <>
        Não. A Zernio é um provedor de conexão pago e opcional, e também
        patrocinadora. Ela evita que você configure o seu próprio app da Meta,
        enquanto o OpenReply continua rodando na sua infraestrutura. O caminho
        direto pela Meta continua disponível.{" "}
        <a
          href={zernioLink({ placement: "landing-faq" })}
          rel="sponsored noopener noreferrer"
          target="_blank"
        >
          Conheça a Zernio
        </a>
        .
      </>
    ),
  },
  {
    q: "Funciona com TikTok, Facebook ou WhatsApp?",
    a: "Não. O OpenReply é feito só para o Instagram. Ele trata comentários em posts e reels, mensagens diretas e respostas em texto aos Stories.",
  },
  {
    q: "Quais contas do Instagram posso conectar?",
    a: "Contas Business e Creator do Instagram. Contas pessoais não são aceitas. As conexões usam a API oficial, e as políticas da plataforma do Instagram continuam valendo.",
  },
  {
    q: "Há diferenças entre os provedores?",
    a: (
      <>
        Sim. Com a Zernio, o seletor mostra os 25 posts mais recentes. Os
        relatórios precisam do complemento de análise dela e de dados
        sincronizados, e o número de seguidores pode ter até 24 horas de atraso.
        As prévias da caixa de entrada são omitidas quando a direção da mensagem
        não está disponível; abrir conversas e responder funciona. Leia o{" "}
        <a href={ZERNIO_DOCS_URL}>guia do provedor</a> antes de escolher.
      </>
    ),
  },
];

export default function Home() {
  return (
    <div id="top" className={siteClass}>
      <a className="skip button-sm" href="#main">
        Pular para o conteúdo
      </a>
      <DemoNotice variant="banner" />
      <SiteHeader />
      <main id="main">
        {/* Hero */}
        <section className="wrap hero">
          <h1 className="heading-1">
            Transforme comentários do Instagram
            <br className="desktop-break" /> em respostas privadas.
          </h1>
          <p className="hero-sub body-3">
            Quando alguém comenta uma palavra-chave no seu post ou reel, o
            OpenReply envia uma DM automaticamente. Gratuito, open source e
            auto-hospedado.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-lg button-md" href={SETUP_DOCS_URL}>
              Configurar o OpenReply <ArrowUpRightIcon />
            </a>
            <a className="link button-sm" href="#how">
              Veja como funciona <ArrowDownIcon />
            </a>
          </div>
          <a className="hero-stars body-5" href={GITHUB_URL}>
            <StarIcon />
            A alternativa open source ao ManyChat com mais estrelas no GitHub
          </a>
          <div className="hero-sponsor">
            <SponsorCredit placement="landing-hero" />
          </div>

          <div
            className="stage"
            role="group"
            aria-label="Um comentário em um post do Instagram vira uma DM privada"
          >
            <Carousel className="stage-track" label="Comentário e resposta">
              <div className="stage-col stage-col-left">
                <div className="stage-wrap">
                  <InstagramPost />
                </div>
                <div className="stage-cap">
                  <span className="stage-chip caption-4">
                    Palavra-chave <code>GUIA</code> encontrada
                  </span>
                </div>
              </div>
              <div className="stage-mid">
                <span className="stage-chip caption-4">
                  Palavra-chave <code>GUIA</code> encontrada
                </span>
                <span className="stage-line" aria-hidden="true" />
                <span className="stage-chip caption-4">Resposta privada</span>
                <span className="stage-note caption-5">
                  Enviada pela API oficial do Instagram
                </span>
              </div>
              <div className="stage-col stage-col-right">
                <div className="stage-wrap">
                  <InstagramDm />
                </div>
                <div className="stage-cap">
                  <span className="stage-chip caption-4">Resposta privada</span>
                  <span className="stage-note caption-5">
                    Enviada pela API oficial do Instagram
                  </span>
                </div>
              </div>
            </Carousel>
          </div>

          <p className="hero-support caption-4">
            Só Instagram. Funciona com contas Business e Creator, em comentários
            de posts e reels, DMs e respostas aos Stories.
          </p>
          <ul className="hero-proof">
            <li>Licença MIT</li>
            <li>API oficial do Instagram</li>
            <li>Sem compartilhar senha</li>
            <li>Suas campanhas, no seu banco de dados</li>
          </ul>
        </section>

        {/* Tagline reveal */}
        <section className="tagline wrap" aria-label="O que o OpenReply faz">
          <TaglineReveal
            lines={[
              "Alguém comenta GUIA.",
              "O link chega na caixa de entrada",
              "antes de a pessoa rolar para o próximo post.",
            ]}
          />
        </section>

        {/* How it works */}
        <section id="how" className="section wrap" style={{ scrollMarginTop: 96 }}>
          <Reveal className="section-head">
            <h2 className="heading-4">Como funciona</h2>
            <p className="body-3">
              Envie o link de um produto ou o seu guia mais recente quando
              alguém comentar. Você decide o que inicia a conversa e o que
              acontece depois.
            </p>
          </Reveal>
          <div className="steps">
            <Reveal className="step">
              <div className="step-visual">
                <div className="app-provider">
                  <div className="on">
                    <p className="title-5">Zernio</p>
                    <p className="caption-5 muted">Conexão gerenciada</p>
                  </div>
                  <div>
                    <p className="title-5">Seu app da Meta</p>
                    <p className="caption-5 muted">Conexão direta</p>
                  </div>
                </div>
                <div className="app-card">
                  <div className="app-row">
                    <span className="app-avatar caption-3">S</span>
                    <div>
                      <span className="title-4">@sunday.studio</span>
                      <span className="caption-5 sub">Instagram Business</span>
                    </div>
                    <span className="app-pill app-pill-ok caption-4">
                      <CheckIcon /> Conectado
                    </span>
                  </div>
                </div>
              </div>
              <div className="step-text">
                <h3 className="heading-6">1. Conecte sua conta</h3>
                <p className="body-6">
                  Escolha a Zernio ou o seu próprio app da Meta e conecte uma
                  conta Business ou Creator do Instagram.
                </p>
              </div>
            </Reveal>
            <Reveal className="step" delay={80}>
              <div className="step-visual">
                <div className="app-card">
                  <div className="app-row">
                    <span className="app-thumb" aria-hidden="true">
                      <i />
                    </span>
                    <div>
                      <span className="title-4">Campanha: Novo lançamento</span>
                      <span className="caption-5 sub">@sunday.studio</span>
                    </div>
                  </div>
                  <div>
                    <p className="app-label">Palavras-chave</p>
                    <div className="app-chips">
                      <span className="app-chip">GUIA</span>
                      <span className="app-chip">LINK</span>
                    </div>
                  </div>
                  <div>
                    <p className="app-label">Resposta privada</p>
                    <div className="app-field caption-2">
                      Oi, {"{username}"}! Aqui está o link 👇
                    </div>
                  </div>
                </div>
              </div>
              <div className="step-text">
                <h3 className="heading-6">2. Configure uma campanha</h3>
                <p className="body-6">
                  Escolha um post ou reel, adicione palavras-chave e escreva a
                  resposta privada. Adicione uma resposta pública ou botões de
                  link rastreado, se precisar.
                </p>
              </div>
            </Reveal>
            <Reveal className="step" delay={160}>
              <div className="step-visual">
                <div className="app-card log-table">
                  {[
                    ["maya.creates", "GUIA! preciso disso", "Enviada", "ok"],
                    ["jordan.wells", "GUIA por favor", "Enviada", "ok"],
                    ["tessa.lin", "Amei isso", "Ignorada", "warn"],
                    ["rafael.n", "GUIA", "Tentando de novo", "warn"],
                  ].map(([name, text, status, tone]) => (
                    <div key={name} className="log-row">
                      <div>
                        <strong className="title-4">{name}</strong>
                        <span className="caption-5 sub">{text}</span>
                      </div>
                      <span
                        className={`app-pill caption-4 ${
                          tone === "ok" ? "app-pill-ok" : "app-pill-warn"
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="step-text">
                <h3 className="heading-6">3. O OpenReply cuida do resto</h3>
                <p className="body-6">
                  Os eventos recebidos disparam as suas campanhas. Um worker em
                  segundo plano enfileira, limita o ritmo e registra cada envio,
                  com novas tentativas e conferência de comentários.
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className="section wrap"
          style={{ scrollMarginTop: 96, paddingTop: 16 }}
        >
          <Reveal className="section-head">
            <h2 className="heading-4">Recursos</h2>
          </Reveal>
          <Carousel className="bento" label="Recursos">
            <Reveal className="cell cell-a">
              <div className="cell-visual cell-visual-split">
                <DmPanel>
                  <DmBubbles variant="buttons" />
                </DmPanel>
                <DmPanel>
                  <DmBubbles variant="follow" />
                </DmPanel>
              </div>
              <div className="cell-text">
                <h3 className="heading-6">Mensagens de resposta personalizadas</h3>
                <p className="body-6">
                  Escreva as suas próprias mensagens, personalize com o nome de
                  usuário e use até dois botões de link rastreado.
                </p>
              </div>
            </Reveal>
            <Reveal className="cell cell-b" delay={80}>
              <div className="cell-visual">
                <DmPanel>
                  <DmBubbles variant="story" />
                </DmPanel>
              </div>
              <div className="cell-text">
                <h3 className="heading-6">Vários gatilhos</h3>
                <p className="body-6">
                  Dispare campanhas a partir de comentários em posts, DMs
                  recebidas e respostas em texto aos Stories.
                </p>
              </div>
            </Reveal>
            <Reveal className="cell cell-c">
              <div className="cell-visual">
                <InboxList />
              </div>
              <div className="cell-text">
                <h3 className="heading-6">Caixa de entrada</h3>
                <p className="body-6">
                  Leia as conversas e responda pelo OpenReply, dentro da janela
                  de mensagens do Instagram.
                </p>
              </div>
            </Reveal>
            <Reveal className="cell cell-d" delay={80}>
              <div className="cell-visual cell-visual-split">
                <div className="app-card log-table" style={{ width: "100%" }}>
                  {[
                    ["Enviada", "maya.creates", "9:41", "ok"],
                    ["Ignorada", "Não bateu com a palavra-chave", "9:38", "warn"],
                    ["Falhou", "Fora da janela de 24 horas", "9:12", "bad"],
                    ["Enviada", "jordan.wells", "9:09", "ok"],
                  ].map(([status, detail, time, tone], i) => (
                    <div key={i} className="log-row">
                      <div>
                        <strong className="title-4">{detail}</strong>
                        <span className="caption-5 sub">{time}</span>
                      </div>
                      <span
                        className={`app-pill caption-4 ${
                          tone === "ok"
                            ? "app-pill-ok"
                            : tone === "warn"
                              ? "app-pill-warn"
                              : "app-pill-bad"
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="app-card" style={{ width: "100%" }}>
                  <div className="app-row">
                    <p className="app-label" style={{ margin: 0, flex: 1 }}>
                      Links rastreados
                    </p>
                    <span className="caption-5 muted">Campanha: Novo lançamento</span>
                  </div>
                  {[
                    ["Comprar o lançamento", "Botão 1", "128", "9,4%"],
                    ["Ler o guia", "Botão 2", "47", "3,5%"],
                  ].map(([label, button, clicks, ctr]) => (
                    <div key={label} className="log-row">
                      <div>
                        <strong className="title-4">{label}</strong>
                        <span className="caption-5 sub">{button}</span>
                      </div>
                      <div className="stat">
                        <strong className="title-4">{clicks} cliques</strong>
                        <span className="caption-5 sub">{ctr} CTR</span>
                      </div>
                    </div>
                  ))}
                  <p className="caption-5 muted">1.362 respostas privadas enviadas</p>
                </div>
              </div>
              <div className="cell-text">
                <h3 className="heading-6">Registros de entrega</h3>
                <p className="body-6">
                  Veja as mensagens enviadas, ignoradas e com falha, com o
                  motivo. Acompanhe os cliques dos links rastreados até a
                  campanha.
                </p>
              </div>
            </Reveal>
          </Carousel>
        </section>

        {/* Open source */}
        <section className="section wrap" style={{ paddingTop: 16 }}>
          <Reveal className="band">
            <div>
              <h2 className="heading-4">Código aberto que você pode inspecionar.</h2>
              <p className="body-6">
                O OpenReply cuida das campanhas, da busca por palavras-chave, das
                filas, das novas tentativas, dos registros e da caixa de entrada.
                O seu provedor de conexão cuida da API do Instagram.
              </p>
              <a href={GITHUB_URL} className="link button-sm">
                Explore o código <ArrowUpRightIcon />
              </a>
            </div>
            <div className="runtime">
              <div>
                <span className="mono">Aplicação web</span>
                <strong className="body-2">Next.js + React</strong>
                <span>Painel e eventos recebidos</span>
              </div>
              <div>
                <span className="mono">Worker em segundo plano</span>
                <strong className="body-2">Node.js + BullMQ</strong>
                <span>Entrega em fila e conferência</span>
              </div>
              <div>
                <span className="mono">Seus dados</span>
                <strong className="body-2">PostgreSQL + Redis</strong>
                <span>Campanhas, contas, registros e fila</span>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Setup */}
        <section id="setup" className="section wrap" style={{ scrollMarginTop: 96, paddingTop: 16 }}>
          <Reveal className="section-head">
            <h2 className="heading-4">Hospede o seu OpenReply. Escolha a sua conexão.</h2>
            <p className="body-3">
              As duas opções precisam da sua própria aplicação web, de um worker
              em segundo plano, de PostgreSQL e de Redis. O OpenReply é software
              gratuito; os custos de hospedagem e de provedor são à parte.
            </p>
          </Reveal>
          <div className="providers">
            <Reveal className="provider provider-rec">
              <h3 className="heading-6">Conecte com a Zernio</h3>
              <span className="provider-tag caption-5">
                Recomendada para uma instalação mais simples
              </span>
              <p className="body-6">
                Use a conexão gerenciada da Zernio com o Instagram em vez de
                criar e aprovar o seu próprio app da Meta. Salve uma chave de API
                em Configurações, escolha um perfil e conecte a sua conta.
              </p>
              <ul className="body-6">
                <li>Nenhum segredo de app da Meta para configurar no OpenReply</li>
                <li>O OpenReply registra o webhook para você</li>
                <li>Serviço pago opcional e patrocinador do projeto</li>
              </ul>
              <div className="provider-links">
                <a
                  className="link button-sm"
                  href={zernioLink({ placement: "landing-setup" })}
                  rel="sponsored noopener noreferrer"
                  target="_blank"
                >
                  Conheça a Zernio <ArrowUpRightIcon />
                </a>
                <a className="link-strong caption-5" href={ZERNIO_DOCS_URL}>
                  Leia sobre a instalação e os limites
                </a>
              </div>
            </Reveal>
            <Reveal className="provider" delay={80}>
              <h3 className="heading-6">Use o seu próprio app da Meta</h3>
              <span className="provider-tag caption-5">Conexão direta</span>
              <p className="body-6">
                Conecte direto pela Meta. Crie o seu app, configure o Instagram
                Login e os webhooks e gerencie você mesmo as credenciais da
                plataforma.
              </p>
              <ul className="body-6">
                <li>Use o seu próprio app da Meta e os seus segredos</li>
                <li>Passe pelo App Review quando for exigido</li>
                <li>Sem conta nem assinatura da Zernio</li>
              </ul>
              <div className="provider-links">
                <a className="link button-sm" href={`${SETUP_DOCS_URL}#the-meta-app`}>
                  Siga o guia da conexão direta <ArrowUpRightIcon />
                </a>
              </div>
            </Reveal>
          </div>
          <p className="setup-note caption-5">
            Os requisitos de conta, as permissões, as janelas de mensagem e os
            limites de envio do Instagram valem para os dois provedores. Contas
            existentes nunca são migradas automaticamente.
          </p>
        </section>

        {/* FAQ */}
        <section className="section wrap" style={{ paddingTop: 16 }}>
          <div className="faq">
            <Reveal>
              <h2 className="heading-4">Perguntas frequentes</h2>
            </Reveal>
            <Reveal delay={80}>
              <Faq items={faqs} />
            </Reveal>
          </div>
        </section>

        {/* Closing */}
        <section className="closing wrap">
          <Reveal>
            <h2 className="heading-3">Configure a sua primeira campanha</h2>
            <p className="body-3">
              Clone o projeto, conecte o Instagram e escreva a sua primeira
              resposta.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary btn-lg button-md" href={SETUP_DOCS_URL}>
                Configurar o OpenReply <ArrowUpRightIcon />
              </a>
              <a className="link button-sm" href={GITHUB_URL}>
                Dar estrela no GitHub <ArrowUpRightIcon />
              </a>
            </div>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
