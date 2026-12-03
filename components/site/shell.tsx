import Link from "next/link";
import type { ReactNode } from "react";
import { geist, inter } from "./font";
import { LogoMark } from "./logo";
import { SiteNav, type NavLink } from "./nav";
import { InView } from "./password-field";
import "@/app/site.css";

export const siteClass = `site ${geist.className} ${inter.variable}`;

export function SiteHeader() {
  const links: NavLink[] = [
    { label: "Como funciona", href: "/#how" },
    { label: "Recursos", href: "/#features" },
  ];
  return <SiteNav links={links} />;
}

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-top">
          <div>
            <Link href="/" className="wordmark">
              <LogoMark className="wordmark-mark" />
              <span>ErgonReply</span>
            </Link>
            <p className="caption-5">
              Automação de comentário para DM no Instagram.
            </p>
          </div>
          <nav className="footer-cols" aria-label="Navegação do rodapé">
            <div className="footer-col">
              <h4>Produto</h4>
              <Link href="/#how">Como funciona</Link>
              <Link href="/templates">Modelos</Link>
            </div>
            <div className="footer-col">
              <h4>Legal</h4>
              <Link href="/privacy">Privacidade</Link>
              <Link href="/terms">Termos</Link>
              <Link href="/data-deletion">Exclusão de dados</Link>
            </div>
          </nav>
        </div>
      </div>
      <InView className="footer-giant">
        <span aria-hidden="true">ErgonReply</span>
      </InView>
    </footer>
  );
}

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className={siteClass}>
      <a className="skip button-sm" href="#main">
        Pular para o conteúdo
      </a>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
    </div>
  );
}
