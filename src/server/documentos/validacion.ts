import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { ErrorValidacionDocumento, TIPOS_DOCUMENTO, type TipoDocumentoCodigo } from "./types";

export const TAMANO_MAXIMO_BYTES = 20 * 1024 * 1024;

export const MIME_POR_EXTENSION: Record<string, readonly string[]> = {
  ".pdf": ["application/pdf"],
  ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ".csv": ["text/csv"],
  ".txt": ["text/plain"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
};

export const TIPOS_MIME_PERMITIDOS = new Set<string>([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
  "image/png",
  "image/jpeg",
]);

export const ACEPTAR_ARCHIVOS_INPUT =
  ".pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain,image/png,image/jpeg";

export const MIME_PRESENTACION_COMITE_POR_EXTENSION: Record<string, readonly string[]> = {
  ".pdf": ["application/pdf"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ".ppt": ["application/vnd.ms-powerpoint"],
  ".html": ["text/html"],
};

export const TIPOS_MIME_PRESENTACION_COMITE = new Set<string>([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
  "text/html",
]);

export const ACEPTAR_PRESENTACION_COMITE_INPUT =
  ".pptx,.ppt,.pdf,.html,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,application/pdf,text/html";

const CONJUNTO_TIPOS_DOCUMENTO = new Set<string>(TIPOS_DOCUMENTO);
const PATRON_SEGMENTO_SEGURO = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const PATRON_CONTROL = /[\x00-\x1f\x7f]/g;
const PATRON_FECHA_SOLA = /^\d{4}-\d{2}-\d{2}$/;

export function esTipoDocumento(valor: unknown): valor is TipoDocumentoCodigo {
  return typeof valor === "string" && CONJUNTO_TIPOS_DOCUMENTO.has(valor);
}

export function calcularSha256(contenido: Buffer | Uint8Array): string {
  const hash = createHash("sha256");
  hash.update(contenido);
  return hash.digest("hex");
}

export function sanitizarNombreArchivo(nombreCrudo: string): string {
  const soloNombre = nombreCrudo.replace(/\\/g, "/").split("/").pop() ?? "documento";
  const sinControl = soloNombre.replace(PATRON_CONTROL, "").replace(/["';]/g, "").trim();

  if (!sinControl) {
    return "documento";
  }

  const normalizado = sinControl.normalize("NFC").replace(/\s+/g, " ");
  const extensionOriginal = path.extname(normalizado).toLowerCase();
  const baseOriginal = path.basename(normalizado, path.extname(normalizado));
  const baseSegura = baseOriginal.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ._ -]/g, "_").trim();
  const extensionSegura = extensionOriginal.replace(/[^a-z0-9.]/g, "");

  const baseFinal = (baseSegura || "documento").slice(0, Math.max(1, 120 - extensionSegura.length));
  return `${baseFinal}${extensionSegura}`.replace(/\.+$/, "") || "documento";
}

export function construirContentDisposition(nombreArchivo: string): string {
  const limpio = sanitizarNombreArchivo(nombreArchivo);
  const asciiFallback =
    limpio
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._ -]/g, "_")
      .trim() || "documento";

  const codificado = encodeURIComponent(limpio).replace(
    /['()*]/g,
    (caracter) => `%${caracter.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${codificado}`;
}

export function validarArchivoDocumento(entrada: {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer | Uint8Array;
}): {
  nombreArchivo: string;
  mimeType: string;
  extension: string;
  buffer: Buffer;
  tamanoBytes: number;
} {
  const buffer = Buffer.isBuffer(entrada.contenido)
    ? entrada.contenido
    : Buffer.from(entrada.contenido);

  if (buffer.byteLength === 0) {
    throw new ErrorValidacionDocumento(
      "El archivo está vacío. Selecciona un archivo con contenido.",
    );
  }

  if (buffer.byteLength > TAMANO_MAXIMO_BYTES) {
    throw new ErrorValidacionDocumento(
      "El archivo supera el tamaño máximo permitido de 20 MB.",
      413,
    );
  }

  const nombreArchivo = sanitizarNombreArchivo(entrada.nombreArchivo);
  const extension = path.extname(nombreArchivo).toLowerCase();
  const mimesPorExtension = MIME_POR_EXTENSION[extension];

  if (!mimesPorExtension) {
    throw new ErrorValidacionDocumento(
      "Tipo de archivo no permitido. Formatos admitidos: PDF, XLSX, CSV, TXT, PNG y JPG.",
      415,
    );
  }

  const mimeNormalizado = entrada.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!TIPOS_MIME_PERMITIDOS.has(mimeNormalizado) || !mimesPorExtension.includes(mimeNormalizado)) {
    throw new ErrorValidacionDocumento(
      "El tipo MIME del archivo no coincide con una extensión permitida (PDF, XLSX, CSV, TXT, PNG o JPG).",
      415,
    );
  }

  return {
    nombreArchivo,
    mimeType: mimeNormalizado,
    extension,
    buffer,
    tamanoBytes: buffer.byteLength,
  };
}

export function esArchivoHtml(mimeType: string, nombreArchivo = ""): boolean {
  const mimeNormalizado = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  const nombreNormalizado = nombreArchivo.trim().toLowerCase();
  return (
    mimeNormalizado === "text/html" ||
    mimeNormalizado === "application/xhtml+xml" ||
    nombreNormalizado.endsWith(".html") ||
    nombreNormalizado.endsWith(".htm")
  );
}

/**
 * Valida archivos exclusivos de presentaciones a comité de inversiones (PPTX, PPT, PDF o HTML).
 * No amplía los formatos permitidos para documentos generales del fondo.
 */
export function validarArchivoPresentacionComite(entrada: {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer | Uint8Array;
}): {
  nombreArchivo: string;
  mimeType: string;
  extension: string;
  buffer: Buffer;
  tamanoBytes: number;
} {
  const buffer = Buffer.isBuffer(entrada.contenido)
    ? entrada.contenido
    : Buffer.from(entrada.contenido);

  if (buffer.byteLength === 0) {
    throw new ErrorValidacionDocumento(
      "El archivo está vacío. Selecciona una presentación con contenido.",
    );
  }

  if (buffer.byteLength > TAMANO_MAXIMO_BYTES) {
    throw new ErrorValidacionDocumento(
      "La presentación supera el tamaño máximo permitido de 20 MB.",
      413,
    );
  }

  const nombreArchivo = sanitizarNombreArchivo(entrada.nombreArchivo);
  const extension = path.extname(nombreArchivo).toLowerCase();
  const mimesPorExtension = MIME_PRESENTACION_COMITE_POR_EXTENSION[extension];

  if (!mimesPorExtension) {
    throw new ErrorValidacionDocumento(
      "Formato de presentación no permitido. Formatos admitidos: PPTX, PPT, PDF y HTML.",
      415,
    );
  }

  const mimeNormalizado = entrada.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    !TIPOS_MIME_PRESENTACION_COMITE.has(mimeNormalizado) ||
    !mimesPorExtension.includes(mimeNormalizado)
  ) {
    throw new ErrorValidacionDocumento(
      "El tipo MIME no coincide con una extensión válida para presentación de comité (PPTX, PPT, PDF o HTML).",
      415,
    );
  }

  return {
    nombreArchivo,
    mimeType: mimeNormalizado,
    extension,
    buffer,
    tamanoBytes: buffer.byteLength,
  };
}

