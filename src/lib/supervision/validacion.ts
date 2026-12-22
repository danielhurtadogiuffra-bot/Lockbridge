import { Prisma } from "@prisma/client";
import {
  ESTADOS_GARANTIA_PROYECTO,
  ESTADOS_REVISION_REPORTE,
  type EstadoGarantiaProyectoCodigo,
  type EstadoRevisionReporteOriginadorCodigo,
  ErrorSupervision,
  type MonedaSupervision,
  TIPOS_GARANTIA_PROYECTO,
  type TipoGarantiaProyectoCodigo,
} from "./types";

const PATRON_FECHA_SOLA = /^\d{4}-\d{2}-\d{2}$/;
const PATRON_PERIODO_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const PATRON_DECIMAL = /^-?\d+(?:\.\d{1,2})?$/;

const CONJUNTO_MONEDAS = new Set<string>(["PEN", "USD"]);
const CONJUNTO_TIPOS_GARANTIA = new Set<string>(TIPOS_GARANTIA_PROYECTO);
const CONJUNTO_ESTADOS_GARANTIA = new Set<string>(ESTADOS_GARANTIA_PROYECTO);
const CONJUNTO_ESTADOS_REPORTE = new Set<string>(ESTADOS_REVISION_REPORTE);

function limpiarTexto(valor: unknown, campo: string, min: number, max: number): string {
  if (typeof valor !== "string") {
    throw new ErrorSupervision(`Ingresa un valor válido para ${campo}.`, "VALIDACION", 400);
  }
  const limpio = valor.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "").trim();
  if (limpio.length < min || limpio.length > max) {
    throw new ErrorSupervision(
      `${campo} debe tener entre ${min} y ${max} caracteres.`,
      "VALIDACION",
      400,
    );
  }
  return limpio;
}

function limpiarTextoOpcional(valor: unknown, campo: string, max: number): string | null {
  if (valor === undefined || valor === null || valor === "") {
    return null;
  }
  if (typeof valor !== "string") {
    throw new ErrorSupervision(`Ingresa un valor válido para ${campo}.`, "VALIDACION", 400);
  }
  const limpio = valor.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "").trim();
  if (!limpio) {
    return null;
  }
  if (limpio.length > max) {
    throw new ErrorSupervision(`${campo} no puede superar ${max} caracteres.`, "VALIDACION", 400);
  }
  return limpio;
}

export function parsearDecimalEstricto(valor: unknown, campo: string): Prisma.Decimal {
  const texto =
    typeof valor === "number"
      ? String(valor)
      : typeof valor === "string"
        ? valor.trim().replace(/,/g, "")
        : valor instanceof Prisma.Decimal
          ? valor.toString()
          : "";

  if (!texto || !PATRON_DECIMAL.test(texto)) {
    throw new ErrorSupervision(
      `Ingresa un número válido para ${campo} (hasta 2 decimales).`,
      "VALIDACION",
      400,
    );
  }
  return new Prisma.Decimal(texto).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function parsearDecimalOpcional(valor: unknown, campo: string): Prisma.Decimal | null {
  if (valor === undefined || valor === null || valor === "") {
    return null;
  }
  return parsearDecimalEstricto(valor, campo);
}

export function parsearFechaCalendario(valor: unknown, campo: string): Date {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      throw new ErrorSupervision(`La fecha de ${campo} no es válida.`, "VALIDACION", 400);
    }
    return new Date(Date.UTC(valor.getUTCFullYear(), valor.getUTCMonth(), valor.getUTCDate()));
  }

  if (typeof valor !== "string" || !valor.trim()) {
    throw new ErrorSupervision(`Ingresa la fecha de ${campo}.`, "VALIDACION", 400);
  }

  const texto = valor.trim();
  if (PATRON_FECHA_SOLA.test(texto)) {
    const fecha = new Date(`${texto}T00:00:00.000Z`);
    if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
      throw new ErrorSupervision(`La fecha de ${campo} no es válida.`, "VALIDACION", 400);
    }
    return fecha;
  }

  const fechaIso = new Date(texto);
  if (Number.isNaN(fechaIso.getTime())) {
    throw new ErrorSupervision(`La fecha de ${campo} no es válida.`, "VALIDACION", 400);
  }
  return new Date(
    Date.UTC(fechaIso.getUTCFullYear(), fechaIso.getUTCMonth(), fechaIso.getUTCDate()),
  );
}

