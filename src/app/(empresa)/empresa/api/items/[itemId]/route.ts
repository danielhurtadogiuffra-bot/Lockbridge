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
  params: Promise<{ itemId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { itemId } = await context.params;
    const formData = await request.formData();
    const archivo = await leerArchivoMultipartEmpresa(formData);

    const item = await servicioEmpresa.subirArchivoItemSolicitud(
      usuario,
      itemId,
      archivo,
      obtenerIpSolicitudEmpresa(request),
    );

    return NextResponse.json(
      { ok: true, item },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorEmpresa(error);
  }
}
