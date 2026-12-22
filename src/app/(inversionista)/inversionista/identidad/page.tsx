import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LbSectionHeader } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioCumplimiento } from "@/server/cumplimiento";
import { IdentidadClient } from "./identidad-client";
import "./identidad.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Validación de identidad",
  description:
    "Carga de documento y prueba de vida para completar tu alta y seguimiento de cumplimiento.",
};

export default async function IdentidadPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/inversionista/identidad");
  }
  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const estado = await servicioCumplimiento.obtenerEstadoIdentidadInversionista(usuario);

  return (
    <div className="lb-id-page">
      <LbSectionHeader
        eyebrow="Portal del inversionista"
        title="Identidad y cumplimiento"
        description="Completa la validación de tu documento de identidad y consulta el estado de tu alta sin salir del portal."
      />
      <IdentidadClient estadoInicial={estado} />
    </div>
  );
}
