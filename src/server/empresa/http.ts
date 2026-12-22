import { NextResponse } from "next/server";
import {
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
} from "../../integrations/almacenamiento";
import { ErrorDocumento } from "../documentos";
import { ErrorEmpresa } from "./types";

export function obtenerIpSolicitudEmpresa(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorEmpresa(error: unknown): NextResponse {
  if (error instanceof ErrorEmpresa) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof ErrorDocumento) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof ErrorArchivoNoEncontrado) {
    return NextResponse.json(
      { error: "El archivo solicitado no está disponible en este momento." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof ErrorClaveAlmacenamientoInvalida) {
    return NextResponse.json(
      { error: "La ruta del archivo no es válida." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("[Empresa] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

export async function leerArchivoMultipartEmpresa(formData: FormData): Promise<{
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}> {
  const campo = formData.get("archivo");
  if (!campo || !(campo instanceof File)) {
    throw new ErrorEmpresa("Adjunta un archivo válido para continuar.", "ARCHIVO_REQUERIDO", 400);
  }
  const arrayBuffer = await campo.arrayBuffer();
  return {
    nombreArchivo: campo.name,
    mimeType: campo.type,
    contenido: Buffer.from(arrayBuffer),
  };
}
