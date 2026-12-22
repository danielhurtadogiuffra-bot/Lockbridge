import type {
  DecisionCumplimiento,
  EstadoIdentidadPublico,
  EstadoRevisionPublico,
  NivelRiesgoPlaft,
  ProveedorIdentidadTipo,
  ResultadoIdentidad,
  ResultadoListasControl,
  TipoEvidenciaIdentidad,
} from "./types";

export interface OpcionCumplimiento<T extends string = string> {
  readonly valor: T;
  readonly etiqueta: string;
}

export const ETIQUETA_PROVEEDOR_IDENTIDAD: Record<ProveedorIdentidadTipo, string> = {
  SIMULADO: "Simulado (desarrollo)",
  DIDIT: "Didit",
  VERIDAS: "Veridas",
  AUTENTIKAR: "Autentikar",
  SOVOS: "Sovos",
};

export const ETIQUETA_RESULTADO_IDENTIDAD: Record<ResultadoIdentidad, string> = {
  PENDIENTE: "Pendiente",
  VERIFICADA: "Verificada",
  OBSERVADA: "Observada",
  RECHAZADA: "Rechazada",
};

export const ETIQUETA_ESTADO_IDENTIDAD_PUBLICO: Record<EstadoIdentidadPublico, string> = {
  NO_INICIADA: "Pendiente de envío",
  EN_VERIFICACION: "En revisión",
  VERIFICADA: "Identidad validada",
  REQUIERE_NUEVA_CARGA: "Requiere nueva carga de imágenes",
};

export const ETIQUETA_TIPO_EVIDENCIA: Record<TipoEvidenciaIdentidad, string> = {
  DNI_ANVERSO: "DNI anverso",
  DNI_REVERSO: "DNI reverso",
  SELFIE_PRUEBA_VIDA: "Selfie con prueba de vida",
};

export const TIPOS_EVIDENCIA_ORDENADOS: readonly TipoEvidenciaIdentidad[] = [
  "DNI_ANVERSO",
  "DNI_REVERSO",
  "SELFIE_PRUEBA_VIDA",
];

export const ETIQUETA_NIVEL_RIESGO: Record<NivelRiesgoPlaft, string> = {
  BAJO: "Bajo",
  MEDIO: "Medio",
  ALTO: "Alto",
};

export const OPCIONES_NIVEL_RIESGO: readonly OpcionCumplimiento<NivelRiesgoPlaft>[] = [
  { valor: "BAJO", etiqueta: "Bajo" },
  { valor: "MEDIO", etiqueta: "Medio" },
  { valor: "ALTO", etiqueta: "Alto" },
];

export const ETIQUETA_LISTAS_CONTROL: Record<ResultadoListasControl, string> = {
  SIN_COINCIDENCIAS: "Sin coincidencias",
  COINCIDENCIA_EN_REVISION: "Coincidencia en revisión",
  COINCIDENCIA_CONFIRMADA: "Coincidencia confirmada",
};

export const OPCIONES_LISTAS_CONTROL: readonly OpcionCumplimiento<ResultadoListasControl>[] = [
  { valor: "SIN_COINCIDENCIAS", etiqueta: "Sin coincidencias" },
  { valor: "COINCIDENCIA_EN_REVISION", etiqueta: "Coincidencia en revisión" },
  { valor: "COINCIDENCIA_CONFIRMADA", etiqueta: "Coincidencia confirmada" },
];

export const ETIQUETA_DECISION_CUMPLIMIENTO: Record<DecisionCumplimiento, string> = {
  PENDIENTE: "Pendiente",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
};

export const PESTANAS_BANDEJA_CUMPLIMIENTO: readonly {
  readonly id: DecisionCumplimiento;
  readonly etiqueta: string;
}[] = [
  { id: "PENDIENTE", etiqueta: "Pendientes" },
  { id: "OBSERVADO", etiqueta: "Observados" },
  { id: "APROBADO", etiqueta: "Aprobados" },
  { id: "RECHAZADO", etiqueta: "Rechazados" },
];

export const ETIQUETA_ESTADO_REVISION_PUBLICO: Record<EstadoRevisionPublico, string> = {
  NO_INICIADA: "Pendiente",
  EN_REVISION: "En revisión",
  OBSERVADA: "Con observaciones",
  APROBADA: "Aprobada",
  RECHAZADA: "No aprobada",
};

export const ETIQUETA_ORIGEN_FONDOS_RESUMEN: Record<string, string> = {
  INGRESOS_TRABAJO: "Ingresos por trabajo",
  AHORROS: "Ahorros",
  VENTA_INMUEBLE: "Venta de inmueble",
  UTILIDADES_EMPRESA: "Utilidades de empresa",
  HERENCIA: "Herencia",
  OTRO: "Otro origen lícito",
};
