import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { guardarBorradorOneSheet, statusHttpErrorOneSheet } from "@/server/onesheet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function obtenerIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return headers.get("x-real-ip")?.trim() || null;
}

export async function POST(request: Request) {
  const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
  if (!usuario) {
    return NextResponse.json(
      { ok: false, error: "Debes iniciar sesión para guardar el One Sheet." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "El cuerpo de la solicitud no es un JSON válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (typeof payload !== "object" || payload === null) {
    return NextResponse.json(
      { ok: false, error: "El cuerpo de la solicitud debe ser un objeto JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const datos = payload as {
    fondoId?: unknown;
    mes?: unknown;
    resumenEjecutivo?: unknown;
    indicadoresJson?: unknown;
  };

  try {
    const reporte = await guardarBorradorOneSheet(usuario, {
      fondoId: typeof datos.fondoId === "string" ? datos.fondoId : "",
      mes: typeof datos.mes === "string" ? datos.mes : "",
      resumenEjecutivo: typeof datos.resumenEjecutivo === "string" ? datos.resumenEjecutivo : "",
      indicadoresJson: datos.indicadoresJson,
      ipAddress: obtenerIp(request.headers),
    });

    return NextResponse.json(
      {
        ok: true,
        reporte: {
          id: reporte.id,
          fondoId: reporte.fondoId,
          mes: reporte.mes,
          estado: reporte.estado,
          publicadoEn: reporte.publicadoEn ? reporte.publicadoEn.toISOString() : null,
          publicadoPorCorreo: reporte.publicadoPorCorreo,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const status = statusHttpErrorOneSheet(error);
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "No se pudo guardar el borrador.",
      },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
