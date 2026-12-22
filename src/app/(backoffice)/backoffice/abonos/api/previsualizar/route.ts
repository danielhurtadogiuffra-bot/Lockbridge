import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { responderErrorAbonos, servicioAbonos } from "@/server/abonos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { searchParams } = new URL(request.url);
    const fondoId = searchParams.get("fondoId")?.trim() ?? "";
    const fecha = searchParams.get("fecha")?.trim() ?? "";
    const tasaRetencionIr = searchParams.get("tasaRetencionIr");

    const preview = await servicioAbonos.previsualizarCorrida(usuario, {
      fondoId,
      fecha,
      tasaRetencionIr,
    });

    return NextResponse.json(preview, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorAbonos(error);
  }
}
