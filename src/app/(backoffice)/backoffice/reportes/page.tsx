import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LbAlert, LbSectionHeader } from "@/components/ui";
import { debeConfigurarSegundoFactor, puedeAccederPortal } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import {
  listarFondosReportes,
  obtenerVistaReportesFondo,
  validarAnioReporte,
} from "@/server/reportes";
import { ReportesClient } from "./reportes-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice · Reportes y memoria anual",
  description:
    "Borrador de memoria anual por fondo, exportación de reportes en Excel y seguimiento del valor cuota.",
};

interface BackofficeReportesPageProps {
  searchParams: Promise<{
    fondoId?: string | string[];
    anio?: string | string[];
  }>;
}

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function BackofficeReportesPage({
  searchParams,
}: BackofficeReportesPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/reportes");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect("/segundo-factor?configurar=1&destino=/backoffice/reportes");
  }
  if (!puedeAccederPortal(usuario.rol, "backoffice")) {
    redirect("/acceso-denegado");
  }

  const fondos = await listarFondosReportes(usuario);
  if (fondos.length === 0) {
    return (
      <div className="lb-bo-stack">
        <LbSectionHeader
          eyebrow="Backoffice · Reportes"
          title="Memoria anual y reportes"
          description="Borrador de memoria anual, reportes exportables y evolución de valor cuota por fondo."
        />
        <LbAlert variant="info" title="Aún no tienes fondos asignados">
          Para consultar o publicar reportes y la memoria anual necesitas tener al menos un fondo
          asignado a tu cuenta de backoffice o administración.
        </LbAlert>
      </div>
    );
  }

  const params = await searchParams;
  const fondoIdParam = primerValor(params.fondoId);
  const anioParam = primerValor(params.anio);

  const fondoSeleccionado = fondos.find((f) => f.id === fondoIdParam) ?? fondos[0]!;
  let anioValidado: number | undefined;
  try {
    anioValidado = validarAnioReporte(anioParam);
  } catch {
    anioValidado = undefined;
  }

  const vista = await obtenerVistaReportesFondo(usuario, fondoSeleccionado.id, anioValidado);

  return (
    <ReportesClient key={`${vista.fondo.id}-${vista.anio}`} fondos={fondos} vistaInicial={vista} />
  );
}
