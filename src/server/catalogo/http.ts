import { NextResponse } from "next/server";
import {
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
} from "../../integrations/almacenamiento";
import { construirContentDisposition, esArchivoHtml } from "../documentos/validacion";
import { ErrorCatalogo, type ResultadoDescargaDocumentoCatalogo } from "./types";

export function obtenerIpSolicitudCatalogo(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) {
      return primera;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export function responderErrorCatalogo(error: unknown): NextResponse {
  if (error instanceof ErrorCatalogo) {
    return NextResponse.json(
      { error: error.message, codigo: error.codigo },
      { status: error.statusHttp },
    );
  }

  if (error instanceof ErrorArchivoNoEncontrado) {
    return NextResponse.json(
      { error: "El documento solicitado no está disponible en el almacenamiento." },
      { status: 404 },
    );
  }

  if (error instanceof ErrorClaveAlmacenamientoInvalida) {
    return NextResponse.json({ error: "La ruta del documento no es válida." }, { status: 400 });
  }

  console.error("[Catalogo] Error inesperado:", error);
  return NextResponse.json(
    { error: "No se pudo procesar la solicitud. Intenta nuevamente." },
    { status: 500 },
  );
}

export function responderDescargaDocumentoCatalogo(
  resultado: ResultadoDescargaDocumentoCatalogo,
): NextResponse {
  const body = new Uint8Array(resultado.bytes);
  const headers: Record<string, string> = {
    "Content-Type": resultado.mimeType,
    "Content-Disposition": construirContentDisposition(resultado.nombreArchivo),
    "Content-Length": String(resultado.bytes.byteLength),
    "X-Content-Type-Options": "nosniff",
    "X-Document-SHA256": resultado.hashSha256,
    "Cache-Control": "private, no-store",
  };
  if (esArchivoHtml(resultado.mimeType, resultado.nombreArchivo)) {
    headers["Content-Security-Policy"] = "sandbox";
  }
  return new NextResponse(body, {
    status: 200,
    headers,
  });
}
