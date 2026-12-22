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
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        { error: "No tienes permisos para confirmar aportes." },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Envía los datos de confirmación en formato JSON válido." },
        { status: 400, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const payload = (body ?? {}) as Record<string, unknown>;
    const { solicitudId } = await context.params;

    const actualizada = await servicioSuscripcion.confirmarAporteSolicitud(usuario, solicitudId, {
      fechaAporte: payload.fechaAporte,
      valorCuotaUsado: payload.valorCuotaUsado,
      observacion: typeof payload.observacion === "string" ? payload.observacion : null,
      ipAddress: obtenerIpSolicitudSuscripcion(request),
    });

    return NextResponse.json(
      { ok: true, datos: actualizada },
      { status: 200, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
    );
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}
