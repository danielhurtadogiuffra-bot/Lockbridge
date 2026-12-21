import { Prisma } from "@prisma/client";
import {
  type CalculoRetencionInput,
  type CalculoRetencionResultado,
  type Decimal,
  ErrorAbonos,
  type EstadoCorridaPagosCodigo,
  type EstadoItemCorridaCodigo,
  type MonedaCodigo,
  type TotalesCorridaResultado,
} from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

/**
 * Calcula retención de Impuesto a la Renta (IR) y neto a pagar usando Decimal.
 * Aplica de forma uniforme la tasa configurable de la corrida (5.00 % por defecto).
 */
export function calcularRetencionIr(input: CalculoRetencionInput): CalculoRetencionResultado {
  const bruto = new Prisma.Decimal(input.rendimientoBruto).toDecimalPlaces(2, MODO_REDONDEO);
  const tasa = new Prisma.Decimal(input.tasaRetencionIr).toDecimalPlaces(2, MODO_REDONDEO);

  if (!bruto.isFinite() || bruto.lt(CERO)) {
    throw new ErrorAbonos("El rendimiento bruto no puede ser negativo.", "BRUTO_INVALIDO", 400);
  }
  if (!tasa.isFinite() || tasa.lt(CERO) || tasa.gt(CIEN)) {
    throw new ErrorAbonos(
      "La tasa de retención IR debe estar entre 0 % y 100 %.",
      "TASA_IR_INVALIDA",
      400,
    );
  }

  const retencionIr = bruto.mul(tasa).div(CIEN).toDecimalPlaces(2, MODO_REDONDEO);
  const netoAPagar = bruto.sub(retencionIr).toDecimalPlaces(2, MODO_REDONDEO);

  return {
    rendimientoBruto: bruto,
    tasaRetencionIr: tasa,
    retencionIr,
    netoAPagar,
  };
}

/**
 * Suma totales de una corrida en una sola moneda explícita, separando subtotales
 * destinados al archivo bancario y a pago manual.
 */
export function calcularTotalesCorrida(
  monedaEsperada: MonedaCodigo,
  items: readonly {
    moneda: MonedaCodigo;
    rendimientoBruto: Decimal | string;
    retencionIr: Decimal | string;
    netoAPagar: Decimal | string;
    estado: EstadoItemCorridaCodigo;
  }[],
): TotalesCorridaResultado {
  let totalBruto = CERO;
  let totalRetencionIr = CERO;
  let totalNeto = CERO;
  let totalNetoBanco = CERO;
  let totalNetoManual = CERO;
  let cantidadBanco = 0;
  let cantidadManuales = 0;

  for (const item of items) {
    if (item.moneda !== monedaEsperada) {
      throw new ErrorAbonos(
        `No se pueden mezclar monedas (${monedaEsperada} y ${item.moneda}) en la misma corrida.`,
        "MONEDA_MIXTA",
        400,
      );
    }

    const bruto = new Prisma.Decimal(item.rendimientoBruto).toDecimalPlaces(2, MODO_REDONDEO);
    const retencion = new Prisma.Decimal(item.retencionIr).toDecimalPlaces(2, MODO_REDONDEO);
    const neto = new Prisma.Decimal(item.netoAPagar).toDecimalPlaces(2, MODO_REDONDEO);

    totalBruto = totalBruto.add(bruto);
    totalRetencionIr = totalRetencionIr.add(retencion);
    totalNeto = totalNeto.add(neto);

    if (item.estado === "MANUAL") {
      cantidadManuales += 1;
      totalNetoManual = totalNetoManual.add(neto);
    } else {
      cantidadBanco += 1;
      totalNetoBanco = totalNetoBanco.add(neto);
    }
  }

  return {
    totalBruto: totalBruto.toDecimalPlaces(2, MODO_REDONDEO),
    totalRetencionIr: totalRetencionIr.toDecimalPlaces(2, MODO_REDONDEO),
    totalNeto: totalNeto.toDecimalPlaces(2, MODO_REDONDEO),
    cantidadItems: items.length,
    cantidadBanco,
    cantidadManuales,
    totalNetoBanco: totalNetoBanco.toDecimalPlaces(2, MODO_REDONDEO),
    totalNetoManual: totalNetoManual.toDecimalPlaces(2, MODO_REDONDEO),
  };
}

/**
 * Enmascara una cuenta bancaria dejando solo los últimos 4 caracteres visibles,
 * siguiendo el formato de la vista de corrida (`BCP ···4411`).
 */
export function enmascararCuentaBancaria(
  banco: string | null | undefined,
  numero: string | null | undefined,
): string | null {
  const numeroLimpio = (numero ?? "").trim();
  if (!numeroLimpio) {
    return null;
  }
  const soloAlfanum = numeroLimpio.replace(/[^a-zA-Z0-9]/g, "");
  const ultimos = soloAlfanum.length <= 4 ? soloAlfanum : soloAlfanum.slice(-4);
  const bancoLimpio = (banco ?? "").trim();
  return bancoLimpio ? `${bancoLimpio} ···${ultimos}` : `···${ultimos}`;
}

export function inferirTipoDocumento(documentoEnmascarado: string): "DNI" | "RUC" | "OTRO" {
  const texto = documentoEnmascarado.trim().toUpperCase();
  if (texto.startsWith("DNI")) {
    return "DNI";
  }
  if (texto.startsWith("RUC")) {
    return "RUC";
  }
  return "OTRO";
}

/**
 * Determina el estado agregado de una corrida después de marcar uno o varios ítems como pagados.
 */
export function calcularEstadoCorridaTrasPago(
  estadosItems: readonly EstadoItemCorridaCodigo[],
): EstadoCorridaPagosCodigo {
  if (estadosItems.length === 0) {
    return "ENVIADO_BANCO";
  }
  const pagados = estadosItems.filter((estado) => estado === "PAGADO").length;
  if (pagados === estadosItems.length) {
    return "PAGADA";
  }
  if (pagados > 0) {
    return "PAGADA_PARCIAL";
  }
  return "ENVIADO_BANCO";
}

/**
 * Verifica que quien prepara la corrida no sea la misma persona que la aprueba.
 */
export function cumpleDobleControl(preparadoPorId: string, aprobadorId: string): boolean {
  return (
    preparadoPorId.trim().length > 0 &&
    aprobadorId.trim().length > 0 &&
    preparadoPorId !== aprobadorId
  );
}
