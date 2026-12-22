import type { Prisma } from "@prisma/client";

export type MonedaConciliacion = "PEN" | "USD";

export type EstadoConciliacionMovimiento = "PENDIENTE" | "CONCILIADO" | "GASTO_BANCARIO";

export type NivelConfianzaConciliacion = "ALTA" | "MEDIA" | "BAJA";

export type TipoVinculoConciliacion =
  "APORTE" | "SOLICITUD_SUSCRIPCION" | "ABONO" | "CUOTA_PROYECTO" | "GASTO_BANCARIO";

export type CategoriaGastoBancario =
  "ITF" | "COMISION_BANCARIA" | "MANTENIMIENTO_CUENTA" | "PORTES" | "OTRO_GASTO_BANCARIO";

export class ErrorConciliacion extends Error {
  readonly codigo: string;
  readonly status: number;
  readonly campo?: string;

  constructor(mensaje: string, codigo: string, status = 400, campo?: string) {
    super(mensaje);
    this.name = "ErrorConciliacion";
    this.codigo = codigo;
    this.status = status;
    this.campo = campo;
  }
}

export interface MovimientoParaSugerencia {
  id: string;
  fondoId: string;
  cuentaId: string;
  fecha: Date;
  descripcion: string;
  referenciaBanco: string | null;
  monto: Prisma.Decimal;
  moneda: MonedaConciliacion;
  estadoConciliacion: EstadoConciliacionMovimiento;
}

export interface CandidatoAporteSugerencia {
  id: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  fecha: Date;
  monto: Prisma.Decimal;
  titularNombre: string;
  documentoEnmascarado: string;
  suscripcionCodigoCorto: string;
}

export interface CandidatoSolicitudSugerencia {
  id: string;
  fondoId: string;
  cuentaDestinoFondoId: string | null;
  moneda: MonedaConciliacion;
  fecha: Date;
  monto: Prisma.Decimal;
  codigoReferenciaAporte: string;
  titularNombre: string;
  documentoEnmascarado: string;
}

export interface CandidatoAbonoSugerencia {
  id: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  fechaReferencia: Date;
  monto: Prisma.Decimal;
  tipo: "INTERES" | "CAPITAL" | "DIVIDENDO";
  estado: "PROGRAMADO" | "PAGADO" | "ANULADO";
  titularNombre: string;
  documentoEnmascarado: string;
  suscripcionCodigoCorto: string;
}

export interface CandidatoCuotaSugerencia {
  id: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  operacionNombre: string;
  originadorRazonSocial: string | null;
  originadorRuc: string | null;
  numeroCuota: number;
  fechaVencimiento: Date;
  montoEsperado: Prisma.Decimal;
  referenciaPago: string | null;
  estado: "PENDIENTE" | "PAGADA" | "ATRASADA";
}

export interface SugerenciaConciliacion {
  tipo: TipoVinculoConciliacion;
  entidadId: string | null;
  categoriaGasto?: CategoriaGastoBancario;
  etiqueta: string;
  motivo: string;
  confianza: NivelConfianzaConciliacion;
  diferenciaDias: number | null;
}

export interface AlertaDiferenciaConciliacion {
  referencia: string;
  detalle: string;
}

export interface ResultadoSugerenciasMapa {
  sugerencias: Map<string, SugerenciaConciliacion>;
  diferencias: Map<string, AlertaDiferenciaConciliacion>;
}

export interface CuentaConciliacionDTO {
  id: string;
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  banco: string;
  moneda: MonedaConciliacion;
  numeroEnmascarado: string;
  totalMovimientos: number;
  pendientes: number;
  conciliados: number;
  gastosBancarios: number;
  ultimoExtractoCargadoEnIso: string | null;
}

export interface FondoConciliacionDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaConciliacion;
  totalMovimientos: number;
  pendientes: number;
  conciliados: number;
  gastosBancarios: number;
}

export interface VinculoActualMovimientoDTO {
  tipo: TipoVinculoConciliacion;
  entidadId: string | null;
  etiqueta: string;
  detalle: string | null;
}

export interface MovimientoConciliacionDTO {
  id: string;
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  cuentaId: string;
  cuentaBanco: string;
  cuentaNumeroEnmascarado: string;
  fechaIso: string;
  descripcion: string;
  referenciaBanco: string | null;
  monto: string;
  moneda: MonedaConciliacion;
  estadoConciliacion: EstadoConciliacionMovimiento;
  categoriaGasto: string | null;
  notaConciliacion: string | null;
  conciliadoPorCorreo: string | null;
  conciliadoEnIso: string | null;
  vinculoActual: VinculoActualMovimientoDTO | null;
  sugerencia: SugerenciaConciliacion | null;
  diferenciaDetectada: AlertaDiferenciaConciliacion | null;
}

export interface OpcionCandidatoDTO {
  tipo: Exclude<TipoVinculoConciliacion, "GASTO_BANCARIO">;
  entidadId: string;
  fondoId: string;
  moneda: MonedaConciliacion;
  monto: string;
  fechaIso: string;
  etiqueta: string;
  detalle: string;
  signoEsperado: "POSITIVO" | "NEGATIVO";
}

export interface PanelConciliacionDTO {
  fondos: FondoConciliacionDTO[];
  cuentas: CuentaConciliacionDTO[];
  fondoSeleccionadoId: string | null;
  cuentaSeleccionadaId: string | null;
  estadoFiltro: "TODOS" | EstadoConciliacionMovimiento;
  resumen: {
    totalMovimientos: number;
    conciliados: number;
    gastosBancarios: number;
    resueltos: number;
    pendientes: number;
    ultimoExtractoCargadoEnIso: string | null;
  };
  movimientos: MovimientoConciliacionDTO[];
  candidatosPorFondo: Record<string, OpcionCandidatoDTO[]>;
  puedeAdministrarFondoActivo: boolean;
}

export interface ResultadoCargaExtractoDTO {
  cuentaId: string;
  fondoId: string;
  formato: "CSV" | "XLSX";
  nombreArchivo: string;
  hashArchivoSha256: string;
  archivoYaCargado: boolean;
  totalLeidos: number;
  insertados: number;
  duplicadosOmitidos: number;
}
