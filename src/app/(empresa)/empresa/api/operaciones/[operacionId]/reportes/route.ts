import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  leerArchivoMultipartEmpresa,
  obtenerIpSolicitudEmpresa,
  responderErrorEmpresa,
  servicioEmpresa,
} from "@/server/empresa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ operacionId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { operacionId } = await context.params;
    const formData = await request.formData();
    const periodo = String(formData.get("periodo") ?? "");
    const nombre = String(formData.get("nombre") ?? "");
    const archivo = await leerArchivoMultipartEmpresa(formData);

    const reporte = await servicioEmpresa.subirReporteMensual(
      usuario,
      operacionId,
      { periodo, nombre, archivo },
      obtenerIpSolicitudEmpresa(request),
    );

    return NextResponse.json(
      { ok: true, reporte },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorEmpresa(error);
  }
}
