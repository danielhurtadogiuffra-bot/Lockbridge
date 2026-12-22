import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import type { MonedaBanco } from "./types";

export const MAX_TAMANO_EXTRACTO_BYTES = 5 * 1024 * 1024;
export const MAX_FILAS_EXTRACTO = 2000;
export const FORMATO_EXTRACTO_INTERBANK = "INTERBANK_EXTRACTO";

const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const MAX_FILAS_BUSQUEDA_ENCABEZADO = 20;
const FIRMA_ZIP_XLSX = [0x50, 0x4b, 0x03, 0x04] as const;

export type FormatoArchivoExtracto = "CSV" | "XLSX";

export class ErrorLectorExtracto extends Error {
  readonly codigo: string;
  readonly erroresPorFila: readonly ErrorFilaExtracto[];

  constructor(mensaje: string, codigo: string, erroresPorFila: readonly ErrorFilaExtracto[] = []) {
    super(mensaje);
    this.name = "ErrorLectorExtracto";
    this.codigo = codigo;
    this.erroresPorFila = erroresPorFila;
  }
}

export interface ErrorFilaExtracto {
  fila: number;
  mensaje: string;
}

export interface MovimientoExtractoLeido {
  fila: number;
  fecha: Date;
  fechaIso: string;
  descripcion: string;
  referenciaBanco: string | null;
  monto: Prisma.Decimal;
  moneda: MonedaBanco;
  claveDeduplicacion: string;
}

export interface ResultadoLecturaExtracto {
  formato: FormatoArchivoExtracto;
  hashArchivoSha256: string;
  totalFilasLeidas: number;
  movimientos: MovimientoExtractoLeido[];
}

export interface EntradaLecturaExtracto {
  cuentaId: string;
  monedaCuenta: MonedaBanco;
  nombreArchivo: string;
  mimeType?: string | null;
  buffer: Buffer;
}

function normalizarTextoComparacion(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export function normalizarReferenciaDeduplicacion(valor: string): string {
  return normalizarTextoComparacion(valor).replace(/\s+/g, " ");
}

export function calcularClaveDeduplicacionMovimiento(params: {
  cuentaId: string;
  fechaIso: string;
  monto: Prisma.Decimal;
  moneda: MonedaBanco;
  referenciaODescripcion: string;
  ocurrenciaEnExtracto: number;
}): string {
  const base = [
    params.cuentaId.trim(),
    params.fechaIso,
    params.monto.toDecimalPlaces(2, MODO_REDONDEO).toFixed(2),
    params.moneda,
    normalizarReferenciaDeduplicacion(params.referenciaODescripcion),
    String(params.ocurrenciaEnExtracto),
  ].join("|");

  return createHash("sha256").update(base, "utf8").digest("hex");
}

function detectarFormatoArchivo(
  nombreArchivo: string,
  mimeType?: string | null,
): FormatoArchivoExtracto {
  const nombre = nombreArchivo.trim().toLowerCase();
  const mime = (mimeType ?? "").trim().toLowerCase();

  if (nombre.endsWith(".xls") && !nombre.endsWith(".xlsx")) {
    throw new ErrorLectorExtracto(
      "El formato .xls antiguo no está soportado. Exporta el extracto como .xlsx o .csv.",
      "FORMATO_NO_SOPORTADO",
    );
  }
  if (
    nombre.endsWith(".xlsx") ||
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return "XLSX";
  }
  if (
    nombre.endsWith(".csv") ||
    mime === "text/csv" ||
    mime === "application/csv" ||
    mime === "text/plain"
  ) {
    return "CSV";
  }

  throw new ErrorLectorExtracto(
    "Formato de archivo no válido. Sube un extracto Interbank en .csv o .xlsx.",
    "FORMATO_NO_SOPORTADO",
  );
}

function tieneFirmaZip(buffer: Buffer): boolean {
  if (buffer.length < FIRMA_ZIP_XLSX.length) {
    return false;
  }
  return FIRMA_ZIP_XLSX.every((byte, idx) => buffer[idx] === byte);
}

function detectarDelimitadorCsv(texto: string): "," | ";" {
  const primerasLineas = texto.split(/\r?\n/).slice(0, 10);
  let comas = 0;
  let puntosYComa = 0;
  for (const linea of primerasLineas) {
    let enComillas = false;
    for (let i = 0; i < linea.length; i += 1) {
      const ch = linea[i];
      if (ch === '"') {
        enComillas = !enComillas;
      } else if (!enComillas) {
        if (ch === ",") comas += 1;
        if (ch === ";") puntosYComa += 1;
      }
    }
  }
  return puntosYComa > comas ? ";" : ",";
}

/**
 * Parser CSV RFC 4180 minimalista compatible con BOM UTF-8, delimitador `,` o `;`
 * y campos entrecomillados con saltos de línea o comillas escapadas (`""`).
 */
export function parsearFilasCsv(contenido: string): string[][] {
  const limpio = contenido.charCodeAt(0) === 0xfeff ? contenido.slice(1) : contenido;
  const delimitador = detectarDelimitadorCsv(limpio);
  const filas: string[][] = [];
  let filaActual: string[] = [];
  let celdaActual = "";
  let enComillas = false;

  for (let i = 0; i < limpio.length; i += 1) {
    const ch = limpio[i];
    const siguiente = limpio[i + 1];

    if (enComillas) {
      if (ch === '"' && siguiente === '"') {
        celdaActual += '"';
        i += 1;
      } else if (ch === '"') {
        enComillas = false;
      } else {
        celdaActual += ch;
      }
      continue;
    }

    if (ch === '"' && celdaActual.trim() === "") {
      celdaActual = "";
      enComillas = true;
    } else if (ch === delimitador) {
      filaActual.push(celdaActual.trim());
      celdaActual = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && siguiente === "\n") {
        i += 1;
      }
      filaActual.push(celdaActual.trim());
      filas.push(filaActual);
      filaActual = [];
      celdaActual = "";
    } else {
      celdaActual += ch;
    }
  }

  if (enComillas) {
    throw new ErrorLectorExtracto(
      "El archivo CSV tiene comillas sin cerrar. Verifica el formato e intenta nuevamente.",
      "CSV_INVALIDO",
    );
  }

  if (celdaActual.length > 0 || filaActual.length > 0) {
    filaActual.push(celdaActual.trim());
    filas.push(filaActual);
  }

  return filas;
}

