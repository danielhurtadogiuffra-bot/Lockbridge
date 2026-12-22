import {
  type DatosDecisionCumplimientoValidados,
  type DatosEvaluacionPlaftValidados,
  type DecisionCumplimiento,
  ErrorCumplimiento,
  type NivelRiesgoPlaft,
  type ResultadoListasControl,
  type TipoEvidenciaIdentidad,
} from "./types";

export const TAMANO_MAXIMO_EVIDENCIA_BYTES = 5 * 1024 * 1024; // 5 MB

export const MIME_IMAGEN_EVIDENCIA = ["image/jpeg", "image/png", "image/webp"] as const;
export const MIME_DOCUMENTO_EVIDENCIA = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

const EXTENSION_POR_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const MIME_POR_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const PATRON_CARACTER_CONTROL = /[\x00-\x1f\x7f]/;
const PATRON_UNIDAD_WINDOWS = /^[a-zA-Z]:/;
const MAX_NOMBRE_ARCHIVO = 120;
const MAX_TEXTO_INTERNO = 1500;
const MAX_OBSERVACION_PUBLICA = 600;

const CONJUNTO_LISTAS = new Set<string>([
  "SIN_COINCIDENCIAS",
  "COINCIDENCIA_EN_REVISION",
  "COINCIDENCIA_CONFIRMADA",
]);
const CONJUNTO_RIESGO = new Set<string>(["BAJO", "MEDIO", "ALTO"]);
const CONJUNTO_DECISION_FINAL = new Set<string>(["APROBADO", "OBSERVADO", "RECHAZADO"]);

function detectarFirmaMagica(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

export function esMimePermitidoParaTipo(mimeType: string, tipo: TipoEvidenciaIdentidad): boolean {
  const normalizado = mimeType.trim().toLowerCase();
  if (tipo === "SELFIE_PRUEBA_VIDA") {
    return (MIME_IMAGEN_EVIDENCIA as readonly string[]).includes(normalizado);
  }
  return (MIME_DOCUMENTO_EVIDENCIA as readonly string[]).includes(normalizado);
}

export function obtenerExtensionSeguraPorMime(mimeType: string): string {
  const ext = EXTENSION_POR_MIME[mimeType.trim().toLowerCase()];
  if (!ext) {
    throw new ErrorCumplimiento(
      "Formato de archivo no permitido para evidencia de identidad.",
      "ARCHIVO_INVALIDO",
      400,
    );
  }
  return ext;
}

export function sanitizarNombreArchivoEvidencia(nombreCrudo: string, mimeType: string): string {
  const sinRuta = nombreCrudo.replace(/\\/g, "/").split("/").pop() ?? "";
  const limpio = sinRuta
    .replace(PATRON_CARACTER_CONTROL, "")
    .replace(/\.\.+/g, ".")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^_+|_+$/g, "")
    .trim();

  const extensionEsperada = obtenerExtensionSeguraPorMime(mimeType);
  if (!limpio) {
    return `evidencia.${extensionEsperada}`;
  }

  const ultimoPunto = limpio.lastIndexOf(".");
  const base = ultimoPunto > 0 ? limpio.slice(0, ultimoPunto) : limpio;
  const extOriginal = ultimoPunto > 0 ? limpio.slice(ultimoPunto).toLowerCase() : "";
  const mimePorExt = MIME_POR_EXTENSION[extOriginal];
  const extFinal =
    mimePorExt === mimeType.toLowerCase() && extOriginal ? extOriginal.slice(1) : extensionEsperada;

  const baseRecortada = base.slice(0, Math.max(1, MAX_NOMBRE_ARCHIVO - extFinal.length - 1));
  return `${baseRecortada}.${extFinal}`;
}

export function validarClaveRutaEvidencia(clave: string): string {
  if (typeof clave !== "string" || clave.trim().length === 0) {
    throw new ErrorCumplimiento("La ruta de la evidencia es obligatoria.", "ARCHIVO_INVALIDO", 400);
  }
  if (PATRON_CARACTER_CONTROL.test(clave)) {
    throw new ErrorCumplimiento(
      "La ruta de la evidencia contiene caracteres no permitidos.",
      "ARCHIVO_INVALIDO",
      400,
    );
  }
  if (clave.includes("\\") || clave.startsWith("/") || PATRON_UNIDAD_WINDOWS.test(clave)) {
    throw new ErrorCumplimiento(
      "La ruta de la evidencia debe ser relativa y segura.",
      "ARCHIVO_INVALIDO",
      400,
    );
  }
  const segmentos = clave.split("/");
  if (segmentos.length < 2 || segmentos[0] !== "identidad") {
    throw new ErrorCumplimiento(
      "La evidencia debe almacenarse dentro del espacio privado de identidad.",
      "ARCHIVO_INVALIDO",
      400,
    );
  }
  for (const segmento of segmentos) {
    if (!segmento || segmento === "." || segmento === "..") {
      throw new ErrorCumplimiento(
        "La ruta de la evidencia contiene segmentos no permitidos.",
        "ARCHIVO_INVALIDO",
        400,
      );
    }
  }
  return segmentos.join("/");
}

