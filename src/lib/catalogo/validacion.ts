import { Prisma } from "@prisma/client";
import type {
  EntradaGuardarFichaPublica,
  FichaPublicaValidada,
  MonedaCatalogo,
  PreguntaFrecuenteItem,
} from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MAX_PREGUNTAS = 20;
const MAX_RESUMEN = 280;
const MAX_TEXTO_LARGO = 12000;
const MAX_PREGUNTA = 300;
const MAX_RESPUESTA = 2000;
const MAX_FRECUENCIA = 60;
const MAX_PLAZO_MESES = 600;

export class ErrorValidacionFichaPublica extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErrorValidacionFichaPublica";
  }
}

export function parsearDecimalEstricto(valor: unknown, etiqueta: string): Prisma.Decimal {
  if (valor === null || valor === undefined) {
    throw new ErrorValidacionFichaPublica(`Ingresa un valor válido para ${etiqueta}.`);
  }
  const limpio =
    typeof valor === "string"
      ? valor.trim().replaceAll(",", "")
      : typeof valor === "number"
        ? String(valor)
        : "";
  if (!limpio || !/^-?\d+(?:\.\d+)?$/.test(limpio)) {
    throw new ErrorValidacionFichaPublica(`Ingresa un número válido para ${etiqueta}.`);
  }
  const decimal = new Prisma.Decimal(limpio);
  if (!decimal.isFinite()) {
    throw new ErrorValidacionFichaPublica(`Ingresa un número finito para ${etiqueta}.`);
  }
  return decimal;
}

export function esMonedaCatalogo(valor: unknown): valor is MonedaCatalogo {
  return valor === "PEN" || valor === "USD";
}

export function parsearPreguntasFrecuentes(valor: unknown): PreguntaFrecuenteItem[] {
  if (!Array.isArray(valor)) {
    return [];
  }
  const resultado: PreguntaFrecuenteItem[] = [];
  for (const item of valor) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const registro = item as Record<string, unknown>;
    const pregunta = typeof registro.pregunta === "string" ? registro.pregunta.trim() : "";
    const respuesta = typeof registro.respuesta === "string" ? registro.respuesta.trim() : "";
    if (!pregunta || !respuesta) {
      continue;
    }
    resultado.push({
      pregunta: pregunta.slice(0, MAX_PREGUNTA),
      respuesta: respuesta.slice(0, MAX_RESPUESTA),
    });
    if (resultado.length >= MAX_PREGUNTAS) {
      break;
    }
  }
  return resultado;
}

export function validarPreguntasFrecuentes(valor: unknown): PreguntaFrecuenteItem[] {
  if (!Array.isArray(valor)) {
    throw new ErrorValidacionFichaPublica("Las preguntas frecuentes deben enviarse como lista.");
  }
  if (valor.length > MAX_PREGUNTAS) {
    throw new ErrorValidacionFichaPublica(
      `Puedes registrar hasta ${MAX_PREGUNTAS} preguntas frecuentes.`,
    );
  }
  const resultado: PreguntaFrecuenteItem[] = [];
  for (let i = 0; i < valor.length; i += 1) {
    const item = valor[i];
    if (!item || typeof item !== "object") {
      throw new ErrorValidacionFichaPublica(
        `La pregunta frecuente #${i + 1} no tiene un formato válido.`,
      );
    }
    const registro = item as Record<string, unknown>;
    const pregunta = typeof registro.pregunta === "string" ? registro.pregunta.trim() : "";
    const respuesta = typeof registro.respuesta === "string" ? registro.respuesta.trim() : "";
    if (!pregunta || !respuesta) {
      throw new ErrorValidacionFichaPublica(
        `Completa tanto la pregunta como la respuesta en el ítem #${i + 1}.`,
      );
    }
    if (pregunta.length > MAX_PREGUNTA) {
      throw new ErrorValidacionFichaPublica(
        `La pregunta #${i + 1} no debe superar ${MAX_PREGUNTA} caracteres.`,
      );
    }
    if (respuesta.length > MAX_RESPUESTA) {
      throw new ErrorValidacionFichaPublica(
        `La respuesta #${i + 1} no debe superar ${MAX_RESPUESTA} caracteres.`,
      );
    }
    resultado.push({ pregunta, respuesta });
  }
  return resultado;
}

