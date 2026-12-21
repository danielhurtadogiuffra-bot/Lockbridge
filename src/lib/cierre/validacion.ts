import { Prisma } from "@prisma/client";
import type { Decimal, MonedaCodigo } from "../fondos/types";
import { ErrorCierre } from "./types";

const PATRON_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const PATRON_DECIMAL = /^[+-]?\d+(?:\.\d+)?$/;
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const CERO = new Prisma.Decimal(0);

const MAX_OBSERVACIONES = 1500;
const MIN_MOTIVO_AJUSTE = 10;
const MAX_MOTIVO_AJUSTE = 1000;
const MAX_COMENTARIO_FLUJO = 1000;

export function validarMesCierre(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorCierre("VALIDACION", "Ingresa un mes válido con formato AAAA-MM.");
  }
  const limpio = valor.trim();
  if (!PATRON_MES.test(limpio)) {
    throw new ErrorCierre(
      "VALIDACION",
      "Ingresa un mes válido con formato AAAA-MM (por ejemplo, 2026-11).",
    );
  }
  return limpio;
}

export function validarMonedaFondo(
  monedaSolicitada: unknown,
  monedaFondo: MonedaCodigo,
): MonedaCodigo {
  if (monedaSolicitada === undefined || monedaSolicitada === null || monedaSolicitada === "") {
    return monedaFondo;
  }
  if (monedaSolicitada !== "PEN" && monedaSolicitada !== "USD") {
    throw new ErrorCierre("VALIDACION", "La moneda debe ser PEN o USD.");
  }
  if (monedaSolicitada !== monedaFondo) {
    throw new ErrorCierre(
      "VALIDACION",
      `La moneda debe coincidir con la moneda del fondo (${monedaFondo}).`,
    );
  }
  return monedaFondo;
}

function parsearDecimalEstricto(valor: unknown, campo: string): Decimal {
  if (valor instanceof Prisma.Decimal) {
    if (!valor.isFinite()) {
      throw new ErrorCierre("VALIDACION", `Ingresa un valor numérico válido en ${campo}.`);
    }
    return valor;
  }

  if (typeof valor !== "string") {
    throw new ErrorCierre(
      "VALIDACION",
      `Ingresa ${campo} como texto numérico decimal (por ejemplo, 1250000.00).`,
    );
  }

  const sinEspacios = valor.trim().replace(/\s+/g, "").replace(/,/g, "");
  if (!sinEspacios || !PATRON_DECIMAL.test(sinEspacios)) {
    throw new ErrorCierre(
      "VALIDACION",
      `Ingresa un número decimal válido en ${campo} (usa punto para decimales).`,
    );
  }

  try {
    const decimal = new Prisma.Decimal(sinEspacios);
    if (!decimal.isFinite()) {
      throw new Error("no finito");
    }
    return decimal;
  } catch {
    throw new ErrorCierre("VALIDACION", `Ingresa un número decimal válido en ${campo}.`);
  }
}

export function validarPatrimonioNeto(valor: unknown): Decimal {
  const decimal = parsearDecimalEstricto(valor, "el patrimonio neto");
  if (decimal.isNegative()) {
    throw new ErrorCierre("VALIDACION", "El patrimonio neto no puede ser negativo.");
  }
  if (decimal.decimalPlaces() > 2) {
    throw new ErrorCierre("VALIDACION", "El patrimonio neto admite hasta 2 decimales.");
  }
  const redondeado = decimal.toDecimalPlaces(2, MODO_REDONDEO);
  if (redondeado.abs().gte(new Prisma.Decimal("10000000000000000"))) {
    throw new ErrorCierre("VALIDACION", "El patrimonio neto supera el límite permitido.");
  }
  return redondeado;
}

export function validarNumeroCuotas(valor: unknown): Decimal {
  const decimal = parsearDecimalEstricto(valor, "el número de cuotas");
  if (decimal.lte(CERO)) {
    throw new ErrorCierre(
      "VALIDACION",
      "El número de cuotas debe ser mayor a cero para calcular el valor cuota.",
    );
  }
  if (decimal.decimalPlaces() > 8) {
    throw new ErrorCierre("VALIDACION", "El número de cuotas admite hasta 8 decimales.");
  }
  const redondeado = decimal.toDecimalPlaces(8, MODO_REDONDEO);
  if (redondeado.abs().gte(new Prisma.Decimal("10000000000"))) {
    throw new ErrorCierre("VALIDACION", "El número de cuotas supera el límite permitido.");
  }
  return redondeado;
}

export function validarMontoFlujo(valor: unknown, campo: string): Decimal {
  const decimal = parsearDecimalEstricto(valor, campo);
  if (decimal.decimalPlaces() > 2) {
    throw new ErrorCierre("VALIDACION", `El monto de ${campo} admite hasta 2 decimales.`);
  }
  const redondeado = decimal.toDecimalPlaces(2, MODO_REDONDEO);
  if (redondeado.abs().gte(new Prisma.Decimal("10000000000000000"))) {
    throw new ErrorCierre("VALIDACION", `El monto de ${campo} supera el límite permitido.`);
  }
  return redondeado;
}

export function validarObservaciones(valor: unknown): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorCierre("VALIDACION", "Las observaciones deben enviarse como texto.");
  }
  const limpio = valor.trim();
  if (!limpio) {
    return null;
  }
  if (limpio.length > MAX_OBSERVACIONES) {
    throw new ErrorCierre(
      "VALIDACION",
      `Las observaciones no pueden superar ${MAX_OBSERVACIONES} caracteres.`,
    );
  }
  return limpio;
}

export function validarMotivoAjuste(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorCierre("VALIDACION", "Ingresa el motivo del ajuste auditado.");
  }
  const limpio = valor.trim();
  if (limpio.length < MIN_MOTIVO_AJUSTE) {
    throw new ErrorCierre(
      "VALIDACION",
      `El motivo del ajuste debe tener al menos ${MIN_MOTIVO_AJUSTE} caracteres.`,
    );
  }
  if (limpio.length > MAX_MOTIVO_AJUSTE) {
    throw new ErrorCierre(
      "VALIDACION",
      `El motivo del ajuste no puede superar ${MAX_MOTIVO_AJUSTE} caracteres.`,
    );
  }
  return limpio;
}

export function validarComentarioFlujo(valor: unknown): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorCierre("VALIDACION", "El comentario del mes debe enviarse como texto.");
  }
  const limpio = valor.trim();
  if (!limpio) {
    return null;
  }
  if (limpio.length > MAX_COMENTARIO_FLUJO) {
    throw new ErrorCierre(
      "VALIDACION",
      `El comentario del mes no puede superar ${MAX_COMENTARIO_FLUJO} caracteres.`,
    );
  }
  return limpio;
}

export function exigirIdNoVacio(valor: unknown, campo: string): string {
  if (typeof valor !== "string") {
    throw new ErrorCierre("VALIDACION", `Selecciona ${campo}.`);
  }
  const limpio = valor.trim();
  if (!limpio) {
    throw new ErrorCierre("VALIDACION", `Selecciona ${campo}.`);
  }
  return limpio;
}
