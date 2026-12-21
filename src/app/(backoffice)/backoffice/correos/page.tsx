import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { resolverUrlBaseCorreo, servicioCorreo } from "@/server/correo";
import { CorreosClient } from "./correos-client";
import "./correos.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Correos automáticos",
  description:
    "Plantillas de marca, vista previa, estado de envío, apertura e historial de correos automáticos.",
};

export default async function BackofficeCorreosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/correos");
  }
  if (!puede(usuario, "portal:backoffice")) {
    redirect("/acceso-denegado");
  }

  const panel = await servicioCorreo.obtenerPanelCorreos(usuario);
  const vistaPreviaInicial = servicioCorreo.obtenerVistaPreviaPlantilla(
    "ONE_SHEET_MENSUAL",
    resolverUrlBaseCorreo(),
  );

  return (
    <CorreosClient
      panelInicial={panel}
      vistaPreviaInicial={vistaPreviaInicial}
      correoUsuarioActual={usuario.email ?? ""}
    />
  );
}