export function validarNombreDocumento(nombre: string): string {
  const limpio = nombre.replace(PATRON_CONTROL, "").trim();
  if (limpio.length < 2 || limpio.length > 160) {
    throw new ErrorValidacionDocumento(
      "El nombre del documento debe tener entre 2 y 160 caracteres.",
    );
  }
  return limpio;
}

export function validarSegmentoClave(valor: string, campo: string): string {
  const limpio = valor.trim();
  if (!PATRON_SEGMENTO_SEGURO.test(limpio)) {
    throw new ErrorValidacionDocumento(`El identificador de ${campo} no tiene un formato válido.`);
  }
  return limpio;
}

function generarSlug(texto: string): string {
  const slug = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "doc";
}

export function normalizarCodigoDocumento(codigoCrudo: string | undefined, nombre: string): string {
  const trimmed = codigoCrudo?.trim();
  if (trimmed) {
    const slug = trimmed
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^[-_]+|[-_]+$/g, "")
      .slice(0, 80);
    if (!PATRON_SEGMENTO_SEGURO.test(slug)) {
      throw new ErrorValidacionDocumento(
        "El código del documento debe usar letras, números, guiones o guiones bajos.",
      );
    }
    return slug;
  }

  const base = generarSlug(nombre);
  const sufijo = randomBytes(3).toString("hex");
  return `${base}-${sufijo}`.slice(0, 80);
}

export function parsearFechaFiltro(
  valor: string | Date | undefined,
  finDeDia: boolean,
): Date | undefined {
  if (!valor) {
    return undefined;
  }

  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      throw new ErrorValidacionDocumento("El rango de fechas indicado no es válido.");
    }
    return valor;
  }

  const limpio = valor.trim();
  if (!limpio) {
    return undefined;
  }

  const fecha = PATRON_FECHA_SOLA.test(limpio)
    ? new Date(`${limpio}${finDeDia ? "T23:59:59.999-05:00" : "T00:00:00.000-05:00"}`)
    : new Date(limpio);

  if (Number.isNaN(fecha.getTime())) {
    throw new ErrorValidacionDocumento("El rango de fechas indicado no es válido.");
  }

  return fecha;
}
