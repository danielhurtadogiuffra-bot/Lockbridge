import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { LbSectionHeader } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { ErrorCumplimiento } from "@/lib/cumplimiento";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioCumplimiento } from "@/server/cumplimiento";
import "../cumplimiento.css";
import { ExpedienteCumplimientoClient } from "./expediente-cumplimiento-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Expediente de cumplimiento",
  description:
    "Revisión detallada de ficha, validación de identidad, evidencias privadas y evaluación PLAFT.",
};

export default async function ExpedienteCumplimientoPage({
  params,
}: {
  params: Promise<{ revisionId: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  const { revisionId } = await params;

  if (!usuario) {
    redirect(`/ingresar?destino=/backoffice/cumplimiento/${encodeURIComponent(revisionId)}`);
  }
  if (
    !puede(usuario, "portal:backoffice") ||
    (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
  ) {
    redirect("/acceso-denegado");
  }

  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || hdrs.get("x-real-ip")?.trim() || null;

  let expediente;
  try {
    expediente = await servicioCumplimiento.obtenerExpediente({
      actor: usuario,
      revisionId,
      ipAddress,
    });
  } catch (error) {
    if (error instanceof ErrorCumplimiento && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <div className="lb-cm-page">
      <LbSectionHeader
        eyebrow="Cumplimiento · Expediente"
        title={expediente.solicitanteNombre}
        description="Revisión integral de debida diligencia, evidencias de identidad y decisión de alta."
      />
      <ExpedienteCumplimientoClient expedienteInicial={expediente} />
    </div>
  );
}