export function parsearFechaCalendarioOpcional(valor: unknown, campo: string): Date | null {
  if (valor === undefined || valor === null || valor === "") {
    return null;
  }
  return parsearFechaCalendario(valor, campo);
}

export function validarPeriodoMes(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new ErrorSupervision(
      "Selecciona un periodo válido en formato AAAA-MM.",
      "VALIDACION",
      400,
    );
  }
  const limpio = valor.trim();
  if (!PATRON_PERIODO_MES.test(limpio)) {
    throw new ErrorSupervision(
      "El periodo debe tener el formato AAAA-MM (por ejemplo, 2026-11).",
      "VALIDACION",
      400,
    );
  }
  return limpio;
}

export function validarMoneda(valor: unknown, campo = "la moneda"): MonedaSupervision {
  if (typeof valor !== "string" || !CONJUNTO_MONEDAS.has(valor.trim().toUpperCase())) {
    throw new ErrorSupervision(`Selecciona PEN o USD para ${campo}.`, "VALIDACION", 400);
  }
  return valor.trim().toUpperCase() as MonedaSupervision;
}

export interface UmbralesLtvValidados {
  ltvAlertaPct: Prisma.Decimal;
  ltvTopePct: Prisma.Decimal;
}

/**
 * Valida umbrales de LTV configurables por fondo: `0 < alerta < tope <= 100`.
 */
export function validarUmbralesLtv(input: {
  ltvAlertaPct: unknown;
  ltvTopePct: unknown;
}): UmbralesLtvValidados {
  const alerta = parsearDecimalEstricto(input.ltvAlertaPct, "el umbral de alerta de LTV");
  const tope = parsearDecimalEstricto(input.ltvTopePct, "el tope de LTV");

  if (alerta.lte(0)) {
    throw new ErrorSupervision(
      "El umbral de alerta de LTV debe ser mayor que 0 %.",
      "VALIDACION",
      400,
    );
  }
  if (tope.gt(100)) {
    throw new ErrorSupervision("El tope de LTV no puede superar 100 %.", "VALIDACION", 400);
  }
  if (alerta.gte(tope)) {
    throw new ErrorSupervision(
      "El umbral de alerta de LTV debe ser estrictamente menor que el tope de LTV.",
      "VALIDACION",
      400,
    );
  }

  return { ltvAlertaPct: alerta, ltvTopePct: tope };
}

export interface NuevaCuotaValidada {
  numero: number;
  fechaVencimiento: Date;
  capital: Prisma.Decimal;
  interes: Prisma.Decimal;
  moneda: MonedaSupervision;
}

export function validarNuevaCuota(input: {
  numero: unknown;
  fechaVencimiento: unknown;
  capital: unknown;
  interes: unknown;
  moneda: unknown;
}): NuevaCuotaValidada {
  const numeroCrudo =
    typeof input.numero === "number"
      ? input.numero
      : typeof input.numero === "string"
        ? Number.parseInt(input.numero.trim(), 10)
        : Number.NaN;

  if (!Number.isInteger(numeroCrudo) || numeroCrudo < 1 || numeroCrudo > 600) {
    throw new ErrorSupervision(
      "Ingresa un número de cuota entero entre 1 y 600.",
      "VALIDACION",
      400,
    );
  }

  const fechaVencimiento = parsearFechaCalendario(input.fechaVencimiento, "vencimiento");
  const capital = parsearDecimalEstricto(input.capital, "el capital");
  const interes = parsearDecimalEstricto(input.interes, "el interés");

  if (capital.isNegative() || interes.isNegative()) {
    throw new ErrorSupervision(
      "El capital y el interés no pueden ser negativos.",
      "VALIDACION",
      400,
    );
  }
  if (capital.plus(interes).lte(0)) {
    throw new ErrorSupervision(
      "El monto total de la cuota debe ser mayor que cero.",
      "VALIDACION",
      400,
    );
  }

  return {
    numero: numeroCrudo,
    fechaVencimiento,
    capital,
    interes,
    moneda: validarMoneda(input.moneda, "la cuota"),
  };
}

export interface PagoCuotaValidado {
  pagadoEn: Date;
  montoPagado: Prisma.Decimal;
  referenciaPago: string | null;
}

