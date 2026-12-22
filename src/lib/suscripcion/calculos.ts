import { Prisma } from "@prisma/client";
import type { TipoDocumentoSuscripcion } from "../../integrations/firma";
import {
  ErrorSuscripcion,
  type EstadoFondoSuscripcion,
  type EstadoSolicitudSuscripcion,
  type MonedaSuscripcion,
} from "./types";

const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const CERO = new Prisma.Decimal(0);
const PATRON_MONTO_DECIMAL = /^\d+(\.\d{1,2})?$/;
const PATRON_VALOR_CUOTA_DECIMAL = /^\d+(\.\d{1,8})?$/;
const PATRON_FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_CARACTER_CONTROL = /[\x00-\x1f\x7f]/;
const PATRON_UNIDAD_WINDOWS = /^[a-zA-Z]:/;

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

const MESES_LARGOS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

function agregarSeparadorMiles(parteEntera: string): string {
  return parteEntera.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function simboloMonedaSuscripcion(moneda: MonedaSuscripcion): string {
  return moneda === "PEN" ? "S/" : "US$";
}

export function nombreMonedaSuscripcion(moneda: MonedaSuscripcion): string {
  return moneda === "PEN" ? "soles (PEN)" : "dólares estadounidenses (USD)";
}

export function formatearMontoSuscripcion(
  valor: Prisma.Decimal | string | number,
  moneda: MonedaSuscripcion,
  decimales = 2,
): string {
  const decimal = (
    valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor)
  ).toDecimalPlaces(decimales, MODO_REDONDEO);
  const negativo = decimal.isNegative();
  const abs = decimal.abs().toFixed(decimales);
  const [entero = "0", fraccion] = abs.split(".");
  const cuerpo =
    fraccion !== undefined && decimales > 0
      ? `${agregarSeparadorMiles(entero)}.${fraccion}`
      : agregarSeparadorMiles(entero);
  return `${negativo ? "-" : ""}${simboloMonedaSuscripcion(moneda)} ${cuerpo}`;
}

export function formatearCuotasSuscripcion(
  valor: Prisma.Decimal | string | number,
  decimales = 4,
): string {
  const decimal = (
    valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor)
  ).toDecimalPlaces(decimales, MODO_REDONDEO);
  const [entero = "0", fraccion] = decimal.toFixed(decimales).split(".");
  return fraccion !== undefined && decimales > 0
    ? `${agregarSeparadorMiles(entero)}.${fraccion}`
    : agregarSeparadorMiles(entero);
}

export function formatearPorcentajeSuscripcion(
  valor: Prisma.Decimal | string | number,
  decimales = 1,
): string {
  const decimal = (
    valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor)
  ).toDecimalPlaces(decimales, MODO_REDONDEO);
  return `${decimal.toFixed(decimales)} %`;
}

export function formatearFechaCortaSuscripcion(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  const dia = d.getUTCDate();
  const mes = MESES_CORTOS[d.getUTCMonth()] ?? "";
  const anio = d.getUTCFullYear();
  return `${dia} ${mes} ${anio}`;
}

export function formatearFechaLegalSuscripcion(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return "—";
  }
  const dia = d.getUTCDate();
  const mes = MESES_LARGOS[d.getUTCMonth()] ?? "";
  const anio = d.getUTCFullYear();
  return `${dia} de ${mes} de ${anio}`;
}

export function esFondoAbiertoParaSuscripcion(
  estado: EstadoFondoSuscripcion,
  publicado: boolean,
): boolean {
  return (estado === "EN_CAPTACION" || estado === "ACTIVO") && publicado;
}

export function validarFondoAbiertoYPublicado(fondo: {
  nombre: string;
  estado: EstadoFondoSuscripcion;
  fichaPublica: {
    publicado: boolean;
    montoMinimo: Prisma.Decimal | string;
    moneda: MonedaSuscripcion;
  } | null;
}): void {
  if (!fondo.fichaPublica || !fondo.fichaPublica.publicado) {
    throw new ErrorSuscripcion(
      `El fondo ${fondo.nombre} no tiene ficha publicada disponible para nuevas suscripciones.`,
      "FONDO_NO_DISPONIBLE",
      409,
      "fondoCodigo",
    );
  }
  if (fondo.estado !== "EN_CAPTACION" && fondo.estado !== "ACTIVO") {
    throw new ErrorSuscripcion(
      `El fondo ${fondo.nombre} no está abierto para recibir nuevas suscripciones.`,
      "FONDO_NO_DISPONIBLE",
      409,
      "fondoCodigo",
    );
  }
}

