"use client";

import { useEffect, useRef, useState } from "react";

/**
 * SDR Reply, shown at work: a conversation with someone who saw a car reel.
 * The agent asks one thing at a time and the lead's card fills in beside the
 * chat until it is ready for a seller. Plays while on screen and starts over;
 * with reduced motion it shows the finished conversation.
 */

type Line = { from: "lead" | "sdr"; text: string; fills?: number };

const LINES: Line[] = [
  { from: "lead", text: "Oi! Vi o reel do SUV 😍" },
  { from: "sdr", text: "Oi, Marina! Que bom te ver por aqui 😊 Você está pensando em trocar de carro?" },
  { from: "lead", text: "Tô sim, o meu já está pedindo aposentadoria", fills: 1 },
  { from: "sdr", text: "Entendi! É para agora ou você ainda está pesquisando?" },
  { from: "lead", text: "Quero resolver até o mês que vem", fills: 2 },
  { from: "sdr", text: "Perfeito. E o que você procura: SUV, sedã, automático?" },
  { from: "lead", text: "SUV automático, de preferência seminovo", fills: 3 },
  { from: "sdr", text: "Ótimo, Marina! Vou te passar para o Rafael, nosso vendedor. Ele te chama aqui em instantes 🚗", fills: 4 },
];

const CARD = [
  { question: "Tem interesse?", answer: "Quer trocar de carro" },
  { question: "Está no momento?", answer: "Até o mês que vem" },
  { question: "O que procura?", answer: "SUV automático, seminovo" },
];

const STAGES = ["Novo", "Interessado", "Pronto para o vendedor"];

export function SdrStory() {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(LINES.length);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;

    const play = (index: number) => {
      if (!running) return;
      if (index >= LINES.length) {
        timer = setTimeout(() => {
          setShown(0);
          play(0);
        }, 4200);
        return;
      }
      const line = LINES[index];
      const reveal = () => {
        setTyping(false);
        setShown(index + 1);
        timer = setTimeout(() => play(index + 1), 1150);
      };
      if (line.from === "sdr") {
        setTyping(true);
        timer = setTimeout(reveal, 1250);
      } else {
        timer = setTimeout(reveal, 650);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !running) {
          running = true;
          setShown(0);
          play(0);
        } else if (!entry.isIntersecting && running) {
          running = false;
          clearTimeout(timer);
          setTyping(false);
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => {
      running = false;
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const filled = LINES.slice(0, shown).reduce((max, line) => Math.max(max, line.fills ?? 0), 0);
  const stage = filled >= 4 ? 2 : filled >= 1 ? 1 : 0;

  return (
    <section id="sdr" className="wrap sdr" style={{ scrollMarginTop: 96 }}>
      <div className="sdr-copy">
        <span className="sdr-tag">SDR Reply</span>
        <h2 className="heading-3">
          Um SDR que conversa até o lead estar <span className="pill-word">pronto para comprar</span>
        </h2>
        <p className="sdr-lede">
          Ele responde as DMs seguindo as suas diretrizes, faz uma pergunta por vez e avisa o
          vendedor na hora certa.
        </p>
        <ul className="sdr-points">
          <li>
            <b>Você escreve as diretrizes.</b> O que vende, o tom, o que nunca dizer e as perguntas
            que qualificam.
          </li>
          <li>
            <b>Ele nunca inventa.</b> Preço, prazo e desconto só saem se estiverem nas suas
            diretrizes.
          </li>
          <li>
            <b>Você decide o quanto ele age.</b> Rascunho para aprovar ou resposta automática, e
            uma pessoa pode assumir a conversa quando quiser.
          </li>
        </ul>
      </div>

      <div ref={ref} className="sdr-stage" aria-hidden="true">
        <div className="sdr-chat">
          <div className="sdr-chat-top">
            <span className="story-avatar story-avatar-ring">A</span>
            <div>
              <b>auto.exemplo</b>
              <span>Mensagem direta · SDR Reply ativo</span>
            </div>
          </div>
          <div className="sdr-chat-body">
            {LINES.slice(0, shown).map((line, index) => (
              <p key={index} className={`sdr-bubble sdr-bubble-${line.from}`}>
                {line.text}
              </p>
            ))}
            {typing && (
              <p className="sdr-bubble sdr-bubble-sdr sdr-typing">
                <i />
                <i />
                <i />
              </p>
            )}
          </div>
        </div>

        <div className="sdr-card">
          <div className="sdr-card-top">
            <span className="story-avatar story-avatar-sky">M</span>
            <div>
              <b>@marina.alves</b>
              <span>Ficha do lead</span>
            </div>
          </div>
          <ul className="sdr-answers">
            {CARD.map((item, index) => (
              <li key={item.question} data-on={filled > index}>
                <i>✓</i>
                <div>
                  <span>{item.question}</span>
                  <b>{item.answer}</b>
                </div>
              </li>
            ))}
          </ul>
          <div className="sdr-meter">
            {STAGES.map((label, index) => (
              <span key={label} data-on={stage >= index} data-now={stage === index}>
                {label}
              </span>
            ))}
          </div>
          <p className="sdr-handoff" data-on={filled >= 4}>
            Rafael, vendedor, foi avisado
          </p>
        </div>
      </div>
    </section>
  );
}
