import { createHmac, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { CodigoProveedorApiBancaria } from "./api-types";
import type { MonedaBanco } from "./types";

export const MAX_TAMANO_WEBHOOK_BANCO_BYTES = 64 * 1024;
export const VENTANA_ANTI_REPLAY_SEGUNDOS = 5 * 60;
export const HEADER_WEBHOOK_TIMESTAMP = "x-banco-timestamp";
export const HEADER_WEBHOOK_FIRMA = "x-banco-firma";

const PATRON_HEX_SHA256 = /^[a-f0-9]{64}$/i;
const PATRON_ENTEROS = /^\d+$/;
const PATRON_DECIMAL_POSITIVO = /^\d+(?:\.\d{1,2})?$/;
const PATRON_FECHA_CORTA = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_ID_SEGURO = /^[a-zA-Z0-9._:/-]+$/;
const CERO = new Prisma.Decimal(0);

export type ResultadoVerificacionFirmaWebhook =
  | { ok: true; timestampSegundos: number }
  | { ok: false; motivo: "SECRETO_NO_CONFIGURADO" | "FIRMA_O_TIMESTAMP_INVALIDO" };

export interface PayloadWebhookBanco {
  eventoId: string;
  corridaId: string;
  itemId: string | null;
  abonoId: string | null;
  estado: "PAGADO" | "RECHAZADO";
  moneda: MonedaBanco | null;
  montoNeto: Prisma.Decimal | null;
  referenciaBanco: string | null;
  fechaPagada: Date | null;
  motivoRechazo: string | null;
  proveedor: CodigoProveedorApiBancaria | null;
}

export type ResultadoValidacionPayloadWebhook =
  { ok: true; payload: PayloadWebhookBanco } | { ok: false; error: string };

export type ResultadoLecturaCuerpo =
  | { ok: true; rawBody: string; bytes: number }
  | { ok: false; statusHttp: 413 | 400; error: string };

/**
 * Calcula la firma HMAC-SHA256 (hexadecimal en minúsculas) sobre el mensaje canónico:
 * `${timestamp}.${rawBody}`.
 */
export function calcularFirmaWebhookBanco(
  secret: string,
  timestamp: string,
  rawBody: string,
): string {
  const mensajeCanonico = `${timestamp.trim()}.${rawBody}`;
  return createHmac("sha256", secret).update(mensajeCanonico, "utf8").digest("hex");
}

function normalizarFirmaHex(header: string | null | undefined): string | null {
  if (!header) {
    return null;
  }
  const limpia = header.trim();
  const sinPrefijo = limpia.toLowerCase().startsWith("sha256=") ? limpia.slice(7).trim() : limpia;
  if (!PATRON_HEX_SHA256.test(sinPrefijo)) {
    return null;
  }
  return sinPrefijo.toLowerCase();
}

/**
 * Verifica la firma HMAC-SHA256 sobre `${timestamp}.${rawBody}` usando
 * `crypto.timingSafeEqual` y rechaza timestamps fuera de la ventana anti-replay
 * de ±5 minutos (`300` segundos). Nunca devuelve el secreto ni la firma esperada.
 */
export function verificarFirmaWebhookBanco(params: {
  secret: string | undefined;
  timestampHeader: string | null | undefined;
  signatureHeader: string | null | undefined;
  rawBody: string;
  ahoraMs?: number;
}): ResultadoVerificacionFirmaWebhook {
  const secreto = params.secret?.trim() ?? "";
  if (!secreto) {
    return { ok: false, motivo: "SECRETO_NO_CONFIGURADO" };
  }

  const timestampTexto = params.timestampHeader?.trim() ?? "";
  if (!timestampTexto || !PATRON_ENTEROS.test(timestampTexto)) {
    return { ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" };
  }

  const timestampSegundos = Number(timestampTexto);
  if (!Number.isSafeInteger(timestampSegundos) || timestampSegundos <= 0) {
    return { ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" };
  }

  const ahoraSegundos = Math.floor((params.ahoraMs ?? Date.now()) / 1000);
  if (Math.abs(ahoraSegundos - timestampSegundos) > VENTANA_ANTI_REPLAY_SEGUNDOS) {
    return { ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" };
  }

  const firmaRecibidaHex = normalizarFirmaHex(params.signatureHeader);
  if (!firmaRecibidaHex) {
    return { ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" };
  }

  const firmaEsperadaHex = calcularFirmaWebhookBanco(secreto, timestampTexto, params.rawBody);
  const bufferEsperado = Buffer.from(firmaEsperadaHex, "hex");
  const bufferRecibido = Buffer.from(firmaRecibidaHex, "hex");
  if (bufferEsperado.length !== bufferRecibido.length) {
    return { ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" };
  }

  if (!timingSafeEqual(bufferEsperado, bufferRecibido)) {
    return { ok: false, motivo: "FIRMA_O_TIMESTAMP_INVALIDO" };
  }

  return { ok: true, timestampSegundos };
}

/**
 * Lee el cuerpo crudo respetando un límite estricto de bytes (64 KB por defecto),
 * tanto por `Content-Length` como mediante conteo real del stream.
 */
export async function leerCuerpoConLimite(
  request: Request,
  maxBytes: number = MAX_TAMANO_WEBHOOK_BANCO_BYTES,
): Promise<ResultadoLecturaCuerpo> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declarado = Number(contentLengthHeader);
    if (Number.isFinite(declarado) && declarado > maxBytes) {
      return {
        ok: false,
        statusHttp: 413,
        error: "El cuerpo de la solicitud supera el límite máximo permitido (64 KB).",
      };
    }
  }

  if (!request.body) {
    return { ok: true, rawBody: "", bytes: 0 };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return {
          ok: false,
          statusHttp: 413,
          error: "El cuerpo de la solicitud supera el límite máximo permitido (64 KB).",
        };
      }
      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      statusHttp: 400,
      error: "No se pudo leer el cuerpo de la solicitud.",
    };
  }

  const unido = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    unido.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    ok: true,
    rawBody: new TextDecoder("utf-8", { fatal: false }).decode(unido),
    bytes: total,
  };
}

function leerCadenaOpcional(
  obj: Record<string, unknown>,
  campo: string,
  maxLen: number,
  validarId = false,
): { ok: true; valor: string | null } | { ok: false; error: string } {
  const crudo = obj[campo];
  if (crudo === undefined || crudo === null || crudo === "") {
    return { ok: true, valor: null };
  }
  if (typeof crudo !== "string") {
    return { ok: false, error: `El campo ${campo} debe ser texto.` };
  }
  const limpio = crudo.trim();
  if (!limpio) {
    return { ok: true, valor: null };
  }
  if (limpio.length > maxLen) {
    return { ok: false, error: `El campo ${campo} supera la longitud máxima permitida.` };
  }
  if (validarId && !PATRON_ID_SEGURO.test(limpio)) {
    return { ok: false, error: `El campo ${campo} contiene caracteres no permitidos.` };
  }
  return { ok: true, valor: limpio };
}

function parsearFechaWebhook(valor: string): Date | null {
  const matchCorta = PATRON_FECHA_CORTA.exec(valor);
  if (matchCorta) {
    const anio = Number(matchCorta[1]);
    const mes = Number(matchCorta[2]);
    const dia = Number(matchCorta[3]);
    const fecha = new Date(Date.UTC(anio, mes - 1, dia, 0, 0, 0, 0));
    if (
      fecha.getUTCFullYear() !== anio ||
      fecha.getUTCMonth() !== mes - 1 ||
      fecha.getUTCDate() !== dia
    ) {
      return null;
    }
    return fecha;
  }

  const parsed = new Date(valor);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export function validarPayloadWebhookBanco(entrada: unknown): ResultadoValidacionPayloadWebhook {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    return { ok: false, error: "El cuerpo del webhook debe ser un objeto JSON." };
  }

  const obj = entrada as Record<string, unknown>;

  const eventoIdRes = leerCadenaOpcional(obj, "eventoId", 128, true);
  if (!eventoIdRes.ok || !eventoIdRes.valor) {
    return { ok: false, error: "Debes enviar un eventoId válido." };
  }

  const corridaIdRes = leerCadenaOpcional(obj, "corridaId", 128, true);
  if (!corridaIdRes.ok || !corridaIdRes.valor) {
    return { ok: false, error: "Debes enviar un corridaId válido." };
  }

  const itemIdRes = leerCadenaOpcional(obj, "itemId", 128, true);
  if (!itemIdRes.ok) {
    return itemIdRes;
  }

  const abonoIdRes = leerCadenaOpcional(obj, "abonoId", 128, true);
  if (!abonoIdRes.ok) {
    return abonoIdRes;
  }

  if (!itemIdRes.valor && !abonoIdRes.valor) {
    return { ok: false, error: "Debes enviar itemId o abonoId para identificar el pago." };
  }

  const estadoCrudo = typeof obj.estado === "string" ? obj.estado.trim().toUpperCase() : "";
  if (estadoCrudo !== "PAGADO" && estadoCrudo !== "RECHAZADO") {
    return { ok: false, error: "El estado debe ser PAGADO o RECHAZADO." };
  }

  let moneda: MonedaBanco | null = null;
  if (obj.moneda !== undefined && obj.moneda !== null && obj.moneda !== "") {
    if (typeof obj.moneda !== "string") {
      return { ok: false, error: "La moneda debe ser PEN o USD." };
    }
    const monedaNorm = obj.moneda.trim().toUpperCase();
    if (monedaNorm !== "PEN" && monedaNorm !== "USD") {
      return { ok: false, error: "La moneda debe ser PEN o USD." };
    }
    moneda = monedaNorm;
  }

  let montoNeto: Prisma.Decimal | null = null;
  if (obj.monto !== undefined && obj.monto !== null && obj.monto !== "") {
    if (typeof obj.monto !== "string") {
      return {
        ok: false,
        error: "El campo monto debe enviarse como texto decimal para preservar precisión.",
      };
    }
    const montoTexto = obj.monto.trim();
    if (!PATRON_DECIMAL_POSITIVO.test(montoTexto)) {
      return { ok: false, error: "El campo monto no tiene un formato decimal positivo válido." };
    }
    const decimal = new Prisma.Decimal(montoTexto).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    if (!decimal.isFinite() || decimal.lte(CERO)) {
      return { ok: false, error: "El monto debe ser mayor a cero." };
    }
    montoNeto = decimal;
  }

  const referenciaRes = leerCadenaOpcional(obj, "referenciaBanco", 128, false);
  if (!referenciaRes.ok) {
    return referenciaRes;
  }

  let fechaPagada: Date | null = null;
  if (obj.fechaPagada !== undefined && obj.fechaPagada !== null && obj.fechaPagada !== "") {
    if (typeof obj.fechaPagada !== "string") {
      return { ok: false, error: "El campo fechaPagada debe ser una fecha ISO en texto." };
    }
    const parsed = parsearFechaWebhook(obj.fechaPagada.trim());
    if (!parsed) {
      return { ok: false, error: "El campo fechaPagada no es una fecha válida." };
    }
    fechaPagada = parsed;
  }

  const motivoRechazoRes = leerCadenaOpcional(obj, "motivoRechazo", 300, false);
  if (!motivoRechazoRes.ok) {
    return motivoRechazoRes;
  }

  let proveedor: CodigoProveedorApiBancaria | null = null;
  if (obj.proveedor !== undefined && obj.proveedor !== null && obj.proveedor !== "") {
    if (typeof obj.proveedor !== "string") {
      return { ok: false, error: "El proveedor indicado no es válido." };
    }
    const prov = obj.proveedor.trim().toLowerCase();
    if (prov !== "simulado" && prov !== "bbva" && prov !== "interbank") {
      return { ok: false, error: "El proveedor debe ser simulado, bbva o interbank." };
    }
    proveedor = prov;
  }

  return {
    ok: true,
    payload: {
      eventoId: eventoIdRes.valor,
      corridaId: corridaIdRes.valor,
      itemId: itemIdRes.valor,
      abonoId: abonoIdRes.valor,
      estado: estadoCrudo,
      moneda,
      montoNeto,
      referenciaBanco: referenciaRes.valor,
      fechaPagada,
      motivoRechazo: motivoRechazoRes.valor,
      proveedor,
    },
  };
}
