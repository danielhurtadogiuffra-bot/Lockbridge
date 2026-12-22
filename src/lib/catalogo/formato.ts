import { Prisma } from "@prisma/client";
import type { MonedaCatalogo } from "./types";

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

function agregarSeparadorMiles(parteEntera: string): string {
  return parteEntera.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function simboloMonedaCatalogo(moneda: MonedaCatalogo): string {
  return moneda === "PEN" ? "S/" : "US$";
}

export function nombreMonedaCatalogo(moneda: MonedaCatalogo): string {
  return moneda === "PEN" ? "soles (PEN)" : "dólares (USD)";
}

export function formatearMontoCatalogo(
  valor: Prisma.Decimal | string | number,
  moneda: MonedaCatalogo,
  decimales = 2,
): string {
  const decimal = (
    valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor)
  ).toDecimalPlaces(decimales, MODO_REDONDEO);
  const negativo = decimal.isNegative();
  const abs = decimal.abs().toFixed(decimales);
  const [entero = "0", fraccion] = abs.split(".");
  const numero =
    fraccion !== undefined && decimales > 0
      ? `${agregarSeparadorMiles(entero)}.${fraccion}`
      : agregarSeparadorMiles(entero);
  return `${negativo ? "-" : ""}${simboloMonedaCatalogo(moneda)} ${numero}`;
}

export function formatearPorcentajeCatalogo(
  valor: Prisma.Decimal | string | number,
  decimales = 2,
): string {
  const decimal = (
    valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor)
  ).toDecimalPlaces(decimales, MODO_REDONDEO);
  return `${decimal.toFixed(decimales)} %`;
}

export function formatearFechaCortaCatalogo(fechaIso: string): string {
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  const dia = fecha.getUTCDate();
  const mes = MESES_CORTOS[fecha.getUTCMonth()] ?? "";
  const anio = fecha.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearTamanoArchivoCatalogo(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${new Prisma.Decimal(bytes).div(1024).toDecimalPlaces(1, MODO_REDONDEO).toFixed(1)} KB`;
  }
  return `${new Prisma.Decimal(bytes)
    .div(1024 * 1024)
    .toDecimalPlaces(2, MODO_REDONDEO)
    .toFixed(2)} MB`;
}
