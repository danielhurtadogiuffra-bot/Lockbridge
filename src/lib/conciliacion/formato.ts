import { Prisma } from "@prisma/client";
import { ErrorConciliacion, type MonedaConciliacion } from "./types";

const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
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

function agregarSeparadorMiles(parteEntera: string): string {
  return parteEntera.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function simboloMonedaConciliacion(moneda: MonedaConciliacion): string {
  return moneda === "PEN" ? "S/" : "US$";
}

export function formatearMontoConciliacion(
  valor: Prisma.Decimal | string,
  moneda: MonedaConciliacion,
  opciones?: { conSigno?: boolean },
): string {
  const decimal = (
    valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor)
  ).toDecimalPlaces(2, MODO_REDONDEO);
  const abs = decimal.abs().toFixed(2);
  const [entero = "0", fraccion = "00"] = abs.split(".");
  const cuerpo = `${simboloMonedaConciliacion(moneda)} ${agregarSeparadorMiles(entero)}.${fraccion}`;

  if (decimal.isNegative()) {
    return `− ${cuerpo}`;
  }
  if (opciones?.conSigno && decimal.isPositive()) {
    return `+ ${cuerpo}`;
  }
  return cuerpo;
}

export function formatearFechaCortaConciliacion(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  const dia = d.getUTCDate();
  const mes = MESES_CORTOS[d.getUTCMonth()] ?? "";
  const anio = d.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearFechaHoraLimaCorta(fechaIso: string | null): string {
  if (!fechaIso) {
    return "Sin extractos cargados";
  }
  const d = new Date(fechaIso);
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  // Lima es UTC-5 todo el año (sin horario de verano).
  const lima = new Date(d.getTime() - 5 * 60 * 60 * 1000);
  const dia = lima.getUTCDate();
  const mes = MESES_CORTOS[lima.getUTCMonth()] ?? "";
  const hora = String(lima.getUTCHours()).padStart(2, "0");
  const min = String(lima.getUTCMinutes()).padStart(2, "0");
  return `${dia} ${mes} ${lima.getUTCFullYear()} · ${hora}:${min}`;
}

export function validarDecimalExactoDos(valor: unknown, campo = "monto"): Prisma.Decimal {
  if (valor instanceof Prisma.Decimal) {
    return valor.toDecimalPlaces(2, MODO_REDONDEO);
  }
  if (typeof valor !== "string" || !/^-?\d+(?:\.\d{1,2})?$/.test(valor.trim())) {
    throw new ErrorConciliacion(
      "El monto debe tener formato decimal exacto con hasta dos decimales.",
      "MONTO_INVALIDO",
      400,
      campo,
    );
  }
  return new Prisma.Decimal(valor.trim()).toDecimalPlaces(2, MODO_REDONDEO);
}

export function limpiarNotaConciliacion(valor: unknown): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorConciliacion("La nota de conciliación debe ser texto.", "NOTA_INVALIDA", 400);
  }
  const limpia = valor.trim();
  if (!limpia) {
    return null;
  }
  if (limpia.length > 500) {
    throw new ErrorConciliacion(
      "La nota de conciliación no puede superar los 500 caracteres.",
      "NOTA_INVALIDA",
      400,
      "nota",
    );
  }
  return limpia;
}
