import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LbAlert } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { ErrorEmpresa, periodoMesAnteriorLima, servicioEmpresa } from "@/server/empresa";
import { EmpresaOperacionClient } from "./empresa-operacion-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Detalle de operación",
  description: "Carga de información solicitada y reportes mensuales de tu operación.",
};

interface OperacionEmpresaPageProps {
  params: Promise<{ operacionId: string }>;
}

export default async function OperacionEmpresaPage({ params }: OperacionEmpresaPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/empresa");
  }
  if (!puede(usuario, "portal:empresa")) {
    redirect("/acceso-denegado");
  }

  const { operacionId } = await params;

  let detalle;
  try {
    detalle = await servicioEmpresa.obtenerDetalleOperacion(usuario, operacionId);
  } catch (error) {
    if (error instanceof ErrorEmpresa) {
      if (error.codigo === "ORIGINADOR_NO_VINCULADO") {
        return (
          <>
            <Link href="/empresa" className="lb-emp-back-link">
              ← Volver a mis operaciones
            </Link>
            <LbAlert variant="warning" title="Cuenta pendiente de vinculación">
              {error.message}
            </LbAlert>
          </>
        );
      }
      if (error.statusHttp === 404 || error.statusHttp === 403) {
        notFound();
      }
    }
    throw error;
  }

  const periodoInicial = periodoMesAnteriorLima(new Date());

  return <EmpresaOperacionClient detalleInicial={detalle} periodoInicial={periodoInicial} />;
}