export interface EvidenciaValidada {
  tipo: TipoEvidenciaIdentidad;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  contenido: Buffer;
}

export function validarArchivoEvidencia(entrada: {
  tipo: TipoEvidenciaIdentidad;
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}): EvidenciaValidada {
  const { tipo, contenido } = entrada;
  const etiquetaCampo =
    tipo === "DNI_ANVERSO"
      ? "dniAnverso"
      : tipo === "DNI_REVERSO"
        ? "dniReverso"
        : "selfiePruebaVida";
  const etiquetaHumana =
    tipo === "DNI_ANVERSO"
      ? "DNI anverso"
      : tipo === "DNI_REVERSO"
        ? "DNI reverso"
        : "selfie con prueba de vida";

  if (!contenido || contenido.byteLength === 0) {
    throw new ErrorCumplimiento(
      `Adjunta el archivo de ${etiquetaHumana}.`,
      "ARCHIVO_INVALIDO",
      400,
      etiquetaCampo,
    );
  }

  if (contenido.byteLength > TAMANO_MAXIMO_EVIDENCIA_BYTES) {
    throw new ErrorCumplimiento(
      `El archivo de ${etiquetaHumana} supera el límite máximo de 5 MB.`,
      "ARCHIVO_INVALIDO",
      400,
      etiquetaCampo,
    );
  }

  const mimeDeclarado = (entrada.mimeType || "").trim().toLowerCase();
  const extOriginal = (() => {
    const base = entrada.nombreArchivo.replace(/\\/g, "/").split("/").pop() ?? "";
    const idx = base.lastIndexOf(".");
    return idx >= 0 ? base.slice(idx).toLowerCase() : "";
  })();
  const mimeInferidoPorExt = MIME_POR_EXTENSION[extOriginal] ?? "";
  const mimeCandidato =
    mimeDeclarado && mimeDeclarado !== "application/octet-stream"
      ? mimeDeclarado
      : mimeInferidoPorExt;

  if (!esMimePermitidoParaTipo(mimeCandidato, tipo)) {
    const formatos = tipo === "SELFIE_PRUEBA_VIDA" ? "JPG, PNG o WEBP" : "JPG, PNG, WEBP o PDF";
    throw new ErrorCumplimiento(
      `El archivo de ${etiquetaHumana} debe estar en formato ${formatos}.`,
      "ARCHIVO_INVALIDO",
      400,
      etiquetaCampo,
    );
  }

  const firmaDetectada = detectarFirmaMagica(contenido);
  if (!firmaDetectada || firmaDetectada !== mimeCandidato) {
    throw new ErrorCumplimiento(
      `El contenido real del archivo de ${etiquetaHumana} no coincide con un formato permitido.`,
      "ARCHIVO_INVALIDO",
      400,
      etiquetaCampo,
    );
  }

  if (
    extOriginal &&
    MIME_POR_EXTENSION[extOriginal] &&
    MIME_POR_EXTENSION[extOriginal] !== firmaDetectada
  ) {
    throw new ErrorCumplimiento(
      `La extensión del archivo de ${etiquetaHumana} no coincide con su formato real.`,
      "ARCHIVO_INVALIDO",
      400,
      etiquetaCampo,
    );
  }

  return {
    tipo,
    nombreArchivo: sanitizarNombreArchivoEvidencia(entrada.nombreArchivo, firmaDetectada),
    mimeType: firmaDetectada,
    tamanoBytes: contenido.byteLength,
    contenido,
  };
}

function limpiarTextoOpcional(valor: unknown, maxLen: number, campo: string): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorCumplimiento("El texto ingresado no es válido.", "VALIDACION", 400, campo);
  }
  const limpio = valor.trim();
  if (!limpio) {
    return null;
  }
  if (limpio.length > maxLen) {
    throw new ErrorCumplimiento(
      `El campo ${campo} supera el máximo de ${maxLen} caracteres.`,
      "VALIDACION",
      400,
      campo,
    );
  }
  return limpio;
}

