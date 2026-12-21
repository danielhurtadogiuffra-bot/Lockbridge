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
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 },
      );
    }

    const datos = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const itemIds = Array.isArray(datos.itemIds)
      ? datos.itemIds.filter((item): item is string => typeof item === "string")
      : [];

    const corrida = await servicioAbonos.marcarItemsPagadosBloque(
      usuario,
      {
        corridaId,
        itemIds,
        fechaPagada: typeof datos.fechaPagada === "string" ? datos.fechaPagada : null,
      },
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
