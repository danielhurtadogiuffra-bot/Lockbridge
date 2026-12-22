import { NextResponse } from "next/server";
import { ErrorCumplimiento } from "../../lib/cumplimiento";

export const CABECERAS_PRIVADAS_CUMPLIMIENTO = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

export function obtenerIpSolicitudCumplimiento(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorCumplimiento(error: unknown): NextResponse {
  if (error instanceof ErrorCumplimiento) {
    return NextResponse.json(
      {
        error: error.message,
        codigo: error.codigo,
        ...(error.campo ? { campo: error.campo } : {}),
      },
      {
        status: error.status,
        headers: CABECERAS_PRIVADAS_CUMPLIMIENTO,
      },
    );
  }
  console.error("[Cumplimiento API] Error no controlado.");
  return NextResponse.json(
    { error: "No se pudo completar la operación. Intenta nuevamente." },
    {
      status: 500,
      headers: CABECERAS_PRIVADAS_CUMPLIMIENTO,
    },
  );
}
