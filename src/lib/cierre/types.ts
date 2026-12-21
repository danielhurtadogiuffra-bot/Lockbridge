import type { Decimal, EstadoFondoCodigo, MonedaCodigo, TipoRentaCodigo } from "../fondos/types";

export const ESTADOS_CIERRE = ["BORRADOR", "APROBADO", "AJUSTE"] as const;
export type EstadoCierreMensualCodigo = (typeof ESTADOS_CIERRE)[number];

export type CodigoErrorCierre =
  | "NO_AUTENTICADO"
  | "NO_AUTORIZADO"
  | "NO_ENCONTRADO"
  | "VALIDACION"
  | "CONFLICTO"
  | "ERROR_ONESHEET";

export class ErrorCierre extends Error {
  readonly codigo: CodigoErrorCierre;
  readonly statusHttp: number;

  constructor(codigo: CodigoErrorCierre, mensaje: string, statusHttp?: number) {
    super(mensaje);
    this.name = "ErrorCierre";
    this.codigo = codigo;
    this.statusHttp = statusHttp ?? statusPorCodigo(codigo);
  }
}

function statusPorCodigo(codigo: CodigoErrorCierre): number {
  switch (codigo) {
    case "NO_AUTENTICADO":
      return 401;
    case "NO_AUTORIZADO":
      return 403;
    case "NO_ENCONTRADO":
      return 404;
    case "CONFLICTO":
      return 409;
    case "VALIDACION":
      return 400;
    case "ERROR_ONESHEET":
      return 502;
  }
}

export interface FondoResumenCierre {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
}

export interface CierreMensualRegistro {
  id: string;
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  patrimonioNeto: Decimal;
  numeroCuotas: Decimal;
  valorCuota: Decimal;
  estado: EstadoCierreMensualCodigo;
  version: number;
  cierreOrigenId: string | null;
  motivoAjuste: string | null;
  observaciones: string | null;
  creadoPorId: string;
  creadoPorCorreo: string | null;
  aprobadoPorId: string | null;
  aprobadoPorCorreo: string | null;
  aprobadoEn: Date | null;
  oneSheetReporteId: string | null;
  oneSheetGeneradoEn: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CierreMensualConVariacion extends CierreMensualRegistro {
  valorCuotaAnterior: Decimal | null;
  variacionMensualPorcentaje: Decimal | null;
  cantidadAjustes: number;
  tieneVersionesPosteriores: boolean;
}

export interface FlujoMensualRegistro {
  id: string;
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  flujoProyectado: Decimal;
  flujoReal: Decimal;
  comentario: string | null;
  actualizadoPorId: string;
  actualizadoPorCorreo: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ComparativaFlujo = "bajo" | "sobre" | "en_linea";

export interface ResumenFlujoMensual {
  desviacionMonto: Decimal;
  desviacionPorcentaje: Decimal | null;
  comparativa: ComparativaFlujo;
  fraseResumen: string;
}

export interface FlujoMensualCalculado extends FlujoMensualRegistro {
  resumen: ResumenFlujoMensual;
}

export interface ValorCuotaReferencia {
  fecha: Date;
  moneda: MonedaCodigo;
  valor: Decimal;
}

export interface CierreMensualVista {
  id: string;
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  patrimonioNeto: string;
  numeroCuotas: string;
  valorCuota: string;
  valorCuotaAnterior: string | null;
  variacionMensualPorcentaje: string | null;
  estado: EstadoCierreMensualCodigo;
  version: number;
  cierreOrigenId: string | null;
  motivoAjuste: string | null;
  observaciones: string | null;
  creadoPorCorreo: string | null;
  aprobadoPorCorreo: string | null;
  aprobadoEn: string | null;
  oneSheetReporteId: string | null;
  oneSheetGeneradoEn: string | null;
  createdAt: string;
  updatedAt: string;
  cantidadAjustes: number;
  tieneVersionesPosteriores: boolean;
}

export interface FlujoMensualVista {
  id: string;
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  flujoProyectado: string;
  flujoReal: string;
  desviacionMonto: string;
  desviacionPorcentaje: string | null;
  comparativa: ComparativaFlujo;
  fraseResumen: string;
  comentario: string | null;
  actualizadoPorCorreo: string | null;
  updatedAt: string;
}

export interface ValorCuotaReferenciaVista {
  mes: string;
  fechaIso: string;
  moneda: MonedaCodigo;
  valor: string;
  variacionPorcentaje: string | null;
}

export interface DatosInicialesCierreVista {
  fondo: FondoResumenCierre;
  mesSeleccionado: string;
  cuotasSuscritasActuales: string;
  patrimonioSugerido: string;
  valorCuotaSugerido: string | null;
  fechaReferenciaSugerida: string | null;
  cierresVigentes: CierreMensualVista[];
  historialCierres: CierreMensualVista[];
  flujos: FlujoMensualVista[];
  serieReferencia: ValorCuotaReferenciaVista[];
}
