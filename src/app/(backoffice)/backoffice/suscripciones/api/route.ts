import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import type { EstadoSolicitudSuscripcion } from "@/lib/suscripcion";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_SUSCRIPCION,
  responderErrorSuscripcion,
  servicioSuscripcion,
} from "@/server/suscripcion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ESTADOS_VALIDOS = new Set<string>([
  "TODAS",
  "BORRADOR_DOCUMENTOS",
  "PENDIENTE_FIRMA",
  "PENDIENTE_APORTE",
  "CONFIRMADA",
  "OBSERVADA",
  "ANULADA",
]);

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        { error: "No tienes permisos para acceder a las suscripciones de backoffice." },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const url = new URL(request.url);
    const estadoCrudo = url.searchParams.get("estado")?.trim().toUpperCase() || "PENDIENTE_APORTE";
    const estado = (ESTADOS_VALIDOS.has(estadoCrudo) ? estadoCrudo : "PENDIENTE_APORTE") as
      EstadoSolicitudSuscripcion | "TODAS";
    const fondoId = url.searchParams.get("fondoId")?.trim() || undefined;

    const bandeja = await servicioSuscripcion.listarSolicitudesBackoffice(usuario, {
      estado,
      fondoId,
    });

    return NextResponse.json(
      { ok: true, datos: bandeja },
      { status: 200, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
    );
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}
