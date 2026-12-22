import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_SUSCRIPCION,
  responderErrorSuscripcion,
  servicioSuscripcion,
} from "@/server/suscripcion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ solicitudId: string }> }) {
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
        { error: "No tienes permisos para consultar esta solicitud." },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const { solicitudId } = await context.params;
    const detalle = await servicioSuscripcion.obtenerDetalleSolicitudInversionista(
      usuario,
      solicitudId,
    );

    return NextResponse.json(
      { ok: true, datos: detalle },
      { status: 200, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
    );
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}
