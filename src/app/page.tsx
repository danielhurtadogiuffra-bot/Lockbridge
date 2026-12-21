import Image from "next/image";
import Link from "next/link";

export default function HomePage() {
  return (
    <div className="lb-page">
      <header className="lb-header">
        <div className="lb-header-brand">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={91}
            height={40}
            priority
            className="lb-logo"
          />
        </div>
        <span className="lb-header-subtitle">Plataforma de fondos de inversión</span>
      </header>

      <main className="lb-main">
        <section className="lb-hero">
          <span className="lb-eyebrow">Plataforma Lockbridge · Datos ficticios</span>
          <h1 className="lb-title">Un solo sistema para invertir, originar y supervisar</h1>
          <p className="lb-lead">
            Elige un portal según tu rol para consultar tu cartera, evaluar operaciones en comité o
            administrar fondos y partícipes.
          </p>
        </section>

        <nav className="lb-portal-grid" aria-label="Portales de la plataforma">
          <Link className="lb-card" href="/inversionista">
            <div className="lb-card-icon lb-card-icon--investor">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
                <path d="M22 12A10 10 0 0 0 12 2v10z" />
              </svg>
            </div>
            <h2 className="lb-card-title">Portal del inversionista</h2>
            <p className="lb-card-desc">
              Cartera consolidada, One Sheet mensual, cronograma de pagos, documentos y alta en
              línea.
            </p>
            <span className="lb-card-cta">Ver mi cartera →</span>
          </Link>

          <Link className="lb-card" href="/equipo">
            <div className="lb-card-icon lb-card-icon--team">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="m9 15 2 2 4-4" />
              </svg>
            </div>
            <h2 className="lb-card-title">Originación y comité</h2>
            <p className="lb-card-desc">
              Pipeline de operaciones por fondo, evaluación, presentación a comité y supervisión por
              proyecto.
            </p>
            <span className="lb-card-cta">Abrir pipeline →</span>
          </Link>

          <Link className="lb-card" href="/backoffice">
            <div className="lb-card-icon lb-card-icon--backoffice">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </div>
            <h2 className="lb-card-title">Backoffice</h2>
            <p className="lb-card-desc">
              Administración de fondos, partícipes, cuotas de participación, aportes, abonos y
              cumplimiento.
            </p>
            <span className="lb-card-cta">Ir al backoffice →</span>
          </Link>
        </nav>

        <section className="lb-metrics" aria-label="Indicadores de referencia ficticios">
          <div className="lb-metric">
            <span className="lb-metric-value">5</span>
            <span className="lb-metric-label">fondos activos (ficticio)</span>
          </div>
          <div className="lb-metric">
            <span className="lb-metric-value">US$ 7.4 M</span>
            <span className="lb-metric-label">patrimonio administrado (ficticio)</span>
          </div>
          <div className="lb-metric">
            <span className="lb-metric-value">34</span>
            <span className="lb-metric-label">partícipes hoy · meta 100+ (ficticio)</span>
          </div>
        </section>
      </main>
    </div>
  );
}
