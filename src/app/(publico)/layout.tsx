import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./publico.css";

export default function PublicoLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="lb-pub-page">
      <header className="lb-pub-header">
        <Link href="/" className="lb-pub-brand" aria-label="Lockbridge Capital, inicio">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={91}
            height={40}
            priority
            className="lb-pub-header-logo"
          />
        </Link>
        <nav className="lb-pub-header-nav" aria-label="Navegación pública">
          <Link href="/ingresar" className="lb-pub-header-link">
            Iniciar sesión
          </Link>
          <Link href="/" className="lb-pub-header-link">
            Volver al inicio
          </Link>
        </nav>
      </header>

      <main className="lb-pub-main">{children}</main>
    </div>
  );
}
