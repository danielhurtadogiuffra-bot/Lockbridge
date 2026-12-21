import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  guardarBorradorCierre,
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

    const cierre = await guardarBorradorCierre(usuario, {
      fondoId: body.fondoId,
      mes: body.mes,
      moneda: body.moneda,
      patrimonioNeto: body.patrimonioNeto,
      numeroCuotas: body.numeroCuotas,
      observaciones: body.observaciones,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      { ok: true, cierre },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorCierre(error);
  }
}
