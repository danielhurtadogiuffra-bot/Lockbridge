import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Lockbridge · Originación, comité y supervisión",
  description:
    "Pipeline de operaciones por fondo, comité de inversiones y supervisión por proyecto",
};

export default function EquipoPlaceholderPage() {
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
        <span className="lb-header-subtitle">Equipo de inversiones</span>
      </header>

      <main className="lb-main">
        <section className="lb-placeholder-card">
          <span className="lb-placeholder-badge">En construcción</span>
          <h1 className="lb-placeholder-title">Originación, comité y supervisión</h1>
          <p className="lb-placeholder-desc">
            Aquí el equipo gestionará el pipeline de operaciones por fondo, la evaluación, las
            presentaciones a comité y la supervisión por proyecto.
          </p>
          <Link href="/" className="lb-back-link">
            ← Volver al inicio
          </Link>
        </section>
      </main>
    </div>
  );
}
