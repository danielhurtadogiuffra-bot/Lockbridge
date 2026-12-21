import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ErrorAbonos } from "@/lib/abonos";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { serializarCorridaDetalle, servicioAbonos } from "@/server/abonos";
import "../abonos.css";
import { CorridaDetalleClient } from "./corrida-detalle-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Corrida de pagos",
  description: "Revisión, doble control y generación de archivo de pagos masivos",
};

interface PageProps {
  params: Promise<{ corridaId: string }>;
}

function obtenerFechaHoyLimaIso(): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const anio = partes.find((p) => p.type === "year")?.value ?? "2026";
  const mes = partes.find((p) => p.type === "month")?.value ?? "12";
  const dia = partes.find((p) => p.type === "day")?.value ?? "21";
  return `${anio}-${mes}-${dia}`;
}

export default async function CorridaPagosDetallePage({ params }: PageProps) {
  const usuario = await obtenerUsuarioActual();
  const { corridaId } = await params;

  if (!usuario) {
    redirect(`/ingresar?destino=/backoffice/abonos/${corridaId}`);
  }
  if (
    !puede(usuario, "portal:backoffice") ||
    (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
  ) {
    redirect("/acceso-denegado");
  }

  let corrida;
  try {
    corrida = await servicioAbonos.obtenerCorrida(usuario, corridaId);
  } catch (error) {
    if (error instanceof ErrorAbonos) {
      if (error.statusHttp === 404) {
        notFound();
      }
      if (error.statusHttp === 403) {
        redirect("/acceso-denegado");
      }
    }
    throw error;
  }

  return (
    <CorridaDetalleClient
      corridaInicial={serializarCorridaDetalle(corrida)}
      usuarioActualId={usuario.id}
      fechaHoyIso={obtenerFechaHoyLimaIso()}
    />
  );
}
