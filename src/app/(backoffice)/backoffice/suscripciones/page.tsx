import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { debeConfigurarSegundoFactor, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioSuscripcion } from "@/server/suscripcion";
import { SuscripcionesBackofficeClient } from "./suscripciones-client";
import "./suscripciones.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Backoffice · Suscripciones",
  description:
    "Revisión de documentos firmados, confirmación de aportes recibidos y emisión de cuotas de participación.",
};

export default async function BackofficeSuscripcionesPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/suscripciones");
  }
  if (usuario.requiereCambioClave) {
    redirect("/cambiar-clave?destino=/backoffice/suscripciones");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect("/segundo-factor?configurar=1&destino=/backoffice/suscripciones");
  }
  if (
    !puede(usuario, "portal:backoffice") ||
    (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
  ) {
    redirect("/acceso-denegado");
  }

  const bandeja = await servicioSuscripcion.listarSolicitudesBackoffice(usuario, {
    estado: "PENDIENTE_APORTE",
  });

  return <SuscripcionesBackofficeClient bandejaInicial={bandeja} />;
}
