import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { pasarOperacionAFormalizacion } from "@/server/comite";
import { obtenerIpSolicitudComite, responderErrorComite } from "@/server/comite/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const vista = await pasarOperacionAFormalizacion(
      usuario,
      operacionId,
      obtenerIpSolicitudComite(request),
    );
    return NextResponse.json(vista, { status: 200 });
  } catch (error) {
    return responderErrorComite(error);
  }
}
