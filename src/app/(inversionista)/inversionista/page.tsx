import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Lockbridge · Portal del inversionista",
  description: "Cartera consolidada, One Sheet mensual y documentos del partícipe",
};

export default function InversionistaPlaceholderPage() {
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
        <span className="lb-header-subtitle">Portal del inversionista</span>
      </header>

      <main className="lb-main">
        <section className="lb-placeholder-card">
          <span className="lb-placeholder-badge">En construcción</span>
          <h1 className="lb-placeholder-title">Portal del inversionista</h1>
          <p className="lb-placeholder-desc">
            Aquí podrás consultar tu cartera consolidada, descargar el One Sheet mensual, revisar tu
            cronograma de pagos, acceder a tus documentos y completar tu alta en línea.
          </p>
          <Link href="/" className="lb-back-link">
            ← Volver al inicio
          </Link>
        </section>
      </main>
    </div>
  );
}
