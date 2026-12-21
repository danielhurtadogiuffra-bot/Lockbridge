import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice",
  description: "Administración de fondos, partícipes, cuotas de participación, aportes y abonos",
};

export default function BackofficePlaceholderPage() {
  return (
    <div className="lb-page">
      <header className="lb-header">
        <Link href="/" className="lb-header-brand">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={91}
            height={40}
            priority
            className="lb-logo"
          />
        </Link>
        <span className="lb-header-subtitle">Backoffice</span>
      </header>

      <main className="lb-main">
        <section className="lb-placeholder-card">
          <span className="lb-placeholder-badge">En construcción</span>
          <h1 className="lb-placeholder-title">Backoffice</h1>
          <p className="lb-placeholder-desc">
            Aquí se administrarán los fondos, partícipes, cuotas de participación, aportes, abonos y
            controles de cumplimiento.
          </p>
          <Link href="/" className="lb-back-link">
            ← Volver al inicio
          </Link>
        </section>
      </main>
    </div>
  );
}
