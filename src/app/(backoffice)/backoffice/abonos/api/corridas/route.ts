import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerIpSolicitud,
  responderErrorAbonos,
  serializarCorridaDetalle,
  serializarCorridaResumen,
  servicioAbonos,
} from "@/server/abonos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const corridas = await servicioAbonos.listarCorridas(usuario);
    return NextResponse.json(
      { corridas: corridas.map(serializarCorridaResumen) },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorAbonos(error);
  }
}

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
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
    const corrida = await servicioAbonos.prepararCorrida(
      usuario,
      {
        fondoId: typeof datos.fondoId === "string" ? datos.fondoId : "",
        fecha: typeof datos.fecha === "string" ? datos.fecha : "",
        concepto: typeof datos.concepto === "string" ? datos.concepto : "",
        tasaRetencionIr:
          typeof datos.tasaRetencionIr === "string"
            ? datos.tasaRetencionIr
            : typeof datos.tasaRetencionIr === "number"
              ? String(datos.tasaRetencionIr)
              : null,
      },
      obtenerIpSolicitud(request),
    );

    return NextResponse.json(
      { corrida: serializarCorridaDetalle(corrida) },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorAbonos(error);
  }
}
