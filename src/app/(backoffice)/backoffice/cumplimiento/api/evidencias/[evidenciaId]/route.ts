import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { construirContentDispositionEvidencia } from "@/lib/cumplimiento";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CUMPLIMIENTO,
  obtenerIpSolicitudCumplimiento,
  responderErrorCumplimiento,
  servicioCumplimiento,
} from "@/server/cumplimiento";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ evidenciaId: string }> }) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        { error: "Solo Administración y Backoffice pueden acceder a las evidencias de identidad." },
        { status: 403, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    const { evidenciaId } = await context.params;
    const url = new URL(request.url);
    const modoVista = url.searchParams.get("modo") === "vista";

    const resultado = await servicioCumplimiento.descargarEvidencia({
      actor: usuario,
      evidenciaId,
      modoVista,
      ipAddress: obtenerIpSolicitudCumplimiento(request),
    });

    const contentDisposition = construirContentDispositionEvidencia(
      resultado.nombreArchivo,
      resultado.mimeType,
      modoVista && resultado.inlinePermitido,
    );

    return new NextResponse(new Uint8Array(resultado.buffer), {
      status: 200,
      headers: {
        ...CABECERAS_PRIVADAS_CUMPLIMIENTO,
        "Content-Type": resultado.mimeType,
        "Content-Length": String(resultado.buffer.byteLength),
        "Content-Disposition": contentDisposition,
      },
    });
  } catch (error) {
    return responderErrorCumplimiento(error);
  }
}
