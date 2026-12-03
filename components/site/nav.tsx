"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "./logo";
import { ArrowUpRightIcon } from "./icons";

export interface NavLink {
  label: string;
  href: string;
  external?: boolean;
  current?: boolean;
}

export function SiteNav({ links }: { links: NavLink[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className="header">
        <div className="wrap nav">
          <div className="nav-brand">
            <Link
              href="/"
              className="wordmark"
              aria-label="Página inicial do OpenReply"
              onClick={() => setOpen(false)}
            >
              <LogoMark className="wordmark-mark" />
              <span>OpenReply</span>
            </Link>
          </div>
          <nav className="nav-links" aria-label="Navegação principal">
            {links.map((link) =>
              link.external ? (
                <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={link.current ? "page" : undefined}
                >
                  {link.label}
                </Link>
              ),
            )}
          </nav>
          <div className="nav-cta">
            <Link className="nav-signin" href="/login">
              Entrar
            </Link>
            <Link className="btn button-sm nav-get-started" href="/login">
              Começar <ArrowUpRightIcon />
            </Link>
            <button
              type="button"
              className="nav-toggle"
              aria-expanded={open}
              aria-controls="nav-panel"
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              onClick={() => setOpen((value) => !value)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>
      <div
        id="nav-panel"
        className="nav-panel"
        data-open={open}
        aria-hidden={!open}
      >
        <nav className="nav-panel-links" aria-label="Navegação no celular">
          {links.map((link, i) =>
            link.external ? (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                style={{ ["--i" as string]: i }}
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </a>
            ) : (
              <Link
                key={link.href}
                href={link.href}
                style={{ ["--i" as string]: i }}
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ),
          )}
        </nav>
        <div className="nav-panel-actions">
          <Link
            href="/login"
            className="btn btn-primary btn-lg button-md"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            Começar <ArrowUpRightIcon />
          </Link>
          <Link
            href="/login"
            className="btn btn-lg button-md"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            Entrar
          </Link>
        </div>
      </div>
    </>
  );
}
