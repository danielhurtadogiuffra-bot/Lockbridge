import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  leerCuerpoJsonObjeto,
  obtenerIpSolicitud,
  publicarMemoriaEnDocumentos,
  responderErrorReporte,
} from "@/server/reportes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const body = await leerCuerpoJsonObjeto(request);

    const fondoId = typeof body.fondoId === "string" ? body.fondoId : "";
    const documento = await publicarMemoriaEnDocumentos(
      usuario,
      fondoId,
      body.anio,
      obtenerIpSolicitud(request),
    );

    return NextResponse.json(
      { ok: true, documento },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return responderErrorReporte(error);
  }
}
