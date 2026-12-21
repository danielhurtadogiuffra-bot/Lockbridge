import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { enviarOperacionAComite } from "@/server/originacion";
import { obtenerIpSolicitud, responderErrorOriginacion } from "@/server/originacion/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const ficha = await enviarOperacionAComite(usuario, operacionId, obtenerIpSolicitud(request));
    return NextResponse.json(ficha, { status: 200 });
  } catch (error) {
    return responderErrorOriginacion(error);
  }
}