export function normalizarEntradaNumerica(valor: unknown): string {
  if (valor instanceof Prisma.Decimal) {
    return valor.toFixed();
  }
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) {
      return "";
    }
    return String(valor);
  }
  if (typeof valor === "string") {
    return valor.trim().replaceAll(",", "").replace(/\s+/g, "");
  }
  return "";
}

export function validarMontoSuscripcion(params: {
  monto: unknown;
  monedaFondo: MonedaSuscripcion;
  monedaSolicitada?: string | null;
  montoMinimo: Prisma.Decimal | string;
}): Prisma.Decimal {
  if (params.monedaSolicitada && params.monedaSolicitada !== params.monedaFondo) {
    throw new ErrorSuscripcion(
      `La moneda de la suscripción debe coincidir con la moneda del fondo (${params.monedaFondo}).`,
      "MONTO_INVALIDO",
      400,
      "moneda",
    );
  }

  const limpio = normalizarEntradaNumerica(params.monto);
  if (!limpio || !PATRON_MONTO_DECIMAL.test(limpio)) {
    throw new ErrorSuscripcion(
      "Ingresa un monto válido con hasta dos decimales.",
      "MONTO_INVALIDO",
      400,
      "monto",
    );
  }

  const montoDecimal = new Prisma.Decimal(limpio).toDecimalPlaces(2, MODO_REDONDEO);
  if (montoDecimal.lte(CERO)) {
    throw new ErrorSuscripcion(
      "El monto a suscribir debe ser mayor a cero.",
      "MONTO_INVALIDO",
      400,
      "monto",
    );
  }

  const minimoDecimal = (
    params.montoMinimo instanceof Prisma.Decimal
      ? params.montoMinimo
      : new Prisma.Decimal(params.montoMinimo)
  ).toDecimalPlaces(2, MODO_REDONDEO);

  if (montoDecimal.lt(minimoDecimal)) {
    throw new ErrorSuscripcion(
      `El monto mínimo para suscribir en este fondo es ${formatearMontoSuscripcion(minimoDecimal, params.monedaFondo)}.`,
      "MONTO_INVALIDO",
      400,
      "monto",
    );
  }

  return montoDecimal;
}

export function validarValorCuotaSuscripcion(valor: unknown): Prisma.Decimal {
  const limpio = normalizarEntradaNumerica(valor);
  if (!limpio || !PATRON_VALOR_CUOTA_DECIMAL.test(limpio)) {
    throw new ErrorSuscripcion(
      "Ingresa un valor cuota positivo con hasta ocho decimales.",
      "VALOR_CUOTA_INVALIDO",
      400,
      "valorCuotaUsado",
    );
  }

  const decimal = new Prisma.Decimal(limpio).toDecimalPlaces(8, MODO_REDONDEO);
  if (decimal.lte(CERO)) {
    throw new ErrorSuscripcion(
      "El valor cuota debe ser mayor a cero.",
      "VALOR_CUOTA_INVALIDO",
      400,
      "valorCuotaUsado",
    );
  }
  return decimal;
}

export function calcularCuotasEmitidas(
  monto: Prisma.Decimal | string,
  valorCuotaUsado: Prisma.Decimal | string,
): Prisma.Decimal {
  const montoDecimal = monto instanceof Prisma.Decimal ? monto : new Prisma.Decimal(monto);
  const vcDecimal =
    valorCuotaUsado instanceof Prisma.Decimal
      ? valorCuotaUsado
      : new Prisma.Decimal(valorCuotaUsado);

  if (montoDecimal.lte(CERO)) {
    throw new ErrorSuscripcion("El monto del aporte debe ser mayor a cero.", "MONTO_INVALIDO", 400);
  }
  if (vcDecimal.lte(CERO)) {
    throw new ErrorSuscripcion(
      "El valor cuota debe ser mayor a cero para calcular las cuotas.",
      "VALOR_CUOTA_INVALIDO",
      400,
    );
  }

  return montoDecimal.div(vcDecimal).toDecimalPlaces(8, MODO_REDONDEO);
}

export function validarFechaAporte(fechaCruda: unknown): Date {
  if (typeof fechaCruda !== "string" || !PATRON_FECHA_ISO.test(fechaCruda.trim())) {
    throw new ErrorSuscripcion(
      "Selecciona una fecha de aporte válida (AAAA-MM-DD).",
      "FECHA_INVALIDA",
      400,
      "fechaAporte",
    );
  }
  const texto = fechaCruda.trim();
  const [anioStr, mesStr, diaStr] = texto.split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    throw new ErrorSuscripcion(
      "La fecha de aporte indicada no existe en el calendario.",
      "FECHA_INVALIDA",
      400,
      "fechaAporte",
    );
  }
  return fecha;
}

