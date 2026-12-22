import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { ErrorCumplimiento, TAMANO_MAXIMO_EVIDENCIA_BYTES } from "@/lib/cumplimiento";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CUMPLIMIENTO,
  obtenerIpSolicitudCumplimiento,
  responderErrorCumplimiento,
  servicioCumplimiento,
} from "@/server/cumplimiento";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function extraerArchivoFormulario(
  formData: FormData,
  campo: string,
  etiqueta: string,
): Promise<{ nombreArchivo: string; mimeType: string; contenido: Buffer }> {
  const entrada = formData.get(campo);
  if (!entrada || typeof entrada === "string") {
    throw new ErrorCumplimiento(
      `Adjunta el archivo de ${etiqueta}.`,
      "ARCHIVO_INVALIDO",
      400,
      campo,
    );
  }
  if (entrada.size === 0) {
    throw new ErrorCumplimiento(
      `El archivo de ${etiqueta} está vacío.`,
      "ARCHIVO_INVALIDO",
      400,
      campo,
    );
  }
  if (entrada.size > TAMANO_MAXIMO_EVIDENCIA_BYTES) {
    throw new ErrorCumplimiento(
      `El archivo de ${etiqueta} supera el límite máximo de 5 MB.`,
      "ARCHIVO_INVALIDO",
      400,
      campo,
    );
  }
  const bytes = Buffer.from(await entrada.arrayBuffer());
  return {
    nombreArchivo: entrada.name || `${campo}.bin`,
    mimeType: entrada.type || "application/octet-stream",
    contenido: bytes,
  };
}

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para consultar esta sección." },
        { status: 403, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    const estado = await servicioCumplimiento.obtenerEstadoIdentidadInversionista(usuario);
    return NextResponse.json(
      { ok: true, datos: estado },
      { status: 200, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
    );
  } catch (error) {
    return responderErrorCumplimiento(error);
  }
}

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para enviar evidencias de identidad." },
        { status: 403, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Envía las evidencias usando un formulario multipart válido." },
        { status: 400, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    const [dniAnverso, dniReverso, selfiePruebaVida] = await Promise.all([
      extraerArchivoFormulario(formData, "dniAnverso", "DNI anverso"),
      extraerArchivoFormulario(formData, "dniReverso", "DNI reverso"),
      extraerArchivoFormulario(formData, "selfiePruebaVida", "selfie con prueba de vida"),
    ]);

    const estado = await servicioCumplimiento.enviarVerificacionIdentidad({
      actor: usuario,
      dniAnverso,
      dniReverso,
      selfiePruebaVida,
      ipAddress: obtenerIpSolicitudCumplimiento(request),
    });

    return NextResponse.json(
      { ok: true, datos: estado },
      { status: 200, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
    );
  } catch (error) {
    return responderErrorCumplimiento(error);
  }
}
