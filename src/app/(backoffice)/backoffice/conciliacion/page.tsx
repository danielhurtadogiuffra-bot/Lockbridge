import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { debeConfigurarSegundoFactor, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioConciliacion } from "@/server/conciliacion";
import { ConciliacionClient } from "./conciliacion-client";
import "./conciliacion.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice · Conciliación bancaria",
  description:
    "Carga de extractos bancarios, revisión de coincidencias sugeridas y conciliación auditada por fondo y cuenta.",
};

export default async function BackofficeConciliacionPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/conciliacion");
  }
  if (usuario.requiereCambioClave) {
    redirect("/cambiar-clave?destino=/backoffice/conciliacion");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect("/segundo-factor?configurar=1&destino=/backoffice/conciliacion");
  }
  if (
    !puede(usuario, "portal:backoffice") ||
    (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
  ) {
    redirect("/acceso-denegado");
  }

  const panelInicial = await servicioConciliacion.listarPanelConciliacion(usuario, {
    estado: "TODOS",
  });

  return <ConciliacionClient panelInicial={panelInicial} />;
}
