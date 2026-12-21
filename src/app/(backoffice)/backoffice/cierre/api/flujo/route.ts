import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  guardarFlujoMensual,
  leerCuerpoJsonObjeto,
  obtenerIpSolicitud,
  responderErrorCierre,
} from "@/server/cierre";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const body = await leerCuerpoJsonObjeto(request);

    const flujo = await guardarFlujoMensual(usuario, {
      fondoId: body.fondoId,
      mes: body.mes,
      moneda: body.moneda,
      flujoProyectado: body.flujoProyectado,
      flujoReal: body.flujoReal,
      comentario: body.comentario,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      { ok: true, flujo },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorCierre(error);
  }
}
