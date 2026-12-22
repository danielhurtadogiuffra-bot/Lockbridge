import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { debeConfigurarSegundoFactor, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { servicioSuscripcion, type DetalleSolicitudInversionistaDTO } from "@/server/suscripcion";
import { SuscribirClient } from "./suscribir-client";
import "./suscribir.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Suscripción en línea",
  description:
    "Elige fondo y monto, revisa y firma tus documentos electrónicamente y recibe las instrucciones para tu aporte.",
};

interface SuscribirPageProps {
  searchParams: Promise<{ fondo?: string; solicitud?: string }>;
}

export default async function SuscribirPage({ searchParams }: SuscribirPageProps) {
  const params = await searchParams;
  const fondoQuery = typeof params.fondo === "string" ? params.fondo.trim() : "";
  const solicitudQuery = typeof params.solicitud === "string" ? params.solicitud.trim() : "";
  const destinoBase = fondoQuery
    ? `/inversionista/suscribir?fondo=${encodeURIComponent(fondoQuery)}`
    : "/inversionista/suscribir";

  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect(`/ingresar?destino=${encodeURIComponent(destinoBase)}`);
  }
  if (usuario.requiereCambioClave) {
    redirect(`/cambiar-clave?destino=${encodeURIComponent(destinoBase)}`);
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect(`/segundo-factor?configurar=1&destino=${encodeURIComponent(destinoBase)}`);
  }
  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const resumen = await servicioSuscripcion.obtenerResumenPortalSuscripcion(usuario);
  let detalleInicial: DetalleSolicitudInversionistaDTO | null = null;
  if (solicitudQuery) {
    try {
      detalleInicial = await servicioSuscripcion.obtenerDetalleSolicitudInversionista(
        usuario,
        solicitudQuery,
      );
    } catch {
      detalleInicial = null;
    }
  }

  return (
    <SuscribirClient
      resumenInicial={resumen}
      fondoPreseleccionado={fondoQuery || null}
      detalleInicial={detalleInicial}
    />
  );
}