export function validarEntradaFichaPublica(
  entrada: EntradaGuardarFichaPublica,
): FichaPublicaValidada {
  const tesis = typeof entrada.tesis === "string" ? entrada.tesis.trim() : "";
  if (tesis.length < 10) {
    throw new ErrorValidacionFichaPublica(
      "Describe la tesis de inversión con al menos 10 caracteres.",
    );
  }
  if (tesis.length > MAX_TEXTO_LARGO) {
    throw new ErrorValidacionFichaPublica(
      `La tesis de inversión no debe superar ${MAX_TEXTO_LARGO} caracteres.`,
    );
  }

  const estructura = typeof entrada.estructura === "string" ? entrada.estructura.trim() : "";
  if (estructura.length < 10) {
    throw new ErrorValidacionFichaPublica("Describe la estructura con al menos 10 caracteres.");
  }
  if (estructura.length > MAX_TEXTO_LARGO) {
    throw new ErrorValidacionFichaPublica(
      `La estructura no debe superar ${MAX_TEXTO_LARGO} caracteres.`,
    );
  }

  const resumenCortoRaw =
    typeof entrada.resumenCorto === "string" ? entrada.resumenCorto.trim() : "";
  if (resumenCortoRaw.length > MAX_RESUMEN) {
    throw new ErrorValidacionFichaPublica(
      `El resumen corto no debe superar ${MAX_RESUMEN} caracteres.`,
    );
  }

  const trackRecordRaw =
    typeof entrada.trackRecordResumen === "string" ? entrada.trackRecordResumen.trim() : "";
  if (trackRecordRaw.length > MAX_TEXTO_LARGO) {
    throw new ErrorValidacionFichaPublica(
      `El resumen de track record no debe superar ${MAX_TEXTO_LARGO} caracteres.`,
    );
  }

  const frecuenciaRaw =
    typeof entrada.frecuenciaPagos === "string" ? entrada.frecuenciaPagos.trim() : "";
  if (frecuenciaRaw.length > MAX_FRECUENCIA) {
    throw new ErrorValidacionFichaPublica(
      `La frecuencia de pagos no debe superar ${MAX_FRECUENCIA} caracteres.`,
    );
  }

  if (!esMonedaCatalogo(entrada.moneda)) {
    throw new ErrorValidacionFichaPublica("Selecciona una moneda válida (PEN o USD).");
  }

  const montoMinimo = parsearDecimalEstricto(entrada.montoMinimo, "el monto mínimo");
  if (montoMinimo.lte(CERO)) {
    throw new ErrorValidacionFichaPublica("El monto mínimo debe ser mayor a cero.");
  }

  const rentabilidadObjetivoPct = parsearDecimalEstricto(
    entrada.rentabilidadObjetivoPct,
    "la rentabilidad objetivo anual",
  );
  if (rentabilidadObjetivoPct.lte(CERO) || rentabilidadObjetivoPct.gt(CIEN)) {
    throw new ErrorValidacionFichaPublica(
      "La rentabilidad objetivo anual debe ser mayor a 0 % y como máximo 100 %.",
    );
  }

  const plazoNum = Number(entrada.plazoMeses);
  if (!Number.isInteger(plazoNum) || plazoNum <= 0 || plazoNum > MAX_PLAZO_MESES) {
    throw new ErrorValidacionFichaPublica(
      `El plazo debe ser un número entero entre 1 y ${MAX_PLAZO_MESES} meses.`,
    );
  }

  const preguntasFrecuentes = validarPreguntasFrecuentes(entrada.preguntasFrecuentes ?? []);

  return {
    publicado: Boolean(entrada.publicado),
    resumenCorto: resumenCortoRaw || null,
    tesis,
    estructura,
    preguntasFrecuentes,
    montoMinimo: montoMinimo.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2),
    moneda: entrada.moneda,
    rentabilidadObjetivoPct: rentabilidadObjetivoPct
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      .toFixed(2),
    plazoMeses: plazoNum,
    trackRecordResumen: trackRecordRaw || null,
    frecuenciaPagos: frecuenciaRaw || null,
  };
}
