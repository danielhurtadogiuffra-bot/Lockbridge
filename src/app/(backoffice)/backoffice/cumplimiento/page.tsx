import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LbSectionHeader } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioCumplimiento } from "@/server/cumplimiento";
import { BandejaCumplimientoClient } from "./bandeja-cumplimiento-client";
import "./cumplimiento.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Cumplimiento",
  description:
    "Bandeja de revisión de identidad, prueba de vida, listas de control PLAFT y aprobación de altas.",
};

export default async function CumplimientoPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/cumplimiento");
  }
  if (
    !puede(usuario, "portal:backoffice") ||
    (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
  ) {
    redirect("/acceso-denegado");
  }

  const bandeja = await servicioCumplimiento.listarBandeja({ actor: usuario });

  return (
    <div className="lb-cm-page">
      <LbSectionHeader
        eyebrow="Backoffice · PLAFT y debida diligencia"
        title="Cumplimiento"
        description="Revisa la validación de identidad, las evidencias privadas y los controles PLAFT de cada solicitud de alta antes de crear el partícipe."
      />
      <BandejaCumplimientoClient datosIniciales={bandeja} />
    </div>
  );
}
