"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A small, living copy of the product: a comment arrives, the keyword is
 * found, the DM goes out, the link is clicked, and the numbers move. It runs
 * only while on screen, and stands still for people who asked for less motion.
 */

const PEOPLE = [
  { name: "ana.souza", text: "GUIA", word: "GUIA", campaign: "Guia de automação", account: "@studio.aurora" },
  { name: "bruno.lima", text: "quero o link!", word: "QUERO", campaign: "Lançamento de dezembro", account: "@casa.verde" },
  { name: "carla.mendes", text: "como faço pra receber?", word: "IA", campaign: "Aula gratuita", account: "@studio.aurora" },
  { name: "diego.rocha", text: "PLANILHA 🙏", word: "PLANILHA", campaign: "Planilha financeira", account: "@norte.contabil" },
];

const STEPS = 5; // comment, keyword, DM, click, rest
const STEP_MS = 1100;

export function LivePanel({ compact = false }: { compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tick, setTick] = useState(STEPS - 1);
  const [risen, setRisen] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRisen(true);
          if (!still && !timer) timer = setInterval(() => setTick((t) => t + 1), STEP_MS);
        } else if (timer) {
          clearInterval(timer);
          timer = undefined;
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (timer) clearInterval(timer);
    };
  }, []);

  const round = Math.floor(tick / STEPS);
  const step = tick % STEPS;
  const person = PEOPLE[round % PEOPLE.length];
  const history = [1, 2, 3].map((back) => PEOPLE[(round - back + PEOPLE.length * 8) % PEOPLE.length]);

  const comments = 1284 + round + (step >= 0 ? 1 : 0);
  const sent = 1197 + round + (step >= 2 ? 1 : 0);
  const clicks = 534 + round + (step >= 3 ? 1 : 0);

  return (
    <div
      ref={ref}
      className={`lp ${compact ? "lp-compact" : ""} ${risen ? "lp-risen" : ""}`}
      aria-hidden="true"
    >
      <div className="lp-bar">
        <span className="lp-dot" />
        <span className="lp-dot" />
        <span className="lp-dot" />
        <span className="lp-url">tessera.ergon.business</span>
      </div>
      <div className="lp-body">
        {!compact && (
          <div className="lp-side">
            <span className="lp-logo">E</span>
            <span className="lp-nav lp-nav-on" />
            <span className="lp-nav" />
            <span className="lp-nav" />
            <span className="lp-nav" />
          </div>
        )}
        <div className="lp-main">
          <div className="lp-head">
            <div>
              <p className="lp-title">Campanhas ao vivo</p>
              <p className="lp-sub">3 contas de clientes · hoje</p>
            </div>
            <span className="lp-live">
              <i /> No ar
            </span>
          </div>

          <div className="lp-stats">
            <div className="lp-stat">
              <span>Comentários</span>
              <b key={comments}>{comments.toLocaleString("pt-BR")}</b>
            </div>
            <div className="lp-stat">
              <span>DMs enviadas</span>
              <b key={sent}>{sent.toLocaleString("pt-BR")}</b>
            </div>
            <div className="lp-stat">
              <span>Cliques no link</span>
              <b key={clicks}>{clicks.toLocaleString("pt-BR")}</b>
            </div>
          </div>

          <div className="lp-feed">
            <div key={round} className="lp-row lp-row-new">
              <span className="lp-avatar">{person.name.charAt(0)}</span>
              <div className="lp-row-text">
                <p>
                  <b>@{person.name}</b> <span>em {person.account}</span>
                </p>
                <p className="lp-comment">“{person.text}”</p>
              </div>
              <div className="lp-flow">
                <span className={`lp-chip ${step >= 1 ? "lp-chip-on" : ""}`}>
                  {person.word === "IA" ? "✦ IA entendeu" : person.word}
                </span>
                <span className={`lp-wire ${step >= 2 ? "lp-wire-on" : ""}`} />
                <span className={`lp-chip ${step >= 2 ? "lp-chip-sent" : ""}`}>
                  {step >= 2 ? "DM enviada ✓" : "DM"}
                </span>
                <span className={`lp-wire ${step >= 3 ? "lp-wire-on" : ""}`} />
                <span className={`lp-chip ${step >= 3 ? "lp-chip-click" : ""}`}>
                  {step >= 3 ? "Clicou" : "Link"}
                </span>
              </div>
            </div>
            {history.map((past, index) => (
              <div key={`${round}-${index}`} className="lp-row lp-row-past">
                <span className="lp-avatar">{past.name.charAt(0)}</span>
                <div className="lp-row-text">
                  <p>
                    <b>@{past.name}</b> <span>· {past.campaign}</span>
                  </p>
                </div>
                <span className="lp-chip lp-chip-sent">DM enviada ✓</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
