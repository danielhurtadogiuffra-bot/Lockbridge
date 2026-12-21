import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  type ArchivoPagosMasivosGenerado,
  ErrorFormatoPagosMasivos,
  type FormatoPagosMasivos,
  type LotePagosMasivos,
} from "./types";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const PATRON_INYECCION_CSV = /^[\s]*[=+\-@\t\r]/;

/**
 * TODO: Validar este layout preliminar con la especificación oficial de
 * Interbank Empresas / Pagos Masivos antes de operar en producción:
 * - Confirmar si el banco requiere TXT de ancho fijo o CSV delimitado.
 * - Verificar códigos oficiales de entidad financiera, tipo de cuenta (corriente,
 *   ahorros, CCI), tipo de documento y registro de cabecera/control.
 * - Confirmar codificación esperada (UTF-8 vs. ISO-8859-1) y límites de longitud.
 *
 * Columnas del CSV preliminar (separadas por coma, fin de línea CRLF):
 *  1. correlativo                 — Número secuencial del ítem dentro de la corrida (1..N).
 *  2. codigo_fondo                — Código interno del fondo emisor de la instrucción.
 *  3. fecha_pago                  — Fecha programada de abono (YYYY-MM-DD, UTC).
 *  4. moneda                      — Moneda única del lote (PEN o USD; nunca mezcladas).
 *  5. monto_neto                  — Importe neto a abonar con 2 decimales y punto decimal.
 *  6. tipo_documento_beneficiario — Tipo de documento del partícipe (DNI, RUC u OTRO).
 *  7. documento_referencia        — Documento enmascarado para referencia operativa.
 *  8. beneficiario                — Nombre completo o razón social del partícipe.
 *  9. banco_destino               — Entidad bancaria de destino.
 * 10. tipo_cuenta_destino         — CORRIENTE, AHORROS o CCI.
 * 11. numero_cuenta_destino       — Número de cuenta o CCI registrado del partícipe.
 * 12. referencia_pago             — Concepto de la corrida y referencia del abono.
 */
export const COLUMNAS_INTERBANK_CSV = [
  "correlativo",
  "codigo_fondo",
  "fecha_pago",
  "moneda",
  "monto_neto",
  "tipo_documento_beneficiario",
  "documento_referencia",
  "beneficiario",
  "banco_destino",
  "tipo_cuenta_destino",
  "numero_cuenta_destino",
  "referencia_pago",
] as const;

export const CODIGO_FORMATO_INTERBANK_CSV = "INTERBANK_CSV";

function limpiarSaltosDeLinea(valor: string): string {
  return valor.replace(/[\r\n]+/g, " ").trim();
}

/**
 * Neutraliza posibles fórmulas de hojas de cálculo (CSV injection) y aplica
 * escape RFC 4180 cuando el valor contiene coma, comilla doble o espacios extremos.
 */
export function neutralizarYEscaparCeldaCsv(valor: string): string {
  const limpio = limpiarSaltosDeLinea(valor);
  const neutralizado = PATRON_INYECCION_CSV.test(limpio) ? `'${limpio}` : limpio;
  if (/[",\r\n]/.test(neutralizado)) {
    return `"${neutralizado.replaceAll('"', '""')}"`;
  }
  return neutralizado;
}

function formatearFechaIsoCorta(fecha: Date): string {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
    throw new ErrorFormatoPagosMasivos("La fecha de pago del lote no es válida.", "FECHA_INVALIDA");
  }
  return fecha.toISOString().slice(0, 10);
}

function sanitizarSegmentoArchivo(valor: string, maximo: number): string {
  const limpio = valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (limpio || "lote").slice(0, maximo);
}

export class FormatoInterbankCsv implements FormatoPagosMasivos {
  readonly codigoFormato = CODIGO_FORMATO_INTERBANK_CSV;
  readonly nombreFormato = "Interbank Pagos Masivos (CSV preliminar)";
  readonly mimeType = "text/csv; charset=utf-8";
  readonly extension = "csv";

