"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The whole product told by the scroll bar: a comment lands on a post, a paper
 * plane carries it to the panel, the panel finds the keyword, the reply flies
 * back as a DM, and the person taps the link. The section is tall and its
 * stage is pinned; how far the page has scrolled through it picks the step.
 * With reduced motion it is not pinned and shows the finished state.
 */

const STEPS = [
  { at: 0, title: "Você publica o post", text: "E avisa na legenda qual palavra a pessoa deve comentar." },
  { at: 0.1, title: "Alguém comenta a palavra", text: "A Ana comentou GUIA no post do seu cliente." },
  { at: 0.24, title: "O comentário chega ao ErgonReply", text: "Em segundos, pela API oficial do Instagram." },
  { at: 0.46, title: "A campanha certa é encontrada", text: "A palavra-chave bate com a campanha e a resposta já está escrita." },
  { at: 0.6, title: "A resposta sai por DM", text: "Uma mensagem privada, com o link, direto para quem comentou." },
  { at: 0.8, title: "A mensagem chega", text: "Enquanto a pessoa ainda está olhando o post." },
  { at: 0.92, title: "A pessoa clica", text: "E o clique entra no relatório do seu cliente." },
] as const;

const FLIGHT_OUT = [0.24, 0.46] as const;
const FLIGHT_BACK = [0.6, 0.8] as const;
const LAST = STEPS.length - 1;

function stepFor(progress: number) {
  let step = 0;
  for (let index = 0; index < STEPS.length; index += 1) {
    if (progress >= STEPS[index].at) step = index;
  }
  return step;
}