type CeldaCruda = string | number | Date | null | undefined;

interface MapeoColumnas {
  indiceEncabezado: number;
  fecha: number;
  descripcion: number;
  referencia: number | null;
  monto: number | null;
  cargo: number | null;
  abono: number | null;
  moneda: number | null;
}

function esEncabezadoFecha(normalizado: string): boolean {
  return (
    normalizado === "FECHA" ||
    normalizado === "FECHA OPERACION" ||
    normalizado === "FECHA DE OPERACION" ||
    normalizado === "FECHA MOVIMIENTO" ||
    normalizado === "FECHA MOV" ||
    normalizado === "FECHA VALOR"
  );
}

function esEncabezadoDescripcion(normalizado: string): boolean {
  return (
    normalizado === "DESCRIPCION" ||
    normalizado === "DESCRIPCION OPERACION" ||
    normalizado === "DESCRIPCION DE OPERACION" ||
    normalizado === "DETALLE" ||
    normalizado === "GLOSA" ||
    normalizado === "CONCEPTO" ||
    normalizado === "MOVIMIENTO"
  );
}

function esEncabezadoReferencia(normalizado: string): boolean {
  return (
    normalizado === "N OPERACION" ||
    normalizado === "NO OPERACION" ||
    normalizado === "NRO OPERACION" ||
    normalizado === "NUMERO OPERACION" ||
    normalizado === "NUMERO DE OPERACION" ||
    normalizado === "OPERACION" ||
    normalizado === "REFERENCIA" ||
    normalizado === "N REFERENCIA" ||
    normalizado === "NRO REFERENCIA" ||
    normalizado === "CODIGO OPERACION"
  );
}

function esEncabezadoMonto(normalizado: string): boolean {
  return (
    normalizado === "MONTO" ||
    normalizado === "IMPORTE" ||
    normalizado === "MONTO PEN" ||
    normalizado === "MONTO USD"
  );
}

function esEncabezadoCargo(normalizado: string): boolean {
  return (
    normalizado === "CARGO" ||
    normalizado === "CARGOS" ||
    normalizado === "DEBITO" ||
    normalizado === "DEBITOS" ||
    normalizado === "SALIDA" ||
    normalizado === "RETIRO"
  );
}

function esEncabezadoAbono(normalizado: string): boolean {
  return (
    normalizado === "ABONO" ||
    normalizado === "ABONOS" ||
    normalizado === "CREDITO" ||
    normalizado === "CREDITOS" ||
    normalizado === "INGRESO" ||
    normalizado === "DEPOSITO"
  );
}

