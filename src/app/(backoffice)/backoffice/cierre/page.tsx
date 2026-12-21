import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LbAlert, LbSectionHeader } from "@/components/ui";
import { debeConfigurarSegundoFactor, puedeAccederPortal } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarFondosParaCierre, obtenerDatosCierreFondo } from "@/server/cierre";
import { CierreMensualClient } from "./cierre-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice · Cierre mensual",
  description:
    "Cálculo de valor cuota, ajustes auditados, flujo neto real contra proyectado y generación de One Sheet.",
};

interface CierreMensualPageProps {
  searchParams: Promise<{
    fondoId?: string | string[];
    mes?: string | string[];
  }>;
}

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function BackofficeCierrePage({ searchParams }: CierreMensualPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/cierre");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect("/segundo-factor?configurar=1&destino=/backoffice/cierre");
  }
  if (!puedeAccederPortal(usuario.rol, "backoffice")) {
    redirect("/acceso-denegado");
  }

  const fondos = await listarFondosParaCierre(usuario);
  if (fondos.length === 0) {
    return (
      <div className="lb-bo-stack">
        <LbSectionHeader
          eyebrow="Backoffice · Cierre mensual"
          title="Cierre mensual"
          description="Cálculo mensual de valor cuota y seguimiento de flujo neto por fondo"
        />
        <LbAlert variant="info" title="Aún no tienes fondos asignados">
          Para registrar cierres mensuales o flujos proyectados necesitas tener al menos un fondo
          asignado a tu cuenta de backoffice o administración.
        </LbAlert>
      </div>
    );
  }

  const params = await searchParams;
  const fondoIdParam = primerValor(params.fondoId);
  const mesParam = primerValor(params.mes);

  const fondoSeleccionado = fondos.find((f) => f.id === fondoIdParam) ?? fondos[0]!;
  const datos = await obtenerDatosCierreFondo(usuario, fondoSeleccionado.id, mesParam);

  return (
    <CierreMensualClient
      key={`${datos.fondo.id}-${datos.mesSeleccionado}`}
      fondos={fondos}
      datos={datos}
    />
  );
}
