export type MonedaCatalogo = "PEN" | "USD";
export type TipoRentaCatalogo = "FIJA" | "VARIABLE";
export type EstadoFondoCatalogo = "EN_CAPTACION" | "ACTIVO" | "EN_LIQUIDACION" | "LIQUIDADO";
export type TipoOperacionCatalogo =
  "PRESTAMO" | "TITULIZACION_VARIABLE_CASCADA" | "TITULIZACION_VARIABLE_PURA" | "TITULIZACION_FIJA";
export type EstadoOperacionCatalogo =
  "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA";
export type EstadoAltaCatalogo =
  | "CORREO_PENDIENTE"
  | "EN_COMPLETADO"
  | "PENDIENTE_VERIFICACION"
  | "APROBADO"
  | "OBSERVADO"
  | "RECHAZADO";
export type TipoGarantiaCatalogo =
  | "HIPOTECA"
  | "GARANTIA_MOBILIARIA"
  | "FIDEICOMISO_TITULIZACION"
  | "FIDEICOMISO_FLUJOS"
  | "PAGARE"
  | "POLIZA_SEGURO"
  | "OTRA";
export type EstadoGarantiaCatalogo =
  "VIGENTE" | "INSCRITA_SUNARP" | "EN_CUSTODIA" | "POR_VENCER" | "VENCIDA" | "LIBERADA";
export type EstadoCuotaCatalogo = "PENDIENTE" | "PAGADA" | "ATRASADA";
export type TipoDocumentoCatalogo =
  "REGLAMENTO" | "CONTRATO" | "REPORTE" | "SESION_SEGUIMIENTO" | "OTRO";

export const FRECUENCIAS_PAGO = ["Mensual", "Trimestral", "Semestral", "Al vencimiento"] as const;
export type FrecuenciaPagoCatalogo = (typeof FRECUENCIAS_PAGO)[number];

export const AVISO_SIMULADOR_REFERENCIAL =
  "Cálculo referencial basado en rentabilidad objetivo. No constituye promesa ni garantía de rendimiento.";
export const AVISO_RENTABILIDAD_HISTORICA =
  "Las rentabilidades pasadas no garantizan resultados futuros.";
export const AVISO_RENTABILIDAD_PROYECTADA =
  "Las rentabilidades pasadas o proyectadas no garantizan resultados futuros.";
export const TASA_RETENCION_IR_PN_PCT = "5.00";

export interface PreguntaFrecuenteItem {
  pregunta: string;
  respuesta: string;
}

export interface EntradaGuardarFichaPublica {
  publicado: boolean;
  resumenCorto?: string | null;
  tesis: string;
  estructura: string;
  preguntasFrecuentes: readonly PreguntaFrecuenteItem[];
  montoMinimo: string | number;
  moneda: MonedaCatalogo;
  rentabilidadObjetivoPct: string | number;
  plazoMeses: number;
  trackRecordResumen?: string | null;
  frecuenciaPagos?: string | null;
}

export interface FichaPublicaValidada {
  publicado: boolean;
  resumenCorto: string | null;
  tesis: string;
  estructura: string;
  preguntasFrecuentes: PreguntaFrecuenteItem[];
  montoMinimo: string;
  moneda: MonedaCatalogo;
  rentabilidadObjetivoPct: string;
  plazoMeses: number;
  trackRecordResumen: string | null;
  frecuenciaPagos: string | null;
}

export interface OperacionComposicionInput {
  id: string;
  nombre: string;
  monto: string;
  moneda: MonedaCatalogo;
}

export interface SegmentoComposicionDTO {
  operacionId: string;
  nombre: string;
  monto: string;
  moneda: MonedaCatalogo;
  porcentaje: string;
}

export interface ResultadoComposicionFondo {
  totalMonto: string;
  moneda: MonedaCatalogo;
  segmentos: SegmentoComposicionDTO[];
  sumaPorcentajes: string;
}