function esEncabezadoMoneda(normalizado: string): boolean {
  return normalizado === "MONEDA" || normalizado === "DIVISA";
}

function detectarMapeoColumnas(filas: readonly CeldaCruda[][]): MapeoColumnas | null {
  const limite = Math.min(filas.length, MAX_FILAS_BUSQUEDA_ENCABEZADO);
  for (let i = 0; i < limite; i += 1) {
    const fila = filas[i];
    if (!fila) continue;

    let fecha = -1;
    let descripcion = -1;
    let referencia: number | null = null;
    let monto: number | null = null;
    let cargo: number | null = null;
    let abono: number | null = null;
    let moneda: number | null = null;

    fila.forEach((celda, idx) => {
      const texto = celdaParaTexto(celda);
      if (!texto) return;
      const norm = normalizarTextoComparacion(texto);

      if (fecha === -1 && esEncabezadoFecha(norm)) {
        fecha = idx;
      } else if (descripcion === -1 && esEncabezadoDescripcion(norm)) {
        descripcion = idx;
      } else if (referencia === null && esEncabezadoReferencia(norm)) {
        referencia = idx;
      } else if (monto === null && esEncabezadoMonto(norm)) {
        monto = idx;
      } else if (cargo === null && esEncabezadoCargo(norm)) {
        cargo = idx;
      } else if (abono === null && esEncabezadoAbono(norm)) {
        abono = idx;
      } else if (moneda === null && esEncabezadoMoneda(norm)) {
        moneda = idx;
      }
    });

    const tieneImportes = monto !== null || (cargo !== null && abono !== null);
    if (fecha !== -1 && descripcion !== -1 && tieneImportes) {
      return { indiceEncabezado: i, fecha, descripcion, referencia, monto, cargo, abono, moneda };
    }
  }
  return null;
}

function celdaParaTexto(valor: CeldaCruda): string {
  if (valor === null || valor === undefined) {
    return "";
  }
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? "" : valor.toISOString().slice(0, 10);
  }
  return String(valor)
    .replace(/\u00a0/g, " ")
    .trim();
}

function crearFechaUtcValidada(anio: number, mes: number, dia: number): Date | null {
  if (anio < 1990 || anio > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return null;
  }
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== anio ||
    d.getUTCMonth() !== mes - 1 ||
    d.getUTCDate() !== dia
  ) {
    return null;
  }
  return d;
}

function parsearFechaExtracto(valor: CeldaCruda): Date | null {
  if (valor instanceof Date) {
    return crearFechaUtcValidada(
      valor.getUTCFullYear(),
      valor.getUTCMonth() + 1,
      valor.getUTCDate(),
    );
  }

  const texto = celdaParaTexto(valor);
  if (!texto) return null;

  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(texto);
  if (iso) {
    return crearFechaUtcValidada(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  const latam = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})(?:\s.*)?$/.exec(texto);
  if (latam) {
    const dia = Number(latam[1]);
    const mes = Number(latam[2]);
    const anioCrudo = Number(latam[3]);
    const anio = latam[3].length === 2 ? 2000 + anioCrudo : anioCrudo;
    return crearFechaUtcValidada(anio, mes, dia);
  }

  return null;
}

/**
 * Convierte importes bancarios (`+ 100,000.00`, `− 1,850.00`, `1.250,50`, `(45.00)`,
 * o celda numérica de Excel) a `Prisma.Decimal` exacto de 2 decimales.
 */
