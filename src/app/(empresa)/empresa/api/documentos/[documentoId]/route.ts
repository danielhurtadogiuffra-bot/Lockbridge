import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { construirContentDisposition } from "@/server/documentos/validacion";
import {
  obtenerIpSolicitudEmpresa,
  responderErrorEmpresa,
  servicioEmpresa,
} from "@/server/empresa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ documentoId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { documentoId } = await context.params;

    const resultado = await servicioEmpresa.descargarDocumentoPropio(
      usuario,
      documentoId,
      obtenerIpSolicitudEmpresa(request),
    );

    return new NextResponse(new Uint8Array(resultado.bytes), {
      status: 200,
      headers: {
        "Content-Type": resultado.mimeType,
        "Content-Length": String(resultado.bytes.byteLength),
        "Content-Disposition": construirContentDisposition(resultado.nombreArchivo),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        Pragma: "no-cache",
        "X-Content-SHA256": resultado.hashSha256,
      },
    });
  } catch (error) {
    return responderErrorEmpresa(error);
  }
}
