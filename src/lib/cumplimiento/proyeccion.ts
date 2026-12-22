import { ETIQUETA_ESTADO_ALTA } from "../registro/catalogos";
import type { EstadoAlta } from "../registro/types";
import {
  ETIQUETA_ESTADO_IDENTIDAD_PUBLICO,
  ETIQUETA_ESTADO_REVISION_PUBLICO,
  ETIQUETA_TIPO_EVIDENCIA,
  TIPOS_EVIDENCIA_ORDENADOS,
} from "./catalogos";
import type {
  DecisionCumplimiento,
  EstadoIdentidadInversionistaDTO,
  EstadoIdentidadPublico,
  EstadoRevisionPublico,
  ResultadoIdentidad,
  TipoEvidenciaIdentidad,
} from "./types";

export function enmascararDocumentoIdentidad(numero: string | null | undefined): string {
  const limpio = (numero ?? "").replace(/\s+/g, "");
  if (!limpio) {
    return "—";
  }
  if (limpio.length <= 4) {
    return "••••";
  }
  return `••••${limpio.slice(-4)}`;
}

export function puedeTransicionarDecision(
  actual: DecisionCumplimiento,
  nueva: Exclude<DecisionCumplimiento, "PENDIENTE">,
): boolean {
  if (actual === "APROBADO") {
    return false;
  }
  if (actual === "RECHAZADO") {
    return false;
  }
  if (actual === "PENDIENTE") {
    return nueva === "APROBADO" || nueva === "OBSERVADO" || nueva === "RECHAZADO";
  }
  if (actual === "OBSERVADO") {
    return nueva === "APROBADO" || nueva === "OBSERVADO" || nueva === "RECHAZADO";
  }
  return false;
}

export function mapearResultadoAEstadoPublico(
  resultado: ResultadoIdentidad | null,
): EstadoIdentidadPublico {
  if (!resultado) {
    return "NO_INICIADA";
  }
  switch (resultado) {
    case "VERIFICADA":
      return "VERIFICADA";
    case "PENDIENTE":
      return "EN_VERIFICACION";
    case "OBSERVADA":
    case "RECHAZADA":
      return "REQUIERE_NUEVA_CARGA";
  }
}

export function mapearDecisionAEstadoPublico(
  decision: DecisionCumplimiento | null,
): EstadoRevisionPublico {
  if (!decision) {
    return "NO_INICIADA";
  }
  switch (decision) {
    case "PENDIENTE":
      return "EN_REVISION";
    case "OBSERVADO":
      return "OBSERVADA";
    case "APROBADO":
      return "APROBADA";
    case "RECHAZADO":
      return "RECHAZADA";
  }
}

/**
 * Construye exclusivamente la proyección pública segura para el inversionista.
 * Ningún campo interno (puntajes, detalles del proveedor, listas, PEP interno,
 * riesgo, notas, rutas o hashes) se incluye en el objeto retornado.
 */
export function proyectarEstadoIdentidadInversionista(params: {
  correoVerificado: boolean;
  fichaCompleta: boolean;
  estadoAlta: EstadoAlta;
  observacionCumplimientoFicha?: string | null;
  verificacion: {
    resultado: ResultadoIdentidad;
    fechaValidacion: Date | null;
    evidenciasTipos: readonly TipoEvidenciaIdentidad[];
  } | null;
  revision: {
    decision: DecisionCumplimiento;
    observacionPublica: string | null;
  } | null;
}): EstadoIdentidadInversionistaDTO {
  const tiposCargados = new Set(params.verificacion?.evidenciasTipos ?? []);
  const estadoIdentidad = mapearResultadoAEstadoPublico(params.verificacion?.resultado ?? null);
  const revisionEstado = mapearDecisionAEstadoPublico(params.revision?.decision ?? null);

  let observacionPublica: string | null = null;
  if (
    params.revision &&
    (params.revision.decision === "OBSERVADO" || params.revision.decision === "RECHAZADO")
  ) {
    observacionPublica =
      params.revision.observacionPublica?.trim() ||
      params.observacionCumplimientoFicha?.trim() ||
      null;
  } else if (params.estadoAlta === "OBSERVADO" || params.estadoAlta === "RECHAZADO") {
    observacionPublica = params.observacionCumplimientoFicha?.trim() || null;
  }

  const puedeEnviarIdentidad =
    params.correoVerificado && params.fichaCompleta && params.estadoAlta !== "APROBADO";

  return {
    estadoAlta: params.estadoAlta,
    etiquetaEstadoAlta: ETIQUETA_ESTADO_ALTA[params.estadoAlta],
    correoVerificado: params.correoVerificado,
    fichaCompleta: params.fichaCompleta,
    identidadEnviada: Boolean(params.verificacion),
    estadoIdentidad,
    etiquetaIdentidad: ETIQUETA_ESTADO_IDENTIDAD_PUBLICO[estadoIdentidad],
    fechaUltimaValidacion: params.verificacion?.fechaValidacion
      ? params.verificacion.fechaValidacion.toISOString()
      : null,
    evidenciasCargadas: TIPOS_EVIDENCIA_ORDENADOS.map((tipo) => ({
      tipo,
      etiqueta: ETIQUETA_TIPO_EVIDENCIA[tipo],
      cargada: tiposCargados.has(tipo),
    })),
    revisionEstado,
    etiquetaRevision: ETIQUETA_ESTADO_REVISION_PUBLICO[revisionEstado],
    observacionPublica,
    puedeEnviarIdentidad,
    puedeIrAMisDatos: true,
  };
}

export function formatearFechaHoraCumplimiento(fecha: Date | string | null | undefined): string {
  if (!fecha) {
    return "—";
  }
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  const meses = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  const dia = String(d.getUTCDate()).padStart(2, "0");
  const mes = meses[d.getUTCMonth()] ?? "ene";
  const anio = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dia} ${mes} ${anio} · ${hh}:${mm}`;
}

export function formatearTamanoArchivo(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