export function ScrollStory() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const postRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const outRef = useRef<SVGPathElement>(null);
  const backRef = useRef<SVGPathElement>(null);
  const planeRef = useRef<SVGGElement>(null);
  const [step, setStep] = useState(LAST);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const post = postRef.current;
    const panel = panelRef.current;
    const out = outRef.current;
    const back = backRef.current;
    const plane = planeRef.current;
    if (!section || !stage || !post || !panel || !out || !back || !plane) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;

    // The two flight paths run between the facing edges of the post and the
    // panel, wherever the layout has put them (side by side, or stacked).
    const layout = () => {
      const s = stage.getBoundingClientRect();
      const a = post.getBoundingClientRect();
      const b = panel.getBoundingClientRect();
      const stacked = b.top >= a.bottom - 8;
      const from = stacked
        ? { x: a.left + a.width * 0.7 - s.left, y: a.bottom - s.top }
        : { x: a.right - s.left, y: a.top + a.height * 0.62 - s.top };
      const to = stacked
        ? { x: b.left + b.width * 0.7 - s.left, y: b.top - s.top }
        : { x: b.left - s.left, y: b.top + b.height * 0.62 - s.top };
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      const bend = stacked ? { x: 46, y: 0 } : { x: 0, y: -90 };
      out.setAttribute("d", `M${from.x} ${from.y}Q${mid.x + bend.x} ${mid.y + bend.y} ${to.x} ${to.y}`);
      const from2 = stacked ? { x: from.x - a.width * 0.4, y: from.y } : { x: from.x, y: from.y + 46 };
      const to2 = stacked ? { x: to.x - b.width * 0.4, y: to.y } : { x: to.x, y: to.y + 46 };
      const mid2 = { x: (from2.x + to2.x) / 2, y: (from2.y + to2.y) / 2 };
      back.setAttribute("d", `M${to2.x} ${to2.y}Q${mid2.x - bend.x} ${mid2.y - bend.y} ${from2.x} ${from2.y}`);
    };

    const fly = (path: SVGPathElement, t: number) => {
      const length = path.getTotalLength();
      const point = path.getPointAtLength(length * t);
      const ahead = path.getPointAtLength(Math.min(length, length * t + 1));
      const angle = (Math.atan2(ahead.y - point.y, ahead.x - point.x) * 180) / Math.PI;
      plane.setAttribute("transform", `translate(${point.x} ${point.y}) rotate(${angle})`);
      path.style.strokeDasharray = `${length}`;
      path.style.strokeDashoffset = `${length * (1 - t)}`;
    };

    const update = () => {
      frame = 0;
      const rect = section.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      const progress = travel > 0 ? Math.min(1, Math.max(0, -rect.top / travel)) : 1;
      setStep(stepFor(progress));

      const ease = (t: number) => t * t * (3 - 2 * t);
      const span = (range: readonly [number, number]) =>
        Math.min(1, Math.max(0, (progress - range[0]) / (range[1] - range[0])));
      const outT = span(FLIGHT_OUT);
      const backT = span(FLIGHT_BACK);
      fly(out, ease(outT));
      if (backT > 0) fly(back, ease(backT));
      else {
        back.style.strokeDasharray = `${back.getTotalLength()}`;
        back.style.strokeDashoffset = `${back.getTotalLength()}`;
      }
      const flying = (outT > 0 && outT < 1) || (backT > 0 && backT < 1);
      plane.style.opacity = flying ? "1" : "0";
    };

    const request = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const relayout = () => {
      layout();
      request();
    };

    // Pinning is switched on from here so that without JavaScript the section
    // is an ordinary block showing the finished state.
    frame = requestAnimationFrame(() => {
      setPinned(true);
      requestAnimationFrame(relayout);
    });
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", relayout);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", relayout);
    };
  }, []);

  const on = (index: number) => step >= index;

  return (
    <section
      ref={sectionRef}
      id="fluxo"
      className={`story ${pinned ? "story-pinned" : ""}`}
      aria-label="Como um comentário vira uma conversa"
    >
      <div ref={stageRef} className="story-stage">
        <div className="story-head">
          <p className="story-count">
            {String(step + 1).padStart(2, "0")} <span>/ {String(STEPS.length).padStart(2, "0")}</span>
          </p>
          <div className="story-captions" aria-live="polite">
            {STEPS.map((item, index) => (
              <div key={item.title} className="story-caption" data-on={index === step}>
                <h2>{item.title}</h2>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
          <div className="story-bar" aria-hidden="true">
            {STEPS.map((item, index) => (
              <i key={item.title} data-on={index <= step} />
            ))}
          </div>
        </div>

        <div className="story-scene" aria-hidden="true">
          {/* The post, and later the DM on top of it */}
          <div ref={postRef} className="story-post">
            <div className="story-post-top">
              <span className="story-avatar story-avatar-ring">S</span>
              <div>
                <b>studio.aurora</b>
                <span>Instagram</span>
              </div>
            </div>
            <div className="story-post-art">
              <small>NOVO GUIA</small>
              <strong>
                Comente <em>GUIA</em> e eu te envio o link.
              </strong>
            </div>
            <div className="story-comments">
              <div className="story-comment story-comment-old">
                <span className="story-avatar">L</span>
                <p>
                  <b>lia.prado</b> que conteúdo bom 👏
                </p>
              </div>
              <div className="story-comment story-comment-new" data-on={on(1)}>
                <span className="story-avatar story-avatar-sky">A</span>
                <p>
                  <b>ana.souza</b> <mark data-on={on(2)}>GUIA</mark>
                </p>
              </div>
            </div>

            <div className="story-dm" data-on={on(5)}>
              <div className="story-dm-top">
                <span className="story-avatar story-avatar-ring">S</span>
                <div>
                  <b>studio.aurora</b>
                  <span>Mensagem direta · agora</span>
                </div>
              </div>
              <div className="story-bubble">
                Oi, Ana! Aqui está o guia que você pediu 👇
                <span className="story-link" data-on={on(6)}>
                  Abrir o guia
                </span>
              </div>
              <svg className="story-cursor" data-on={on(6)} viewBox="0 0 24 24">
                <path d="M5 3l14 8-6 2-3 6z" fill="#1c1b1a" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            </div>
          </div>

          {/* The panel */}
          <div ref={panelRef} className="story-panel">
            <div className="lp-bar">
              <span className="lp-dot" />
              <span className="lp-dot" />
              <span className="lp-dot" />
              <span className="lp-url">reply.ergon.business</span>
            </div>
            <div className="story-panel-body">
              <div className="lp-head">
                <div>
                  <p className="lp-title">Guia de automação</p>
                  <p className="lp-sub">
                    Campanha de @studio.aurora · palavra-chave <b>GUIA</b>
                  </p>
                </div>
                <span className="lp-live">
                  <i /> No ar
                </span>
              </div>
              <div className="lp-stats">
                <div className="lp-stat">
                  <span>Comentários</span>
                  <b key={on(3) ? "a" : "b"}>{on(3) ? "1.285" : "1.284"}</b>
                </div>
                <div className="lp-stat">
                  <span>DMs enviadas</span>
                  <b key={on(4) ? "a" : "b"}>{on(4) ? "1.198" : "1.197"}</b>
                </div>
                <div className="lp-stat">
                  <span>Cliques no link</span>
                  <b key={on(6) ? "a" : "b"}>{on(6) ? "535" : "534"}</b>
                </div>
              </div>
              <div className="story-row" data-on={on(3)}>
                <span className="lp-avatar">A</span>
                <div className="lp-row-text">
                  <p>
                    <b>@ana.souza</b>
                  </p>
                  <p className="lp-comment">“GUIA”</p>
                </div>
                <div className="story-chips">
                  <span className={`lp-chip ${on(3) ? "lp-chip-on" : ""}`}>GUIA encontrada</span>
                  <span className={`lp-chip ${on(4) ? "lp-chip-sent" : ""}`}>{on(4) ? "DM enviada ✓" : "DM"}</span>
                  <span className={`lp-chip ${on(6) ? "lp-chip-click" : ""}`}>{on(6) ? "Clicou ✓" : "Clique"}</span>
                </div>
              </div>
              <div className="story-row story-row-past" data-on="true">
                <span className="lp-avatar">B</span>
                <div className="lp-row-text">
                  <p>
                    <b>@bruno.lima</b>
                  </p>
                </div>
                <span className="lp-chip lp-chip-sent">DM enviada ✓</span>
              </div>
            </div>
          </div>

          <svg className="story-sky">
            <path ref={outRef} className="story-trail" />
            <path ref={backRef} className="story-trail story-trail-back" />
            <g ref={planeRef} style={{ opacity: 0 }}>
              <g transform="translate(-13 -12) rotate(45 12 12)">
                <path
                  d="M21.5 2.5 10.6 13.4M21.5 2.5l-7 19-3.9-8.1L2.5 9.5z"
                  fill="#fff"
                  stroke="#f97316"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