export interface EntradaSimulacionRetorno {
  monto: string | number;
  montoMinimo: string | number;
  moneda: MonedaCatalogo;
  plazoMeses: number;
  rentabilidadObjetivoAnualPct: string | number;
  tipoRenta: TipoRentaCatalogo;
  frecuenciaPagos?: string | null;
}

export interface CuotaSimulacionItem {
  numero: number;
  etiquetaPeriodo: string;
  mes: number;
  interesBruto: string;
  interesNetoIr: string;
  capital: string;
  totalNeto: string;
  saldoCapital: string;
}

export interface EscenarioSimulacionItem {
  id: "conservador" | "base" | "optimista";
  etiqueta: string;
  tasaAnualPct: string;
  retornoBruto: string;
  retencionIr: string;
  retornoNeto: string;
  totalNeto: string;
}

export interface ResultadoSimulacionRetorno {
  moneda: MonedaCatalogo;
  montoInvertido: string;
  plazoMeses: number;
  tasaObjetivoAnualPct: string;
  frecuenciaPagos: string;
  tipoRenta: TipoRentaCatalogo;
  retornoBrutoEstimado: string;
  retencionIrEstimada: string;
  retornoNetoEstimado: string;
  totalBrutoEstimado: string;
  totalNetoEstimado: string;
  tasaRetencionIrPct: string;
  cronogramaReferencial: CuotaSimulacionItem[];
  escenarios: EscenarioSimulacionItem[];
  aviso: string;
  avisoProyeccion: string;
}

export const ETIQUETA_ESTADO_FONDO_CATALOGO: Record<EstadoFondoCatalogo, string> = {
  EN_CAPTACION: "En captación",
  ACTIVO: "Activo",
  EN_LIQUIDACION: "En liquidación",
  LIQUIDADO: "Liquidado",
};

export const ETIQUETA_TIPO_RENTA_CATALOGO: Record<TipoRentaCatalogo, string> = {
  FIJA: "Renta fija",
  VARIABLE: "Renta variable",
};

export const ETIQUETA_TIPO_OPERACION_CATALOGO: Record<TipoOperacionCatalogo, string> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable (cascada)",
  TITULIZACION_VARIABLE_PURA: "Titulización variable (pura)",
  TITULIZACION_FIJA: "Titulización fija",
};

export const ETIQUETA_ESTADO_OPERACION_CATALOGO: Record<EstadoOperacionCatalogo, string> = {
  EN_EVALUACION: "En evaluación",
  EN_COMITE: "En comité",
  VIGENTE: "Vigente",
  EN_VIGILANCIA: "En seguimiento",
  PAGADA: "Pagada",
};

export const ETIQUETA_TIPO_DOCUMENTO_CATALOGO: Record<TipoDocumentoCatalogo, string> = {
  REGLAMENTO: "Reglamento",
  CONTRATO: "Contrato",
  REPORTE: "Reporte",
  SESION_SEGUIMIENTO: "Sesión de seguimiento",
  OTRO: "Documento del fondo",
};

export const ETIQUETA_TIPO_GARANTIA_CATALOGO: Record<TipoGarantiaCatalogo, string> = {
  HIPOTECA: "Hipoteca",
  GARANTIA_MOBILIARIA: "Garantía mobiliaria",
  FIDEICOMISO_TITULIZACION: "Fideicomiso de titulización",
  FIDEICOMISO_FLUJOS: "Fideicomiso de flujos",
  PAGARE: "Pagaré",
  POLIZA_SEGURO: "Póliza de seguro",
  OTRA: "Otra garantía",
};

export const ETIQUETA_ESTADO_GARANTIA_CATALOGO: Record<EstadoGarantiaCatalogo, string> = {
  VIGENTE: "Vigente",
  INSCRITA_SUNARP: "Inscrita en SUNARP",
  EN_CUSTODIA: "En custodia",
  POR_VENCER: "Por vencer",
  VENCIDA: "Vencida",
  LIBERADA: "Liberada",
};

export const ETIQUETA_ESTADO_CUOTA_CATALOGO: Record<EstadoCuotaCatalogo, string> = {
  PENDIENTE: "Programada",
  PAGADA: "Pagada",
  ATRASADA: "Atrasada",
};
