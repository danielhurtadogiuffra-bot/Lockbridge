import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerIpSolicitud,
  responderErrorAbonos,
  serializarCorridaDetalle,
  servicioAbonos,
} from "@/server/abonos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ corridaId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { corridaId } = await context.params;
    const corrida = await servicioAbonos.aprobarCorrida(
      usuario,
      corridaId,
      obtenerIpSolicitud(request),
    );

    return NextResponse.json(
      { corrida: serializarCorridaDetalle(corrida) },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorAbonos(error);
  }
}
