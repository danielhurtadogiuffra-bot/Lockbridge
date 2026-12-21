import { NextResponse } from "next/server";
import { ErrorCorreo } from "../../lib/correo";

export function obtenerIpSolicitudCorreo(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function resolverUrlBaseCorreo(request?: Request): string {
  const envUrl = process.env.BETTER_AUTH_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }
  if (request) {
    return new URL(request.url).origin;
  }
  return "https://app.lockbridge.pe";
}

export function responderErrorCorreo(error: unknown): NextResponse {
  if (error instanceof ErrorCorreo) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp, headers: { "Cache-Control": "no-store" } },
    );
  }

  console.error("[Correos] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

export function responderNoAutorizadoCron(): NextResponse {
  return NextResponse.json(
    { error: "No autorizado." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