export function parsearMontoExtracto(valor: CeldaCruda): Prisma.Decimal | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return null;
    return new Prisma.Decimal(valor).toDecimalPlaces(2, MODO_REDONDEO);
  }

  const original = celdaParaTexto(valor);
  if (!original) {
    return null;
  }

  let texto = original
    .replace(/\u2212|\u2013|\u2014/g, "-")
    .replace(/S\/|US\$|USD|PEN|\$/gi, "")
    .replace(/\s+/g, "");

  let negativo = false;
  if (texto.startsWith("(") && texto.endsWith(")")) {
    negativo = true;
    texto = texto.slice(1, -1);
  }
  if (texto.startsWith("+")) {
    texto = texto.slice(1);
  } else if (texto.startsWith("-")) {
    negativo = true;
    texto = texto.slice(1);
  } else if (texto.endsWith("-")) {
    negativo = true;
    texto = texto.slice(0, -1);
  }

  if (!texto) {
    return null;
  }

  const ultimaComa = texto.lastIndexOf(",");
  const ultimoPunto = texto.lastIndexOf(".");
  let normalizado = texto;

  if (ultimaComa !== -1 && ultimoPunto !== -1) {
    if (ultimaComa > ultimoPunto) {
      normalizado = texto.replaceAll(".", "").replace(",", ".");
    } else {
      normalizado = texto.replaceAll(",", "");
    }
  } else if (ultimaComa !== -1) {
    const digitosDespues = texto.length - ultimaComa - 1;
    if (digitosDespues === 1 || digitosDespues === 2) {
      normalizado = texto.replace(",", ".");
    } else {
      normalizado = texto.replaceAll(",", "");
    }
  } else if (ultimoPunto !== -1) {
    const partes = texto.split(".");
    if (partes.length > 2) {
      const ultima = partes.pop() ?? "";
      if (ultima.length <= 2) {
        normalizado = `${partes.join("")}.${ultima}`;
      } else {
        normalizado = `${partes.join("")}${ultima}`;
      }
    }
  }

  if (!/^\d+(?:\.\d{1,6})?$/.test(normalizado)) {
    return null;
  }

  const decimal = new Prisma.Decimal(normalizado).toDecimalPlaces(2, MODO_REDONDEO);
  return negativo ? decimal.neg() : decimal;
}

function parsearMonedaExtracto(textoCrudo: string): MonedaBanco | null {
  const limpio = normalizarTextoComparacion(textoCrudo);
  if (!limpio) return null;
  if (limpio === "PEN" || limpio === "S" || limpio === "SOL" || limpio === "SOLES") {
    return "PEN";
  }
  if (
    limpio === "USD" ||
    limpio === "US" ||
    limpio === "DOLAR" ||
    limpio === "DOLARES" ||
    limpio === "DOLARES AMERICANOS"
  ) {
    return "USD";
  }
  return null;
}

function esFilaVacia(fila: readonly CeldaCruda[]): boolean {
  return fila.every((celda) => celdaParaTexto(celda) === "");
}

function esFilaResumen(descripcion: string): boolean {
  const norm = normalizarTextoComparacion(descripcion);
  return (
    norm === "TOTAL" ||
    norm === "TOTALES" ||
    norm.startsWith("TOTAL ") ||
    norm === "SALDO FINAL" ||
    norm === "SALDO INICIAL" ||
    norm === "SALDO DISPONIBLE" ||
    norm === "SALDO CONTABLE"
  );
}

function extraerValorCeldaExcel(valor: ExcelJS.CellValue): CeldaCruda {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor;
  if (typeof valor === "string" || typeof valor === "number") return valor;
  if (typeof valor === "boolean") return String(valor);
  if (typeof valor === "object") {
    if ("result" in valor && valor.result !== undefined) {
      return extraerValorCeldaExcel(valor.result as ExcelJS.CellValue);
    }
    if ("text" in valor && typeof valor.text === "string") {
      return valor.text;
    }
    if ("richText" in valor && Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text ?? "").join("");
    }
  }
  return null;
}

async function leerFilasXlsx(buffer: Buffer): Promise<CeldaCruda[][]> {
  if (!tieneFirmaZip(buffer)) {
    throw new ErrorLectorExtracto(
      "El archivo .xlsx está dañado o no corresponde a un libro Excel válido.",
      "XLSX_INVALIDO",
    );
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ErrorLectorExtracto(
      "No se pudo leer el archivo .xlsx. Verifica que no tenga contraseña ni esté dañado.",
      "XLSX_INVALIDO",
    );
  }

  const hoja = workbook.worksheets[0];
  if (!hoja) {
    throw new ErrorLectorExtracto(
      "El archivo Excel no contiene hojas con movimientos.",
      "EXTRACTO_VACIO",
    );
  }

  const filas: CeldaCruda[][] = [];
  hoja.eachRow({ includeEmpty: false }, (row) => {
    const valores: CeldaCruda[] = [];
    const maxCol = Math.min(row.cellCount, 30);
    for (let col = 1; col <= maxCol; col += 1) {
      valores.push(extraerValorCeldaExcel(row.getCell(col).value));
    }
    filas.push(valores);
  });

  return filas;
}

function leerFilasCsv(buffer: Buffer): CeldaCruda[][] {
  const texto = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  return parsearFilasCsv(texto);
}

