import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_SUSCRIPCION,
  obtenerIpSolicitudSuscripcion,
  responderErrorSuscripcion,
  servicioSuscripcion,
} from "@/server/suscripcion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ solicitudId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para firmar esta solicitud." },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Envía la confirmación de firma en formato JSON válido." },
        { status: 400, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const payload = (body ?? {}) as Record<string, unknown>;
    const { solicitudId } = await context.params;
    const detalle = await servicioSuscripcion.firmarSolicitudSuscripcion(usuario, solicitudId, {
      aceptaDocumentos: payload.aceptaDocumentos === true,
      ipAddress: obtenerIpSolicitudSuscripcion(request),
    });

    return NextResponse.json(
      { ok: true, datos: detalle },
      { status: 200, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
    );
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}
