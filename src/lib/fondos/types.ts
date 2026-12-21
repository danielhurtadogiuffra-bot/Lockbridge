import type { Prisma } from "@prisma/client";

export type Decimal = Prisma.Decimal;

export type MonedaCodigo = "PEN" | "USD";
export type TipoRentaCodigo = "FIJA" | "VARIABLE";
export type EstadoFondoCodigo = "EN_CAPTACION" | "ACTIVO" | "EN_LIQUIDACION" | "LIQUIDADO";
export type TipoOperacionCodigo =
  "PRESTAMO" | "TITULIZACION_VARIABLE_CASCADA" | "TITULIZACION_VARIABLE_PURA" | "TITULIZACION_FIJA";
export type EstadoOperacionCodigo =
  "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA";
export type TipoPersonaCodigo = "NATURAL" | "JURIDICA";
export type TipoAbonoCodigo = "INTERES" | "CAPITAL" | "DIVIDENDO";
export type EstadoAbonoCodigo = "PROGRAMADO" | "PAGADO" | "ANULADO";

export interface ImporteMonetario {
  monto: Decimal;
  moneda: MonedaCodigo;
}

export interface OpcionesConversion {
  monedaBase: MonedaCodigo;
  tipoCambioUsdPen?: Decimal;
}

export interface AporteMontoInput {
  fecha: Date;
  monto: Decimal;
  moneda: MonedaCodigo;
}

export interface AporteHistoriaInput extends AporteMontoInput {
  cuotasEmitidas: Decimal;
}

export interface AbonoCalculoInput {
  fechaProgramada: Date;
  fechaPagada?: Date | null;
  tipo: TipoAbonoCodigo;
  monto: Decimal;
  moneda: MonedaCodigo;
  estado: EstadoAbonoCodigo;
}

export interface ValorCuotaCalculoInput {
  fecha: Date;
  valor: Decimal;
  moneda: MonedaCodigo;
}

export interface UtilidadDevengadaInput {
  valorActual: ImporteMonetario;
  aportado: ImporteMonetario;
  capitalDevuelto: ImporteMonetario;
}

export interface PosicionFondoInput {
  fondoId: string;
  fondoNombre: string;
  tipoRenta: TipoRentaCodigo;
  valorActual: ImporteMonetario;
}

export interface ComposicionPorFondoItem {
  fondoId: string;
  fondoNombre: string;
  valor: Decimal;
  moneda: MonedaCodigo;
  porcentaje: Decimal;
}

export interface ComposicionPorTipoRentaItem {
  tipoRenta: TipoRentaCodigo;
  valor: Decimal;
  moneda: MonedaCodigo;
  porcentaje: Decimal;
}

export interface SuscripcionHistoriaInput {
  suscripcionId: string;
  fondoId: string;
  moneda: MonedaCodigo;
  aportes: AporteHistoriaInput[];
  valoresCuota: ValorCuotaCalculoInput[];
}

export interface PuntoSerieMensual {
  fecha: Date;
  valorCartera: Decimal;
  aportadoAcumulado: Decimal;
  moneda: MonedaCodigo;
}
