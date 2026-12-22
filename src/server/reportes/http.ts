import { NextResponse } from "next/server";
import { construirContentDispositionReporte, ErrorReporte } from "../../lib/reportes";
import type { ResultadoDescargaReporte } from "./types";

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
    throw new ErrorReporte("VALIDACION", "El cuerpo de la solicitud no es un JSON válido.");
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new ErrorReporte("VALIDACION", "El cuerpo de la solicitud debe ser un objeto JSON.");
  }
  return payload as Record<string, unknown>;
}

export function responderErrorReporte(error: unknown): NextResponse {
  if (error instanceof ErrorReporte) {
    return NextResponse.json(
      { ok: false, error: error.message, codigo: error.codigo },
      { status: error.statusHttp, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  console.error("[Reportes] Error inesperado:", error);
  return NextResponse.json(
    { ok: false, error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500, headers: { "Cache-Control": "private, no-store" } },
  );
}

export function responderDescargaReporte(resultado: ResultadoDescargaReporte): NextResponse {
  const body = new Uint8Array(resultado.bytes);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": resultado.mimeType,
      "Content-Disposition": construirContentDispositionReporte(resultado.nombreArchivo),
      "Content-Length": String(resultado.bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "X-Document-SHA256": resultado.hashSha256,
      "Cache-Control": "private, no-store",
    },
  });
}