export function validarEvaluacionPlaft(payload: unknown): DatosEvaluacionPlaftValidados {
  if (!payload || typeof payload !== "object") {
    throw new ErrorCumplimiento(
      "Los datos de evaluación de cumplimiento no son válidos.",
      "VALIDACION",
      400,
    );
  }
  const obj = payload as Record<string, unknown>;
  const listasRaw = String(obj.listasControlResultado ?? "")
    .trim()
    .toUpperCase();
  if (!CONJUNTO_LISTAS.has(listasRaw)) {
    throw new ErrorCumplimiento(
      "Selecciona un resultado válido para listas de control.",
      "VALIDACION",
      400,
      "listasControlResultado",
    );
  }

  const riesgoRaw = String(obj.nivelRiesgo ?? "")
    .trim()
    .toUpperCase();
  if (!CONJUNTO_RIESGO.has(riesgoRaw)) {
    throw new ErrorCumplimiento(
      "Selecciona un nivel de riesgo válido.",
      "VALIDACION",
      400,
      "nivelRiesgo",
    );
  }

  if (typeof obj.esPepVerificado !== "boolean") {
    throw new ErrorCumplimiento(
      "Indica si se confirmó la condición PEP.",
      "VALIDACION",
      400,
      "esPepVerificado",
    );
  }

  return {
    listasControlResultado: listasRaw as ResultadoListasControl,
    listasControlDetalle: limpiarTextoOpcional(
      obj.listasControlDetalle,
      MAX_TEXTO_INTERNO,
      "listasControlDetalle",
    ),
    esPepVerificado: obj.esPepVerificado,
    pepDetalleInterno: limpiarTextoOpcional(
      obj.pepDetalleInterno,
      MAX_TEXTO_INTERNO,
      "pepDetalleInterno",
    ),
    nivelRiesgo: riesgoRaw as NivelRiesgoPlaft,
    notasInternas: limpiarTextoOpcional(obj.notasInternas, MAX_TEXTO_INTERNO, "notasInternas"),
    observacionPublica: limpiarTextoOpcional(
      obj.observacionPublica,
      MAX_OBSERVACION_PUBLICA,
      "observacionPublica",
    ),
  };
}

export function validarDecisionCumplimiento(payload: unknown): DatosDecisionCumplimientoValidados {
  if (!payload || typeof payload !== "object") {
    throw new ErrorCumplimiento("Los datos de la decisión no son válidos.", "VALIDACION", 400);
  }
  const obj = payload as Record<string, unknown>;
  const decisionRaw = String(obj.decision ?? "")
    .trim()
    .toUpperCase();
  if (!CONJUNTO_DECISION_FINAL.has(decisionRaw)) {
    throw new ErrorCumplimiento(
      "Selecciona una decisión válida: Aprobado, Observado o Rechazado.",
      "VALIDACION",
      400,
      "decision",
    );
  }

  const decision = decisionRaw as Exclude<DecisionCumplimiento, "PENDIENTE">;
  const observacionPublica = limpiarTextoOpcional(
    obj.observacionPublica,
    MAX_OBSERVACION_PUBLICA,
    "observacionPublica",
  );
  const notasInternas = limpiarTextoOpcional(obj.notasInternas, MAX_TEXTO_INTERNO, "notasInternas");

  if ((decision === "OBSERVADO" || decision === "RECHAZADO") && !observacionPublica) {
    throw new ErrorCumplimiento(
      "Ingresa una observación breve y sobria visible para el inversionista.",
      "VALIDACION",
      400,
      "observacionPublica",
    );
  }

  const incluyeEvaluacion =
    obj.listasControlResultado !== undefined ||
    obj.nivelRiesgo !== undefined ||
    obj.esPepVerificado !== undefined;

  return {
    decision,
    observacionPublica: decision === "APROBADO" ? null : observacionPublica,
    notasInternas,
    ...(incluyeEvaluacion ? { evaluacionPlaft: validarEvaluacionPlaft(obj) } : {}),
  };
}

export function construirContentDispositionEvidencia(
  nombreArchivo: string,
  mimeType: string,
  modoVista: boolean,
): string {
  const limpio = sanitizarNombreArchivoEvidencia(nombreArchivo, mimeType).replace(/"/g, "");
  const inlinePermitido = modoVista && mimeType.toLowerCase().startsWith("image/");
  const disposicion = inlinePermitido ? "inline" : "attachment";
  return `${disposicion}; filename="${limpio}"`;
}