export function validarPagoCuota(input: {
  pagadoEn: unknown;
  montoPagado: unknown;
  referenciaPago?: unknown;
}): PagoCuotaValidado {
  const pagadoEn = parsearFechaCalendario(input.pagadoEn, "pago");
  const montoPagado = parsearDecimalEstricto(input.montoPagado, "el monto pagado");
  if (montoPagado.lte(0)) {
    throw new ErrorSupervision("El monto pagado debe ser mayor que cero.", "VALIDACION", 400);
  }
  return {
    pagadoEn,
    montoPagado,
    referenciaPago: limpiarTextoOpcional(input.referenciaPago, "La referencia de pago", 120),
  };
}

export interface GarantiaValidada {
  tipo: TipoGarantiaProyectoCodigo;
  titulo: string;
  detalle: string;
  moneda: MonedaSupervision | null;
  valorDeclarado: Prisma.Decimal | null;
  tasacionVigente: Prisma.Decimal | null;
  fechaTasacion: Date | null;
  venceTasacionEn: Date | null;
  vencePolizaORenuevaEn: Date | null;
  estado: EstadoGarantiaProyectoCodigo;
  computaEnLtv: boolean;
}

export function validarGarantia(input: {
  tipo: unknown;
  titulo: unknown;
  detalle: unknown;
  moneda?: unknown;
  valorDeclarado?: unknown;
  tasacionVigente?: unknown;
  fechaTasacion?: unknown;
  venceTasacionEn?: unknown;
  vencePolizaORenuevaEn?: unknown;
  estado?: unknown;
  computaEnLtv?: unknown;
}): GarantiaValidada {
  if (typeof input.tipo !== "string" || !CONJUNTO_TIPOS_GARANTIA.has(input.tipo)) {
    throw new ErrorSupervision("Selecciona un tipo de garantía válido.", "VALIDACION", 400);
  }

  const estadoTexto = input.estado === undefined || input.estado === "" ? "VIGENTE" : input.estado;
  if (typeof estadoTexto !== "string" || !CONJUNTO_ESTADOS_GARANTIA.has(estadoTexto)) {
    throw new ErrorSupervision("Selecciona un estado de garantía válido.", "VALIDACION", 400);
  }

  const valorDeclarado = parsearDecimalOpcional(input.valorDeclarado, "el valor declarado");
  const tasacionVigente = parsearDecimalOpcional(input.tasacionVigente, "la tasación vigente");
  if (valorDeclarado && valorDeclarado.isNegative()) {
    throw new ErrorSupervision("El valor declarado no puede ser negativo.", "VALIDACION", 400);
  }
  if (tasacionVigente && tasacionVigente.isNegative()) {
    throw new ErrorSupervision("La tasación vigente no puede ser negativa.", "VALIDACION", 400);
  }

  const moneda =
    input.moneda === undefined || input.moneda === null || input.moneda === ""
      ? null
      : validarMoneda(input.moneda, "la garantía");

  return {
    tipo: input.tipo as TipoGarantiaProyectoCodigo,
    titulo: limpiarTexto(input.titulo, "El título de la garantía", 2, 160),
    detalle: limpiarTexto(input.detalle, "El detalle de la garantía", 2, 1000),
    moneda,
    valorDeclarado,
    tasacionVigente,
    fechaTasacion: parsearFechaCalendarioOpcional(input.fechaTasacion, "tasación"),
    venceTasacionEn: parsearFechaCalendarioOpcional(
      input.venceTasacionEn,
      "vencimiento de tasación",
    ),
    vencePolizaORenuevaEn: parsearFechaCalendarioOpcional(
      input.vencePolizaORenuevaEn,
      "vencimiento o renovación de póliza",
    ),
    estado: estadoTexto as EstadoGarantiaProyectoCodigo,
    computaEnLtv: Boolean(input.computaEnLtv),
  };
}

export interface ReporteOriginadorValidado {
  periodo: string;
  nombre: string;
  subidoPorNombre: string | null;
  estadoRevision: EstadoRevisionReporteOriginadorCodigo;
}