  generar(lote: LotePagosMasivos): ArchivoPagosMasivosGenerado {
    if (lote.moneda !== "PEN" && lote.moneda !== "USD") {
      throw new ErrorFormatoPagosMasivos(
        "La moneda del lote debe ser PEN o USD.",
        "MONEDA_INVALIDA",
      );
    }

    if (lote.instrucciones.length === 0) {
      throw new ErrorFormatoPagosMasivos(
        "No hay instrucciones elegibles para generar el archivo del banco.",
        "LOTE_VACIO",
      );
    }

    const fechaIso = formatearFechaIsoCorta(lote.fechaPago);
    const filas: string[] = [COLUMNAS_INTERBANK_CSV.join(",")];
    let montoTotal = CERO;

    for (let index = 0; index < lote.instrucciones.length; index += 1) {
      const instruccion = lote.instrucciones[index];
      if (!instruccion) {
        continue;
      }

      if (instruccion.moneda !== lote.moneda) {
        throw new ErrorFormatoPagosMasivos(
          `No se pueden mezclar monedas en un mismo archivo (lote en ${lote.moneda}, instrucción ${instruccion.abonoId} en ${instruccion.moneda}).`,
          "MONEDA_MIXTA",
        );
      }

      if (instruccion.monedaCuentaDestino !== lote.moneda) {
        throw new ErrorFormatoPagosMasivos(
          `La cuenta destino del partícipe (${instruccion.beneficiario}) está en ${instruccion.monedaCuentaDestino} y no coincide con la moneda del archivo (${lote.moneda}).`,
          "CUENTA_MONEDA_DISTINTA",
        );
      }

      const monto = new Prisma.Decimal(instruccion.montoNeto).toDecimalPlaces(2, MODO_REDONDEO);
      if (!monto.isFinite() || monto.lte(CERO)) {
        throw new ErrorFormatoPagosMasivos(
          `El monto neto de la instrucción ${instruccion.abonoId} debe ser mayor a cero.`,
          "MONTO_INVALIDO",
        );
      }

      if (
        !instruccion.bancoDestino.trim() ||
        !instruccion.numeroCuentaDestino.trim() ||
        !instruccion.beneficiario.trim()
      ) {
        throw new ErrorFormatoPagosMasivos(
          `Faltan datos bancarios obligatorios para ${instruccion.beneficiario || instruccion.abonoId}.`,
          "CUENTA_INCOMPLETA",
        );
      }

      montoTotal = montoTotal.add(monto);

      const celdas = [
        String(index + 1),
        neutralizarYEscaparCeldaCsv(lote.codigoFondo),
        fechaIso,
        lote.moneda,
        monto.toFixed(2),
        neutralizarYEscaparCeldaCsv(instruccion.tipoDocumento),
        neutralizarYEscaparCeldaCsv(instruccion.documentoReferencia),
        neutralizarYEscaparCeldaCsv(instruccion.beneficiario),
        neutralizarYEscaparCeldaCsv(instruccion.bancoDestino),
        neutralizarYEscaparCeldaCsv(instruccion.tipoCuentaDestino),
        neutralizarYEscaparCeldaCsv(instruccion.numeroCuentaDestino),
        neutralizarYEscaparCeldaCsv(instruccion.referenciaPago),
      ];

      filas.push(celdas.join(","));
    }

    const textoCsv = `${filas.join("\r\n")}\r\n`;
    const contenido = Buffer.from(textoCsv, "utf8");
    const hashSha256 = createHash("sha256").update(contenido).digest("hex");

    const fondoSlug = sanitizarSegmentoArchivo(lote.codigoFondo, 24);
    const fechaSlug = fechaIso.replaceAll("-", "");
    const corridaSlug = sanitizarSegmentoArchivo(lote.corridaId.slice(-8), 12);
    const nombreArchivo = `pagos_masivos_IBK_${fondoSlug}_${fechaSlug}_${lote.moneda}_${corridaSlug}.csv`;

    return {
      formato: this.codigoFormato,
      nombreArchivo,
      mimeType: this.mimeType,
      contenido,
      hashSha256,
      cantidadInstrucciones: lote.instrucciones.length,
      montoTotal: montoTotal.toDecimalPlaces(2, MODO_REDONDEO),
      moneda: lote.moneda,
    };
  }
}
