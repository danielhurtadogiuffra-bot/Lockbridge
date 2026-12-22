import { NextResponse } from "next/server";
import { ErrorRegistro } from "../../lib/registro";

export function obtenerIpSolicitudRegistro(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function obtenerBaseUrlRegistro(request: Request): string {
  const configurada = process.env.BETTER_AUTH_URL?.trim();
  if (configurada && (configurada.startsWith("https://") || configurada.startsWith("http://"))) {
    return configurada.replace(/\/+$/, "");
  }
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export function responderErrorRegistro(error: unknown): NextResponse {
  if (error instanceof ErrorRegistro) {
    return NextResponse.json(
      {
        error: error.message,
        codigo: error.codigo,
        ...(error.campo ? { campo: error.campo } : {}),
      },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("[Registro API] Error no controlado:", error);
  return NextResponse.json(
    { error: "No se pudo completar la operación. Intenta nuevamente." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
