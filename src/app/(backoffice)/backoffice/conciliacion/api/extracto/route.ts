import { NextResponse } from "next/server";
import { MAX_TAMANO_EXTRACTO_BYTES } from "@/integrations/banco";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CONCILIACION,
  obtenerIpSolicitudConciliacion,
  responderErrorConciliacion,
  servicioConciliacion,
} from "@/server/conciliacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > MAX_TAMANO_EXTRACTO_BYTES + 256 * 1024) {
      return NextResponse.json(
        { error: "El archivo supera el tamaño máximo permitido de 5 MB." },
        { status: 413, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    const formData = await request.formData();
    const cuentaIdCrudo = formData.get("cuentaId");
    const archivo = formData.get("archivo");

    if (typeof cuentaIdCrudo !== "string" || !cuentaIdCrudo.trim()) {
      return NextResponse.json(
        { error: "Selecciona una cuenta bancaria destino." },
        { status: 400, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    if (!(archivo instanceof File)) {
      return NextResponse.json(
        { error: "Adjunta un extracto Interbank en formato .csv o .xlsx." },
        { status: 400, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    if (archivo.size === 0) {
      return NextResponse.json(
        { error: "El archivo adjunto está vacío." },
        { status: 400, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    if (archivo.size > MAX_TAMANO_EXTRACTO_BYTES) {
      return NextResponse.json(
        { error: "El archivo supera el tamaño máximo permitido de 5 MB." },
        { status: 413, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    const buffer = Buffer.from(await archivo.arrayBuffer());
    const resultado = await servicioConciliacion.cargarExtractoCuenta(usuario, {
      cuentaId: cuentaIdCrudo,
      nombreArchivo: archivo.name,
      mimeType: archivo.type || null,
      buffer,
      ipAddress: obtenerIpSolicitudConciliacion(request),
    });

    return NextResponse.json(
      { ok: true, datos: resultado },
      { status: 200, headers: CABECERAS_PRIVADAS_CONCILIACION },
    );
  } catch (error) {
    return responderErrorConciliacion(error);
  }
}
