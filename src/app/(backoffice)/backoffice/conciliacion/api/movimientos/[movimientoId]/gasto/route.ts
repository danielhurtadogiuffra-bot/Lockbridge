import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CONCILIACION,
  obtenerIpSolicitudConciliacion,
  responderErrorConciliacion,
  servicioConciliacion,
} from "@/server/conciliacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ movimientoId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    const { movimientoId } = await context.params;
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    const resultado = await servicioConciliacion.marcarGastoBancario(usuario, {
      movimientoId,
      categoriaGasto: body.categoriaGasto,
      nota: body.nota,
      ipAddress: obtenerIpSolicitudConciliacion(request),
    });

    return NextResponse.json(
      { ok: true, datos: resultado },
      { status: 200, headers: CABECERAS_PRIVADAS_CONCILIACION },
    );
  } catch (error) {
    return responderErrorConciliacion(error);
  }
}