/**
 * Lee un extracto bancario de Interbank (CSV o XLSX) en PEN o USD, valida moneda
 * y montos en `Prisma.Decimal`, y genera una clave SHA-256 determinista por movimiento
 * incluyendo la ocurrencia dentro del extracto para evitar duplicados en re-cargas.
 */
export async function leerExtractoInterbank(
  entrada: EntradaLecturaExtracto,
): Promise<ResultadoLecturaExtracto> {
  const cuentaId = entrada.cuentaId.trim();
  if (!cuentaId) {
    throw new ErrorLectorExtracto(
      "Debes seleccionar una cuenta bancaria destino.",
      "CUENTA_REQUERIDA",
    );
  }

  if (!entrada.buffer || entrada.buffer.length === 0) {
    throw new ErrorLectorExtracto("El archivo del extracto está vacío.", "ARCHIVO_VACIO");
  }

  if (entrada.buffer.length > MAX_TAMANO_EXTRACTO_BYTES) {
    throw new ErrorLectorExtracto(
      "El archivo supera el tamaño máximo permitido de 5 MB.",
      "ARCHIVO_DEMASIADO_GRANDE",
    );
  }

  const formato = detectarFormatoArchivo(entrada.nombreArchivo, entrada.mimeType);
  const hashArchivoSha256 = createHash("sha256").update(entrada.buffer).digest("hex");

  const filas =
    formato === "XLSX" ? await leerFilasXlsx(entrada.buffer) : leerFilasCsv(entrada.buffer);
  if (filas.length === 0) {
    throw new ErrorLectorExtracto("El extracto no contiene filas legibles.", "EXTRACTO_VACIO");
  }

  const mapeo = detectarMapeoColumnas(filas);
  if (!mapeo) {
    throw new ErrorLectorExtracto(
      "No se reconocieron las columnas del extracto Interbank. Verifica que incluya Fecha, Descripción y Monto (o Cargo y Abono).",
      "ENCABEZADOS_NO_RECONOCIDOS",
    );
  }

  const filasDatos = filas.slice(mapeo.indiceEncabezado + 1);
  if (filasDatos.length > MAX_FILAS_EXTRACTO) {
    throw new ErrorLectorExtracto(
      `El extracto supera el límite máximo de ${MAX_FILAS_EXTRACTO} filas por carga.`,
      "DEMASIADAS_FILAS",
    );
  }

  const movimientos: MovimientoExtractoLeido[] = [];
  const erroresPorFila: ErrorFilaExtracto[] = [];
  const contadorOcurrencias = new Map<string, number>();

  for (let i = 0; i < filasDatos.length; i += 1) {
    const fila = filasDatos[i];
    const numeroFila = mapeo.indiceEncabezado + 2 + i;
    if (!fila || esFilaVacia(fila)) {
      continue;
    }

    const descripcion = celdaParaTexto(fila[mapeo.descripcion]).replace(/\s+/g, " ");
    const fechaCruda = fila[mapeo.fecha];
    const fecha = parsearFechaExtracto(fechaCruda);

    if (!fecha && (celdaParaTexto(fechaCruda) === "" || esFilaResumen(descripcion))) {
      if (esFilaResumen(descripcion) || esFilaResumen(celdaParaTexto(fechaCruda))) {
        continue;
      }
      erroresPorFila.push({ fila: numeroFila, mensaje: "Falta la fecha del movimiento." });
      continue;
    }

    if (!fecha) {
      erroresPorFila.push({
        fila: numeroFila,
        mensaje: "La fecha no tiene un formato válido (usa DD/MM/AAAA o AAAA-MM-DD).",
      });
      continue;
    }

    if (!descripcion) {
      erroresPorFila.push({ fila: numeroFila, mensaje: "Falta la descripción o glosa bancaria." });
      continue;
    }

    let monto: Prisma.Decimal | null = null;
    if (mapeo.monto !== null) {
      const parsed = parsearMontoExtracto(fila[mapeo.monto]);
      if (parsed === null) {
        erroresPorFila.push({ fila: numeroFila, mensaje: "El monto no tiene un formato válido." });
        continue;
      }
      monto = parsed;
    } else if (mapeo.cargo !== null && mapeo.abono !== null) {
      const cargoTexto = celdaParaTexto(fila[mapeo.cargo]);
      const abonoTexto = celdaParaTexto(fila[mapeo.abono]);
      const cargo = cargoTexto ? parsearMontoExtracto(fila[mapeo.cargo]) : null;
      const abono = abonoTexto ? parsearMontoExtracto(fila[mapeo.abono]) : null;

      if (cargoTexto && cargo === null) {
        erroresPorFila.push({ fila: numeroFila, mensaje: "El importe de cargo no es válido." });
        continue;
      }
      if (abonoTexto && abono === null) {
        erroresPorFila.push({ fila: numeroFila, mensaje: "El importe de abono no es válido." });
        continue;
      }

      const cargoActivo = cargo !== null && !cargo.isZero();
      const abonoActivo = abono !== null && !abono.isZero();

      if (cargoActivo && abonoActivo) {
        erroresPorFila.push({
          fila: numeroFila,
          mensaje: "La fila tiene cargo y abono al mismo tiempo.",
        });
        continue;
      }
      if (!cargoActivo && !abonoActivo) {
        erroresPorFila.push({
          fila: numeroFila,
          mensaje: "La fila no tiene un importe de cargo ni abono mayor a cero.",
        });
        continue;
      }

      monto = cargoActivo ? cargo.abs().neg() : abono!.abs();
    }

    if (!monto || monto.isZero()) {
      erroresPorFila.push({
        fila: numeroFila,
        mensaje: "El monto del movimiento no puede ser cero.",
      });
      continue;
    }

    let monedaFila: MonedaBanco = entrada.monedaCuenta;
    if (mapeo.moneda !== null) {
      const textoMoneda = celdaParaTexto(fila[mapeo.moneda]);
      if (textoMoneda) {
        const parsedMoneda = parsearMonedaExtracto(textoMoneda);
        if (!parsedMoneda) {
          erroresPorFila.push({
            fila: numeroFila,
            mensaje: "La moneda indicada no corresponde a PEN ni USD.",
          });
          continue;
        }
        if (parsedMoneda !== entrada.monedaCuenta) {
          erroresPorFila.push({
            fila: numeroFila,
            mensaje: `La moneda de la fila (${parsedMoneda}) no coincide con la cuenta seleccionada (${entrada.monedaCuenta}).`,
          });
          continue;
        }
        monedaFila = parsedMoneda;
      }
    }

    const referenciaCruda = mapeo.referencia !== null ? celdaParaTexto(fila[mapeo.referencia]) : "";
    const referenciaBanco = referenciaCruda ? referenciaCruda.slice(0, 120) : null;
    const fechaIso = fecha.toISOString().slice(0, 10);
    const montoNormalizado = monto.toDecimalPlaces(2, MODO_REDONDEO);
    const referenciaClave = referenciaBanco || descripcion;
    const claveBaseSinOcurrencia = [
      cuentaId,
      fechaIso,
      montoNormalizado.toFixed(2),
      monedaFila,
      normalizarReferenciaDeduplicacion(referenciaClave),
    ].join("|");

    const ocurrencia = (contadorOcurrencias.get(claveBaseSinOcurrencia) ?? 0) + 1;
    contadorOcurrencias.set(claveBaseSinOcurrencia, ocurrencia);

    const claveDeduplicacion = calcularClaveDeduplicacionMovimiento({
      cuentaId,
      fechaIso,
      monto: montoNormalizado,
      moneda: monedaFila,
      referenciaODescripcion: referenciaClave,
      ocurrenciaEnExtracto: ocurrencia,
    });

    movimientos.push({
      fila: numeroFila,
      fecha,
      fechaIso,
      descripcion: descripcion.slice(0, 280),
      referenciaBanco,
      monto: montoNormalizado,
      moneda: monedaFila,
      claveDeduplicacion,
    });
  }

  if (erroresPorFila.length > 0) {
    const resumen = erroresPorFila
      .slice(0, 3)
      .map((err) => `Fila ${err.fila}: ${err.mensaje}`)
      .join(" ");
    throw new ErrorLectorExtracto(
      `Se encontraron ${erroresPorFila.length} errores en el extracto. ${resumen}`,
      "FILAS_INVALIDAS",
      erroresPorFila,
    );
  }

  if (movimientos.length === 0) {
    throw new ErrorLectorExtracto(
      "El extracto no contiene movimientos válidos para importar.",
      "EXTRACTO_VACIO",
    );
  }

  return {
    formato,
    hashArchivoSha256,
    totalFilasLeidas: movimientos.length,
    movimientos,
  };
}
