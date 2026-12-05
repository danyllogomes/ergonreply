"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The second half of the product, next to the live campaigns panel: someone
 * writes in the DM, the SDR asks what a seller would ask, the lead warms up,
 * and the conversation is handed to a person to close. Runs only while on
 * screen, and shows the finished conversation to people who asked for less
 * motion.
 */

const TALK = [
  { from: "lead", text: "Oi! Vi o reel da consultoria. Como funciona?" },
  { from: "sdr", text: "Oi, Paula! É para a sua empresa? Quantas pessoas no time?" },
  { from: "lead", text: "Sim, somos 12. Quero começar ainda este mês." },
  { from: "sdr", text: "Perfeito. Vou te passar para a Marina, que fecha a proposta com você." },
] as const;

const HEAT = [
  { label: "Frio", level: 1 },
  { label: "Morno", level: 2 },
  { label: "Morno", level: 2 },
  { label: "Quente", level: 3 },
  { label: "Quente", level: 3 },
] as const;

const STEPS = TALK.length + 3; // four messages, the handoff, two beats of rest
const STEP_MS = 1500;

export function SdrPanel() {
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
      // It starts shifted down by its entrance, so any overlap counts.
      { threshold: 0, rootMargin: "0px 0px 240px 0px" },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (timer) clearInterval(timer);
    };
  }, []);

  const step = tick % STEPS;
  const shown = Math.min(step + 1, TALK.length);
  const handed = step >= TALK.length;
  const heat = HEAT[Math.min(step, HEAT.length - 1)];

  return (
    <div ref={ref} className={`lp lp-compact sp ${risen ? "lp-risen" : ""}`} aria-hidden="true">
      <div className="lp-main">
        <div className="lp-head">
          <div>
            <p className="lp-title">SDR na conversa</p>
            <p className="lp-sub">@paula.ribeiro · chamou no direct</p>
          </div>
          <div className="sp-heat" data-level={heat.level}>
            <span className="sp-heat-bars">
              <i />
              <i />
              <i />
            </span>
            <b>{heat.label}</b>
          </div>
        </div>

        <div className="sp-talk">
          {TALK.map((message, index) => (
            <p
              key={index}
              className={`sp-bubble sp-${message.from} ${index < shown ? "sp-on" : ""}`}
            >
              {message.from === "sdr" && <span className="sp-tag">SDR</span>}
              {message.text}
            </p>
          ))}
        </div>

        <div className={`sp-handoff ${handed ? "sp-on" : ""}`}>
          <span className="lp-avatar sp-seller">M</span>
          <div className="lp-row-text">
            <p>
              <b>Marina</b> <span>· vendedora</span>
            </p>
            <p className="lp-comment">Empresa de 12 pessoas, quer começar este mês.</p>
          </div>
          <span className="lp-chip lp-chip-on">Lead pronto</span>
        </div>
      </div>
    </div>
  );
}
