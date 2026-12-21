import { Prisma } from "@prisma/client";
import {
  ESTADOS_ITEM_SOLICITUD,
  ETAPAS_OPERACION,
  MONEDAS_ORIGINACION,
  SIN_FONDO_ID,
  TIPOS_OPERACION_ORIGINACION,
  type EstadoItemSolicitudCodigo,
  type EtapaOperacionCodigo,
  type MonedaOriginacion,
  type TipoOperacionCodigo,
} from "./types";

export class ErrorOriginacion extends Error {
  readonly codigo: string;
  readonly statusHttp: number;

  constructor(mensaje: string, codigo: string, statusHttp = 400) {
    super(mensaje);
    this.name = "ErrorOriginacion";
    this.codigo = codigo;
    this.statusHttp = statusHttp;
  }
}

const REGEX_RUC = /^\d{11}$/;
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONJUNTO_TIPOS = new Set<string>(TIPOS_OPERACION_ORIGINACION);
const CONJUNTO_MONEDAS = new Set<string>(MONEDAS_ORIGINACION);
const CONJUNTO_ETAPAS = new Set<string>(ETAPAS_OPERACION);
const CONJUNTO_ESTADOS_ITEM = new Set<string>(ESTADOS_ITEM_SOLICITUD);

export function validarTextoRequerido(valor: unknown, campo: string, min = 2, max = 160): string {
  if (typeof valor !== "string") {
    throw new ErrorOriginacion(`Ingresa ${campo}.`, "CAMPO_REQUERIDO", 400);
  }
  const limpio = valor.trim().replace(/\s+/g, " ");
  if (limpio.length < min || limpio.length > max) {
    throw new ErrorOriginacion(
      `${campo} debe tener entre ${min} y ${max} caracteres.`,
      "CAMPO_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarTextoOpcional(valor: unknown, campo: string, max = 300): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorOriginacion(`El campo ${campo} no es válido.`, "CAMPO_INVALIDO", 400);
  }
  const limpio = valor.trim().replace(/\s+/g, " ");
  if (!limpio) {
    return null;
  }
  if (limpio.length > max) {
    throw new ErrorOriginacion(
      `${campo} no puede superar los ${max} caracteres.`,
      "CAMPO_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarRuc(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorOriginacion("Ingresa el RUC del originador (11 dígitos).", "RUC_INVALIDO", 400);
  }
  const limpio = valor.replace(/\s+/g, "");
  if (!REGEX_RUC.test(limpio)) {
    throw new ErrorOriginacion(
      "El RUC debe tener exactamente 11 dígitos numéricos.",
      "RUC_INVALIDO",
      400,
    );
  }
  return limpio;
}

export function validarCorreoContacto(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorOriginacion("Ingresa un correo de contacto válido.", "CORREO_INVALIDO", 400);
  }
  const limpio = valor.trim().toLowerCase();
  if (!REGEX_CORREO.test(limpio) || limpio.length > 254) {
    throw new ErrorOriginacion("Ingresa un correo de contacto válido.", "CORREO_INVALIDO", 400);
  }
  return limpio;
}

export function validarTipoOperacion(valor: unknown): TipoOperacionCodigo {
  if (typeof valor !== "string" || !CONJUNTO_TIPOS.has(valor)) {
    throw new ErrorOriginacion(
      "Selecciona un tipo de operación válido (Préstamo o Titulización).",
      "TIPO_OPERACION_INVALIDO",
      400,
    );
  }
  return valor as TipoOperacionCodigo;
}

export function validarMonedaOriginacion(valor: unknown): MonedaOriginacion {
  if (typeof valor !== "string" || !CONJUNTO_MONEDAS.has(valor)) {
    throw new ErrorOriginacion("Selecciona una moneda válida (PEN o USD).", "MONEDA_INVALIDA", 400);
  }
  return valor as MonedaOriginacion;
}

export function validarEtapaOperacion(valor: unknown): EtapaOperacionCodigo {
  if (typeof valor !== "string" || !CONJUNTO_ETAPAS.has(valor)) {
    throw new ErrorOriginacion("La etapa indicada no es válida.", "ETAPA_INVALIDA", 400);
  }
  return valor as EtapaOperacionCodigo;
}

export function validarEstadoItemSolicitud(valor: unknown): EstadoItemSolicitudCodigo {
  if (typeof valor !== "string" || !CONJUNTO_ESTADOS_ITEM.has(valor)) {
    throw new ErrorOriginacion("El estado del ítem no es válido.", "ESTADO_ITEM_INVALIDO", 400);
  }
  return valor as EstadoItemSolicitudCodigo;
}

export function parsearDecimalRequerido(valor: unknown, campo: string): Prisma.Decimal {
  if (valor === undefined || valor === null || valor === "") {
    throw new ErrorOriginacion(`Ingresa ${campo}.`, "DECIMAL_REQUERIDO", 400);
  }
  const crudo = String(valor).trim().replace(/,/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(crudo)) {
    throw new ErrorOriginacion(
      `${campo} debe ser un monto numérico válido (máximo 2 decimales).`,
      "DECIMAL_INVALIDO",
      400,
    );
  }
  const decimal = new Prisma.Decimal(crudo);
  if (decimal.lte(0)) {
    throw new ErrorOriginacion(`${campo} debe ser mayor que cero.`, "DECIMAL_INVALIDO", 400);
  }
  return decimal;
}

export function parsearDecimalOpcional(
  valor: unknown,
  campo: string,
  opciones?: { permitirNegativo?: boolean; max?: number; decimales?: number },
): Prisma.Decimal | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  const texto = String(valor).trim().replace(/,/g, "");
  if (!texto) {
    return null;
  }
  const maxDec = opciones?.decimales ?? 2;
  const patron = new RegExp(`^-?\\d+(\\.\\d{1,${maxDec}})?$`);
  if (!patron.test(texto)) {
    throw new ErrorOriginacion(
      `${campo} debe ser un número válido (máximo ${maxDec} decimales).`,
      "DECIMAL_INVALIDO",
      400,
    );
  }
  const decimal = new Prisma.Decimal(texto);
  if (!opciones?.permitirNegativo && decimal.lt(0)) {
    throw new ErrorOriginacion(`${campo} no puede ser negativo.`, "DECIMAL_INVALIDO", 400);
  }
  if (opciones?.max !== undefined && decimal.gt(opciones.max)) {
    throw new ErrorOriginacion(
      `${campo} no puede superar ${opciones.max}.`,
      "DECIMAL_INVALIDO",
      400,
    );
  }
  return decimal;
}

export function parsearEnteroOpcional(valor: unknown, campo: string): number | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  const texto = String(valor).trim();
  if (!texto) {
    return null;
  }
  if (!/^\d+$/.test(texto)) {
    throw new ErrorOriginacion(
      `${campo} debe ser un número entero positivo.`,
      "ENTERO_INVALIDO",
      400,
    );
  }
  const numero = Number.parseInt(texto, 10);
  if (numero <= 0 || numero > 600) {
    throw new ErrorOriginacion(`${campo} debe estar entre 1 y 600.`, "ENTERO_INVALIDO", 400);
  }
  return numero;
}

export function normalizarFondoIdParam(valor: unknown): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorOriginacion("El identificador del fondo no es válido.", "FONDO_INVALIDO", 400);
  }
  const limpio = valor.trim();
  if (!limpio || limpio === SIN_FONDO_ID) {
    return null;
  }
  return limpio;
}

export function validarRatingInterno(valor: unknown): string | null {
  const limpio = validarTextoOpcional(valor, "El rating interno", 16);
  if (!limpio) {
    return null;
  }
  return limpio.toUpperCase();
}
