import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { construirContentDispositionSuscripcion } from "@/lib/suscripcion";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_SUSCRIPCION,
  obtenerIpSolicitudSuscripcion,
  responderErrorSuscripcion,
  servicioSuscripcion,
} from "@/server/suscripcion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ documentoId: string }> }) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        {
          error:
            "Solo Administración y Backoffice pueden descargar estos documentos desde este portal.",
        },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const { documentoId } = await context.params;
    const resultado = await servicioSuscripcion.descargarDocumentoFirmado(usuario, documentoId, {
      ipAddress: obtenerIpSolicitudSuscripcion(request),
    });

    return new NextResponse(new Uint8Array(resultado.buffer), {
      status: 200,
      headers: {
        ...CABECERAS_PRIVADAS_SUSCRIPCION,
        "Content-Type": resultado.mimeType,
        "Content-Length": String(resultado.buffer.byteLength),
        "Content-Disposition": construirContentDispositionSuscripcion(resultado.nombreArchivo),
      },
    });
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}