export function validarNuevoReporteOriginador(input: {
  periodo: unknown;
  nombre: unknown;
  subidoPorNombre?: unknown;
  estadoRevision?: unknown;
  tieneArchivo: boolean;
}): ReporteOriginadorValidado {
  const periodo = validarPeriodoMes(input.periodo);
  const nombre = limpiarTexto(input.nombre, "El nombre del reporte", 2, 160);
  const subidoPorNombre = limpiarTextoOpcional(input.subidoPorNombre, "El remitente", 120);

  let estadoRevision: EstadoRevisionReporteOriginadorCodigo = input.tieneArchivo
    ? "POR_REVISAR"
    : "FALTANTE";
  if (input.estadoRevision !== undefined && input.estadoRevision !== "") {
    if (
      typeof input.estadoRevision !== "string" ||
      !CONJUNTO_ESTADOS_REPORTE.has(input.estadoRevision)
    ) {
      throw new ErrorSupervision("Selecciona un estado de revisión válido.", "VALIDACION", 400);
    }
    estadoRevision = input.estadoRevision as EstadoRevisionReporteOriginadorCodigo;
  }

  return { periodo, nombre, subidoPorNombre, estadoRevision };
}

export interface RevisionReporteValidada {
  estadoRevision: EstadoRevisionReporteOriginadorCodigo;
  observacionRevision: string | null;
}

export function validarRevisionReporte(input: {
  estadoRevision: unknown;
  observacionRevision?: unknown;
}): RevisionReporteValidada {
  if (
    typeof input.estadoRevision !== "string" ||
    !CONJUNTO_ESTADOS_REPORTE.has(input.estadoRevision)
  ) {
    throw new ErrorSupervision("Selecciona un estado de revisión válido.", "VALIDACION", 400);
  }
  const observacionRevision = limpiarTextoOpcional(
    input.observacionRevision,
    "La observación de revisión",
    1000,
  );
  if (
    input.estadoRevision === "OBSERVADO" &&
    (!observacionRevision || observacionRevision.length < 5)
  ) {
    throw new ErrorSupervision(
      "Indica el motivo de la observación (mínimo 5 caracteres).",
      "VALIDACION",
      400,
    );
  }
  return {
    estadoRevision: input.estadoRevision as EstadoRevisionReporteOriginadorCodigo,
    observacionRevision,
  };
}

export interface ComentarioSupervisionValidado {
  mes: string;
  texto: string;
  avanceObraPct: Prisma.Decimal | null;
  unidadesVendidasPct: Prisma.Decimal | null;
  cobranzaVentasPct: Prisma.Decimal | null;
  esHechoRelevantePublicable: boolean;
  tituloHechoRelevante: string | null;
}

function validarPorcentajeOpcional(valor: unknown, campo: string): Prisma.Decimal | null {
  const num = parsearDecimalOpcional(valor, campo);
  if (num === null) {
    return null;
  }
  if (num.isNegative() || num.gt(100)) {
    throw new ErrorSupervision(`${campo} debe estar entre 0 % y 100 %.`, "VALIDACION", 400);
  }
  return num;
}

export function validarComentarioSupervision(input: {
  mes: unknown;
  texto: unknown;
  avanceObraPct?: unknown;
  unidadesVendidasPct?: unknown;
  cobranzaVentasPct?: unknown;
  esHechoRelevantePublicable?: unknown;
  tituloHechoRelevante?: unknown;
}): ComentarioSupervisionValidado {
  const mes = validarPeriodoMes(input.mes);
  const texto = limpiarTexto(input.texto, "El comentario de supervisión", 5, 4000);
  const esHechoRelevantePublicable = Boolean(input.esHechoRelevantePublicable);
  const tituloCrudo = limpiarTextoOpcional(
    input.tituloHechoRelevante,
    "El título del hecho relevante",
    160,
  );

  if (esHechoRelevantePublicable && tituloCrudo && tituloCrudo.length < 3) {
    throw new ErrorSupervision(
      "El título del hecho relevante debe tener al menos 3 caracteres.",
      "VALIDACION",
      400,
    );
  }

  return {
    mes,
    texto,
    avanceObraPct: validarPorcentajeOpcional(input.avanceObraPct, "El avance de obra"),
    unidadesVendidasPct: validarPorcentajeOpcional(
      input.unidadesVendidasPct,
      "Las unidades vendidas",
    ),
    cobranzaVentasPct: validarPorcentajeOpcional(input.cobranzaVentasPct, "La cobranza de ventas"),
    esHechoRelevantePublicable,
    tituloHechoRelevante: esHechoRelevantePublicable ? tituloCrudo : null,
  };
}
