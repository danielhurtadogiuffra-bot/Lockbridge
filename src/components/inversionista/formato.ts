import { Prisma } from "@prisma/client";
import type { Decimal, EstadoFondoCodigo, MonedaCodigo, TipoRentaCodigo } from "@/lib/fondos";

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "set",
  "oct",
  "nov",
  "dic",
] as const;

const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const MIL = new Prisma.Decimal(1000);
const MILLON = new Prisma.Decimal(1000000);

function aDecimal(valor: Decimal | string | number): Decimal {
  return valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor);
}

function agregarSeparadorMiles(parteEntera: string): string {
  return parteEntera.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function simboloMoneda(moneda: MonedaCodigo): string {
  return moneda === "PEN" ? "S/" : "US$";
}

export function nombreMoneda(moneda: MonedaCodigo): string {
  return moneda === "PEN" ? "soles (PEN)" : "dólares (USD)";
}

export function formatearNumeroDecimal(valor: Decimal | string | number, decimales = 2): string {
  const decimal = aDecimal(valor).toDecimalPlaces(decimales, MODO_REDONDEO);
  const esNegativo = decimal.isNegative();
  const textoAbs = decimal.abs().toFixed(decimales);
  const [entero = "0", fraccion] = textoAbs.split(".");
  const enteroFormateado = agregarSeparadorMiles(entero);
  const signo = esNegativo ? "-" : "";

  return fraccion !== undefined && decimales > 0
    ? `${signo}${enteroFormateado}.${fraccion}`
    : `${signo}${enteroFormateado}`;
}

export function formatearMonto(
  valor: Decimal | string | number,
  moneda: MonedaCodigo,
  opciones?: { decimales?: number; mostrarSigno?: boolean },
): string {
  const decimales = opciones?.decimales ?? 2;
  const decimal = aDecimal(valor).toDecimalPlaces(decimales, MODO_REDONDEO);
  const esNegativo = decimal.isNegative();
  const textoAbs = decimal.abs().toFixed(decimales);
  const [entero = "0", fraccion] = textoAbs.split(".");
  const numero =
    fraccion !== undefined && decimales > 0
      ? `${agregarSeparadorMiles(entero)}.${fraccion}`
      : agregarSeparadorMiles(entero);
  const prefijoSigno = esNegativo ? "-" : opciones?.mostrarSigno && decimal.gt(0) ? "+" : "";

  return `${prefijoSigno}${simboloMoneda(moneda)} ${numero}`;
}

export function formatearMontoCorto(
  valor: Decimal | string | number,
  moneda: MonedaCodigo,
): string {
  const decimal = aDecimal(valor);
  const abs = decimal.abs();
  const signo = decimal.isNegative() ? "-" : "";
  const simbolo = simboloMoneda(moneda);

  if (abs.gte(MILLON)) {
    return `${signo}${simbolo} ${abs.div(MILLON).toFixed(2)} M`;
  }
  if (abs.gte(MIL)) {
    return `${signo}${simbolo} ${abs.div(MIL).toFixed(1)} K`;
  }
  return `${signo}${simbolo} ${abs.toFixed(0)}`;
}

export function formatearPorcentaje(
  valor: Decimal | string | number,
  opciones?: { decimales?: number; mostrarSigno?: boolean },
): string {
  const decimales = opciones?.decimales ?? 1;
  const decimal = aDecimal(valor).toDecimalPlaces(decimales, MODO_REDONDEO);
  const prefijo = decimal.isNegative() ? "-" : opciones?.mostrarSigno && decimal.gt(0) ? "+" : "";

  return `${prefijo}${decimal.abs().toFixed(decimales)} %`;
}

export function formatearFechaCorta(fecha: Date): string {
  const dia = fecha.getUTCDate();
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "";
  const anio = fecha.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearFechaDiaMes(fecha: Date): string {
  const dia = fecha.getUTCDate();
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "";
  return `${dia} ${mes}`;
}

export function formatearMesAnioCorto(fecha: Date): string {
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "";
  const anioCorto = String(fecha.getUTCFullYear()).slice(-2);
  return `${mes} ${anioCorto}`;
}

export function etiquetaTipoRenta(tipoRenta: TipoRentaCodigo): string {
  return tipoRenta === "FIJA" ? "Renta fija" : "Renta variable";
}

export function etiquetaEstadoFondo(estado: EstadoFondoCodigo): string {
  switch (estado) {
    case "ACTIVO":
      return "Activo";
    case "EN_CAPTACION":
      return "En captación";
    case "EN_LIQUIDACION":
      return "En liquidación";
    case "LIQUIDADO":
      return "Liquidado";
  }
}

export function formatearTasaObjetivo(
  tasaObjetivo: Decimal | string | number,
  tipoRenta: TipoRentaCodigo,
): string {
  const tipo = tipoRenta === "FIJA" ? "fija" : "variable";
  return `${formatearPorcentaje(tasaObjetivo, { decimales: 1 })} ${tipo}`;
}
