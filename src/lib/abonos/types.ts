import type { Prisma } from "@prisma/client";

export type Decimal = Prisma.Decimal;
export type MonedaCodigo = "PEN" | "USD";
export type TipoCuentaBancariaCodigo = "CORRIENTE" | "AHORROS" | "CCI";
export type EstadoCorridaPagosCodigo =
  "POR_APROBAR" | "ENVIADO_BANCO" | "PAGADA_PARCIAL" | "PAGADA" | "ANULADA";
export type EstadoItemCorridaCodigo = "PENDIENTE" | "ENVIADO_BANCO" | "PAGADO" | "MANUAL";
export type TipoAbonoCodigo = "INTERES" | "CAPITAL" | "DIVIDENDO";

export const TASA_RETENCION_IR_DEFECTO = "5.00";
export const TASA_RETENCION_IR_MIN = "0";
export const TASA_RETENCION_IR_MAX = "30";

export const ETIQUETA_TIPO_CUENTA: Record<TipoCuentaBancariaCodigo, string> = {
  CORRIENTE: "Cuenta corriente",
  AHORROS: "Cuenta de ahorros",
  CCI: "CCI interbancario",
};

export const ETIQUETA_ESTADO_CORRIDA: Record<EstadoCorridaPagosCodigo, string> = {
  POR_APROBAR: "Por aprobar",
  ENVIADO_BANCO: "Enviado al banco",
  PAGADA_PARCIAL: "Pagado parcial",
  PAGADA: "Pagado",
  ANULADA: "Anulada",
};

export const ETIQUETA_ESTADO_ITEM_CORRIDA: Record<EstadoItemCorridaCodigo, string> = {
  PENDIENTE: "Pendiente",
  ENVIADO_BANCO: "Enviado al banco",
  PAGADO: "Pagado",
  MANUAL: "Manual",
};

export interface CalculoRetencionInput {
  rendimientoBruto: Decimal | string;
  tasaRetencionIr: Decimal | string;
}

export interface CalculoRetencionResultado {
  rendimientoBruto: Decimal;
  tasaRetencionIr: Decimal;
  retencionIr: Decimal;
  netoAPagar: Decimal;
}

export interface TotalesCorridaResultado {
  totalBruto: Decimal;
  totalRetencionIr: Decimal;
  totalNeto: Decimal;
  cantidadItems: number;
  cantidadBanco: number;
  cantidadManuales: number;
  totalNetoBanco: Decimal;
  totalNetoManual: Decimal;
}

export class ErrorAbonos extends Error {
  readonly statusHttp: number;
  readonly codigo: string;

  constructor(mensaje: string, codigo = "ERROR_ABONOS", statusHttp = 400) {
    super(mensaje);
    this.name = "ErrorAbonos";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}

export interface CuentaBancariaAbonoDTO {
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancariaCodigo | null;
  monedaCuentaAbono: MonedaCodigo | null;
  numeroCuentaAbono: string | null;
}
