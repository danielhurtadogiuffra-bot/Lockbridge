import { NextResponse } from "next/server";
import {
  obtenerBaseUrlRegistro,
  obtenerIpSolicitudRegistro,
  responderErrorRegistro,
  servicioRegistro,
} from "@/server/registro";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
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
    const resultado = await servicioRegistro.reenviarVerificacionCorreo({
      email: datos.email,
      baseUrl: obtenerBaseUrlRegistro(request),
      ipAddress: obtenerIpSolicitudRegistro(request),
    });

    return NextResponse.json(resultado, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorRegistro(error);
  }
}
