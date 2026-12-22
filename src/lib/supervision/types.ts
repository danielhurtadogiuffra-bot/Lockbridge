export type MonedaSupervision = "PEN" | "USD";

export const ESTADOS_CUOTA_PROYECTO = ["PENDIENTE", "PAGADA", "ATRASADA"] as const;
export type EstadoCuotaProyectoCodigo = (typeof ESTADOS_CUOTA_PROYECTO)[number];

export const TIPOS_GARANTIA_PROYECTO = [
  "HIPOTECA",
  "GARANTIA_MOBILIARIA",
  "FIDEICOMISO_TITULIZACION",
  "FIDEICOMISO_FLUJOS",
  "PAGARE",
  "POLIZA_SEGURO",
  "OTRA",
] as const;
export type TipoGarantiaProyectoCodigo = (typeof TIPOS_GARANTIA_PROYECTO)[number];

export const ESTADOS_GARANTIA_PROYECTO = [
  "VIGENTE",
  "INSCRITA_SUNARP",
  "EN_CUSTODIA",
  "POR_VENCER",
  "VENCIDA",
  "LIBERADA",
] as const;
export type EstadoGarantiaProyectoCodigo = (typeof ESTADOS_GARANTIA_PROYECTO)[number];

export const ESTADOS_REVISION_REPORTE = [
  "FALTANTE",
  "POR_REVISAR",
  "OBSERVADO",
  "APROBADO",
] as const;
export type EstadoRevisionReporteOriginadorCodigo = (typeof ESTADOS_REVISION_REPORTE)[number];

export const TIPOS_ALERTA_SUPERVISION = [
  "CUOTA_ATRASADA",
  "LTV_SOBRE_ALERTA",
  "LTV_SOBRE_TOPE",
  "VENCIMIENTO_30_DIAS",
  "REPORTE_FALTANTE",
] as const;
export type TipoAlertaSupervisionCodigo = (typeof TIPOS_ALERTA_SUPERVISION)[number];

export const ESTADOS_ALERTA_SUPERVISION = ["ACTIVA", "ATENDIDA"] as const;
export type EstadoAlertaSupervisionCodigo = (typeof ESTADOS_ALERTA_SUPERVISION)[number];

export type EstadoLtvCodigo = "NORMAL" | "ALERTA" | "TOPE" | "SIN_TASACION";
export type SeveridadAlertaCodigo = "WARNING" | "DANGER";
export type FuenteCajaFondo = "MOVIMIENTOS" | "APORTES_NETOS" | "ULTIMO_FLUJO" | "SIN_MOVIMIENTOS";

export const LTV_ALERTA_DEFECTO = "65.00";
export const LTV_TOPE_DEFECTO = "75.00";
export const DIAS_ALERTA_VENCIMIENTO = 30;
export const DIAS_ATRASO_DANGER = 15;

export const ETIQUETA_ESTADO_CUOTA: Record<EstadoCuotaProyectoCodigo, string> = {
  PENDIENTE: "Por vencer",
  PAGADA: "Pagada",
  ATRASADA: "Atrasada",
};

export const ETIQUETA_TIPO_GARANTIA: Record<TipoGarantiaProyectoCodigo, string> = {
  HIPOTECA: "Hipoteca",
  GARANTIA_MOBILIARIA: "Garantía mobiliaria",
  FIDEICOMISO_TITULIZACION: "Fideicomiso de titulización",
  FIDEICOMISO_FLUJOS: "Fideicomiso de flujos",
  PAGARE: "Pagaré",
  POLIZA_SEGURO: "Póliza de seguro",
  OTRA: "Otra garantía",
};

export const ETIQUETA_ESTADO_GARANTIA: Record<EstadoGarantiaProyectoCodigo, string> = {
  VIGENTE: "Vigente",
  INSCRITA_SUNARP: "Inscrita en SUNARP",
  EN_CUSTODIA: "En custodia",
  POR_VENCER: "Por vencer",
  VENCIDA: "Vencida",
  LIBERADA: "Liberada",
};

export const ETIQUETA_REVISION_REPORTE: Record<EstadoRevisionReporteOriginadorCodigo, string> = {
  FALTANTE: "Faltante",
  POR_REVISAR: "Por revisar",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
};

export const ETIQUETA_TIPO_ALERTA: Record<TipoAlertaSupervisionCodigo, string> = {
  CUOTA_ATRASADA: "Cuota atrasada",
  LTV_SOBRE_ALERTA: "LTV sobre alerta",
  LTV_SOBRE_TOPE: "LTV sobre tope",
  VENCIMIENTO_30_DIAS: "Vencimiento próximo",
  REPORTE_FALTANTE: "Reporte faltante",
};

export const ETIQUETA_ESTADO_ALERTA: Record<EstadoAlertaSupervisionCodigo, string> = {
  ACTIVA: "Activa",
  ATENDIDA: "Atendida",
};

export const ETIQUETA_ESTADO_LTV: Record<EstadoLtvCodigo, string> = {
  NORMAL: "En rango",
  ALERTA: "Sobre alerta",
  TOPE: "Sobre tope",
  SIN_TASACION: "Sin tasación",
};

export const ETIQUETA_FUENTE_CAJA: Record<FuenteCajaFondo, string> = {
  MOVIMIENTOS: "Movimientos bancarios menos desembolsos",
  APORTES_NETOS: "Aportes menos desembolsos y abonos pagados",
  ULTIMO_FLUJO: "Último flujo mensual registrado",
  SIN_MOVIMIENTOS: "Sin movimientos registrados",
};

export const ETIQUETA_TIPO_PROYECTO: Record<string, string> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable (cascada)",
  TITULIZACION_VARIABLE_PURA: "Titulización variable (pura)",
  TITULIZACION_FIJA: "Titulización fija",
};

export class ErrorSupervision extends Error {
  readonly codigo: string;
  readonly statusHttp: number;

  constructor(message: string, codigo = "SUPERVISION_ERROR", statusHttp = 400) {
    super(message);
    this.name = "ErrorSupervision";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}

export function etiquetaTipoOperacionCorta(tipo: string): string {
  return tipo === "PRESTAMO" ? "Préstamo" : "Titulización";
}

export function esOperacionPrestamo(tipo: string): boolean {
  return tipo === "PRESTAMO";
}
