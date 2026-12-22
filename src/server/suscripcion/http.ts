import { NextResponse } from "next/server";
import { ErrorSuscripcion } from "../../lib/suscripcion";

export const CABECERAS_PRIVADAS_SUSCRIPCION = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

export function obtenerIpSolicitudSuscripcion(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorSuscripcion(error: unknown): NextResponse {
  if (error instanceof ErrorSuscripcion) {
    return NextResponse.json(
      {
        error: error.message,
        codigo: error.codigo,
        ...(error.campo ? { campo: error.campo } : {}),
      },
      {
        status: error.status,
        headers: CABECERAS_PRIVADAS_SUSCRIPCION,
      },
    );
  }
  console.error("[Suscripcion API] Error no controlado.");
  return NextResponse.json(
    { error: "No se pudo completar la operación. Intenta nuevamente." },
    {
      status: 500,
      headers: CABECERAS_PRIVADAS_SUSCRIPCION,
    },
  );
}