export function generarCodigoReferenciaAporte(codigoFondo: string, sufijo: string): string {
  const fondoLimpio = codigoFondo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
  const sufijoLimpio = sufijo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return `LB-${fondoLimpio || "FONDO"}-${sufijoLimpio || "000000"}`;
}

export function validarClaveRutaSuscripcion(ruta: string): string {
  if (typeof ruta !== "string" || ruta.trim().length === 0) {
    throw new ErrorSuscripcion("La ruta del documento no es válida.", "RUTA_INVALIDA", 400);
  }
  if (PATRON_CARACTER_CONTROL.test(ruta)) {
    throw new ErrorSuscripcion(
      "La ruta del documento contiene caracteres no permitidos.",
      "RUTA_INVALIDA",
      400,
    );
  }
  if (ruta.includes("\\")) {
    throw new ErrorSuscripcion(
      "La ruta del documento no puede contener barras invertidas.",
      "RUTA_INVALIDA",
      400,
    );
  }
  if (ruta.startsWith("/") || PATRON_UNIDAD_WINDOWS.test(ruta)) {
    throw new ErrorSuscripcion(
      "La ruta del documento debe ser relativa al almacenamiento privado.",
      "RUTA_INVALIDA",
      400,
    );
  }
  const segmentos = ruta.split("/");
  if (segmentos.length < 3 || segmentos[0] !== "suscripciones") {
    throw new ErrorSuscripcion(
      "La ruta del documento debe ubicarse dentro de suscripciones/.",
      "RUTA_INVALIDA",
      400,
    );
  }
  for (const segmento of segmentos) {
    if (segmento.length === 0 || segmento === "." || segmento === "..") {
      throw new ErrorSuscripcion(
        "La ruta del documento contiene segmentos de navegación no permitidos.",
        "RUTA_INVALIDA",
        400,
      );
    }
  }
  return segmentos.join("/");
}

export function construirNombreArchivoDocumento(
  tipo: TipoDocumentoSuscripcion,
  codigoFondo: string,
  codigoReferenciaAporte: string,
): string {
  const fondoSlug = codigoFondo
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const refSlug = codigoReferenciaAporte
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const prefijo =
    tipo === "CONTRATO_SUSCRIPCION"
      ? "contrato-suscripcion"
      : tipo === "DECLARACION_JURADA_PARTICIPE"
        ? "declaracion-jurada-participe"
        : "constancia-reglamento";
  return `${prefijo}-${fondoSlug || "fondo"}-${refSlug || "doc"}.pdf`;
}

export function construirContentDispositionSuscripcion(nombreArchivo: string): string {
  const limpio = nombreArchivo
    .replace(/[\r\n"\\]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(0, 120);
  const final = limpio.endsWith(".pdf") ? limpio : `${limpio || "documento"}.pdf`;
  return `attachment; filename="${final}"; filename*=UTF-8''${encodeURIComponent(final)}`;
}

export function puedeTransicionarEstadoSolicitud(
  actual: EstadoSolicitudSuscripcion,
  destino: "PENDIENTE_APORTE" | "CONFIRMADA" | "OBSERVADA" | "ANULADA",
): boolean {
  if (destino === "PENDIENTE_APORTE") {
    return actual === "PENDIENTE_FIRMA" || actual === "BORRADOR_DOCUMENTOS";
  }
  if (destino === "CONFIRMADA") {
    return actual === "PENDIENTE_APORTE";
  }
  if (destino === "OBSERVADA") {
    return actual === "PENDIENTE_FIRMA" || actual === "PENDIENTE_APORTE";
  }
  if (destino === "ANULADA") {
    return (
      actual === "BORRADOR_DOCUMENTOS" ||
      actual === "PENDIENTE_FIRMA" ||
      actual === "PENDIENTE_APORTE" ||
      actual === "OBSERVADA"
    );
  }
  return false;
}

export function enmascararDocumentoCliente(
  tipoDocumento: string | null | undefined,
  numeroDocumento: string | null | undefined,
): string {
  const num = (numeroDocumento ?? "").replace(/\s+/g, "");
  if (!num) {
    return "Sin documento";
  }
  const tipo = (tipoDocumento ?? "DOC").toUpperCase();
  if (num.length <= 4) {
    return `${tipo} ····${num}`;
  }
  const ultimos = num.slice(-4);
  if (tipo === "RUC" && num.length >= 11) {
    return `RUC ${num.slice(0, 2)}······${num.slice(-3)}`;
  }
  return `${tipo} ····${ultimos}`;
}
