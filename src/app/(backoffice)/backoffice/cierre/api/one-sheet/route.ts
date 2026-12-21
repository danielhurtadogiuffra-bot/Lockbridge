import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  generarOneSheetDesdeCierre,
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

    const resultado = await generarOneSheetDesdeCierre(usuario, {
      cierreId: body.cierreId,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      { ok: true, ...resultado },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorCierre(error);
  }
}
