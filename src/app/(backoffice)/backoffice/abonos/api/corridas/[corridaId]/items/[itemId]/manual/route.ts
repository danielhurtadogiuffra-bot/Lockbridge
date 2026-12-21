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
  params: Promise<{ corridaId: string; itemId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { corridaId, itemId } = await context.params;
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
    const corrida = await servicioAbonos.pasarItemAManual(
      usuario,
      {
        corridaId,
        itemId,
        motivo: typeof datos.motivo === "string" ? datos.motivo : "",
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

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { corridaId, itemId } = await context.params;
    const corrida = await servicioAbonos.restaurarItemABanco(
      usuario,
      { corridaId, itemId },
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
