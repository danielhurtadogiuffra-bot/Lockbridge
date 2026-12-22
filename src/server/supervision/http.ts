import { NextResponse } from "next/server";
import {
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
} from "../../integrations/almacenamiento";
import { ErrorSupervision } from "../../lib/supervision";
import { ErrorDocumento } from "../documentos";

export function obtenerIpSolicitudSupervision(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorSupervision(error: unknown): NextResponse {
  if (error instanceof ErrorSupervision) {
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
  if (error instanceof ErrorArchivoNoEncontrado) {
    return NextResponse.json(
      { error: "El archivo solicitado no está disponible en el almacenamiento." },
      { status: 404 },
    );
  }
  if (error instanceof ErrorClaveAlmacenamientoInvalida) {
    return NextResponse.json({ error: "La ruta del archivo no es válida." }, { status: 400 });
  }
  console.error("[Supervision] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud de supervisión. Intenta nuevamente." },
    { status: 500 },
  );
}

export async function leerArchivoReporteOpcional(formData: FormData): Promise<{
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
} | null> {
  const campo = formData.get("archivo");
  if (campo === null || campo === "") {
    return null;
  }
  if (!(campo instanceof File)) {
    throw new ErrorSupervision(
      "Adjunta un archivo válido (PDF, XLSX, CSV, TXT, PNG o JPG).",
      "ARCHIVO_INVALIDO",
      400,
    );
  }
  if (campo.size === 0 && !campo.name) {
    return null;
  }
  const arrayBuffer = await campo.arrayBuffer();
  return {
    nombreArchivo: campo.name,
    mimeType: campo.type,
    contenido: Buffer.from(arrayBuffer),
  };
}
