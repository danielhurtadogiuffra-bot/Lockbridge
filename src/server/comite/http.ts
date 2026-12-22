import { NextResponse } from "next/server";
import {
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
} from "../../integrations/almacenamiento";
import { ErrorComite } from "../../lib/comite";
import { ErrorDocumento } from "../documentos";

export function obtenerIpSolicitudComite(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorComite(error: unknown): NextResponse {
  if (error instanceof ErrorComite) {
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
  console.error("[Comite] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud del comité. Intenta nuevamente." },
    { status: 500 },
  );
}

export async function leerPresentacionMultipart(formData: FormData): Promise<{
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
  notas: string | null;
}> {
  const campo = formData.get("archivo");
  if (!campo || !(campo instanceof File)) {
    throw new ErrorComite(
      "Adjunta un archivo de presentación válido (PPTX, PPT, PDF o HTML).",
      "ARCHIVO_REQUERIDO",
      400,
    );
  }
  const notasRaw = formData.get("notas");
  const notas = typeof notasRaw === "string" ? notasRaw : null;
  const arrayBuffer = await campo.arrayBuffer();
  return {
    nombreArchivo: campo.name,
    mimeType: campo.type,
    contenido: Buffer.from(arrayBuffer),
    notas,
  };
}
