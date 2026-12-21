import { NextResponse } from "next/server";
import { ErrorOriginacion } from "../../lib/originacion";
import { ErrorDocumento } from "../documentos";

export function obtenerIpSolicitud(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorOriginacion(error: unknown): NextResponse {
  if (error instanceof ErrorOriginacion) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp },
    );
  }
  if (error instanceof ErrorDocumento) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp },
    );
  }
  console.error("[Originacion] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500 },
  );
}

export async function leerArchivoMultipart(formData: FormData): Promise<{
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}> {
  const campo = formData.get("archivo");
  if (!campo || !(campo instanceof File)) {
    throw new ErrorOriginacion(
      "Adjunta un archivo válido para continuar.",
      "ARCHIVO_REQUERIDO",
      400,
    );
  }
  const arrayBuffer = await campo.arrayBuffer();
  return {
    nombreArchivo: campo.name,
    mimeType: campo.type,
    contenido: Buffer.from(arrayBuffer),
  };
}
