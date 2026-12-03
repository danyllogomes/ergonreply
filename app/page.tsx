import { LivePanel } from "@/components/site/live-panel";
import type { Metadata } from "next";
import {
  ArrowDownIcon,
  ArrowUpRightIcon,
  CheckIcon,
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
import "./site.css";

export const metadata: Metadata = {
  title: "ErgonReply - Automação de comentário para DM no Instagram",
  description:
    "Transforme comentários com palavras-chave no Instagram em respostas privadas automáticas, pela API oficial da Meta.",
};

const faqs: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: "Funciona com TikTok, Facebook ou WhatsApp?",
    a: "Não. O ErgonReply é feito só para o Instagram. Ele trata comentários em posts e reels, mensagens diretas e respostas em texto aos Stories.",
  },
  {
    q: "Quais contas do Instagram posso conectar?",
    a: "Contas Business e Creator do Instagram. Contas pessoais não são aceitas. As conexões usam a API oficial, e as políticas da plataforma do Instagram continuam valendo.",
  },
  {
    q: "Preciso informar a senha do meu Instagram?",
    a: "Não. A conexão é feita pelo login oficial da Meta, e o ErgonReply nunca pede nem guarda a senha da sua conta.",
  },
  {
    q: "Posso gerenciar mais de uma conta?",
    a: "Sim. Você pode conectar várias contas profissionais do Instagram no mesmo espaço de trabalho e convidar outras pessoas da equipe.",
  },
];

export default function Home() {
  return (
    <div id="top" className={siteClass}>
      <a className="skip button-sm" href="#main">
        Pular para o conteúdo
      </a>
      <SiteHeader />
      <main id="main">
        {/* Hero */}
        <section className="wrap hero">
          <a className="hero-chip" href="#painel">
            <i /> Feito para agências de marketing e vendas
          </a>
          <h1 className="heading-1">
            Transforme comentários do Instagram
            <br className="desktop-break" /> em{" "}
            <span className="pill-word">respostas privadas</span>.
          </h1>
          <p className="hero-sub body-3">
            Quando alguém comenta uma palavra-chave no seu post ou reel, o
            ErgonReply envia uma DM automaticamente.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-lg button-md" href="/login">
              Começar <ArrowUpRightIcon />
            </a>
            <a className="link button-sm" href="#how">
              Veja como funciona <ArrowDownIcon />
            </a>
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
            <li>API oficial do Instagram</li>
            <li>Sem compartilhar senha</li>
            <li>Suas campanhas, no seu banco de dados</li>
          </ul>
        </section>

        {/* Tagline reveal */}
        <section className="tagline wrap" aria-label="O que o ErgonReply faz">
          <TaglineReveal
            lines={[
              "Alguém comenta GUIA.",
              "O link chega na caixa de entrada",
              "antes de a pessoa rolar para o próximo post.",
            ]}
          />
        </section>

        {/* The product, alive */}
        <section id="painel" className="wrap" style={{ scrollMarginTop: 96 }}>
          <div className="panel-block">
            <h2 className="heading-3">Todas as contas dos seus clientes em um painel só</h2>
            <p className="body-3">
              Acompanhe cada comentário virar conversa, com os números de cada
              campanha prontos para o relatório do cliente.
            </p>
            <div className="panel-stage">
              <LivePanel />
            </div>
          </div>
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
                  Conecte uma conta Business ou Creator do Instagram pelo login
                  oficial da Meta.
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
                <h3 className="heading-6">3. O ErgonReply cuida do resto</h3>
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
                  Leia as conversas e responda pelo ErgonReply, dentro da janela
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
              Conecte o Instagram e escreva a sua primeira resposta.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary btn-lg button-md" href="/login">
                Começar <ArrowUpRightIcon />
              </a>
            </div>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
