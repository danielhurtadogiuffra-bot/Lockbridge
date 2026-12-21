import { NextResponse } from "next/server";
import { ErrorCierre } from "../../lib/cierre";

export function obtenerIpSolicitud(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export async function leerCuerpoJsonObjeto(request: Request): Promise<Record<string, unknown>> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    throw new ErrorCierre("VALIDACION", "El cuerpo de la solicitud no es un JSON válido.");
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new ErrorCierre("VALIDACION", "El cuerpo de la solicitud debe ser un objeto JSON.");
  }
  return payload as Record<string, unknown>;
}

export function responderErrorCierre(error: unknown): NextResponse {
  if (error instanceof ErrorCierre) {
    return NextResponse.json(
      { ok: false, error: error.message, codigo: error.codigo },
      { status: error.statusHttp, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("[Cierre mensual] Error inesperado:", error);
  return NextResponse.json(
    { ok: false, error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
