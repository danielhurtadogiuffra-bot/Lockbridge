import "@/components/onesheet/onesheet.css";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OneSheetView } from "@/components/onesheet";
import { puedeAccederPortal } from "@/lib/acceso";
import { formatearMesCorto, serializarDatosOneSheet } from "@/lib/onesheet";
import { obtenerUsuarioActual } from "@/server/auth/session";
import {
  listarReportesPublicadosInversionista,
  obtenerDatosOneSheet,
  resolverContextoInversionista,
} from "@/server/onesheet";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · One Sheet mensual",
  description: "Consulta y descarga en PDF del One Sheet mensual de tus fondos",
};

interface InversionistaOneSheetPageProps {
  searchParams: Promise<{ reporteId?: string | string[] }>;
}

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function InversionistaOneSheetPage({
  searchParams,
}: InversionistaOneSheetPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/inversionista/one-sheet");
  }
  if (!puedeAccederPortal(usuario.rol, "inversionista")) {
    redirect("/acceso-denegado");
  }

  const [reportes, contexto] = await Promise.all([
    listarReportesPublicadosInversionista(usuario),
    resolverContextoInversionista(usuario),
  ]);

  if (reportes.length === 0 || !contexto) {
    return (
      <div className="lb-os-page">
        <header className="lb-os-topbar">
          <div className="lb-os-topbar-left">
            <Link href="/" className="lb-os-brand-link">
              <Image
                src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
                alt="Lockbridge Capital"
                width={154}
                height={34}
                priority
                className="lb-os-brand-logo"
              />
            </Link>
            <span className="lb-os-topbar-title">Portal del inversionista · One Sheet</span>
          </div>
          <Link href="/inversionista" className="lb-os-topbar-link">
            Volver a mi portal
          </Link>
        </header>
        <main className="lb-os-container">
          <section className="lb-os-empty">
            <span className="lb-os-eyebrow">One Sheet mensual</span>
            <h1 className="lb-os-empty-title">Aún no hay reportes publicados</h1>
            <p className="lb-os-empty-text">
              Cuando Lockbridge publique el One Sheet mensual de alguno de tus fondos, podrás
              revisarlo aquí y descargarlo en formato PDF.
            </p>
            <Link href="/inversionista" className="lb-os-btn lb-os-btn--secondary">
              Volver al portal del inversionista
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const params = await searchParams;
  const reporteIdParam = primerValor(params.reporteId);
  const reporteSeleccionado = reportes.find((r) => r.id === reporteIdParam) ?? reportes[0]!;

  const datos = await obtenerDatosOneSheet(reporteSeleccionado.id, {
    participeId: contexto.participeId,
    fondosSuscritosIds: contexto.fondosSuscritosIds,
  });
  const vista = serializarDatosOneSheet(datos);

  return (
    <div className="lb-os-page">
      <header className="lb-os-topbar lb-os-no-print">
        <div className="lb-os-topbar-left">
          <Link href="/" className="lb-os-brand-link">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={154}
              height={34}
              priority
              className="lb-os-brand-logo"
            />
          </Link>
          <span className="lb-os-topbar-title">Portal del inversionista · One Sheet</span>
        </div>
        <Link href="/inversionista" className="lb-os-topbar-link">
          Volver a mi portal
        </Link>
      </header>

      <main className="lb-os-container">
        <div className="lb-os-page-head lb-os-no-print">
          <div className="lb-os-page-heading">
            <span className="lb-os-eyebrow">Reportes publicados</span>
            <h1 className="lb-os-page-title">One Sheet mensual</h1>
            <p className="lb-os-page-desc">
              Revisa el desempeño mensual, la composición por operación y el detalle de tu
              participación en cada fondo.
            </p>
          </div>
          <a
            href={`/inversionista/one-sheet/${encodeURIComponent(reporteSeleccionado.id)}/pdf`}
            className="lb-os-btn"
          >
            Descargar One Sheet (PDF)
          </a>
        </div>

        <nav className="lb-os-chip-row lb-os-no-print" aria-label="Seleccionar fondo y mes">
          {reportes.map((rep) => {
            const activo = rep.id === reporteSeleccionado.id;
            return (
              <Link
                key={rep.id}
                href={`/inversionista/one-sheet?reporteId=${encodeURIComponent(rep.id)}`}
                className={`lb-os-chip${activo ? " lb-os-chip--active" : ""}`}
                aria-current={activo ? "page" : undefined}
              >
                {rep.fondo.nombre} · {formatearMesCorto(rep.mes)}
              </Link>
            );
          })}
        </nav>

        <OneSheetView datos={vista} mostrarBloqueInversion />
      </main>
    </div>
  );
}
