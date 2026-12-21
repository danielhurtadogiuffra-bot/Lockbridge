import ExcelJS from "exceljs";
import { COLUMNAS_REQUERIDAS, CONFIG_LECTURA_EXCEL, resolverCampoPorEncabezado } from "./mapeo";
import {
  ErrorImportacion,
  type CampoImportacion,
  type FilaCrudaExcel,
  type ResultadoLecturaExcel,
} from "./types";

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

/**
 * Convierte distintos tipos de valor de celda de ExcelJS (primitivos, Date, richText,
 * hyperlink y fórmula resuelta) en un valor plano procesable por el validador.
 */
function extraerValorCelda(valor: unknown): unknown {
  if (valor === null || valor === undefined) {
    return null;
  }
  if (valor instanceof Date) {
    return valor;
  }
  if (typeof valor === "string" || typeof valor === "number" || typeof valor === "boolean") {
    return valor;
  }
  if (esObjeto(valor)) {
    if ("error" in valor && typeof valor.error === "string") {
      return `ERROR_EXCEL:${valor.error}`;
    }
    if ("result" in valor) {
      if (valor.result === undefined || valor.result === null) {
        return null;
      }
      return extraerValorCelda(valor.result);
    }
    if ("richText" in valor && Array.isArray(valor.richText)) {
      return valor.richText
        .map((parte) => (esObjeto(parte) && typeof parte.text === "string" ? parte.text : ""))
        .join("");
    }
    if ("text" in valor) {
      if (typeof valor.text === "string") {
        return valor.text;
      }
      return extraerValorCelda(valor.text);
    }
  }
  return String(valor);
}

function esValorVacio(valor: unknown): boolean {
  if (valor === null || valor === undefined) {
    return true;
  }
  if (typeof valor === "string") {
    return valor.trim().length === 0;
  }
  return false;
}

function convertirAArrayBuffer(entrada: Buffer | ArrayBuffer | Uint8Array): ArrayBuffer {
  if (entrada instanceof ArrayBuffer) {
    return entrada;
  }
  const copia = new Uint8Array(entrada.byteLength);
  copia.set(new Uint8Array(entrada.buffer, entrada.byteOffset, entrada.byteLength));
  return copia.buffer;
}

function seleccionarHoja(workbook: ExcelJS.Workbook): ExcelJS.Worksheet {
  if (CONFIG_LECTURA_EXCEL.hojaPreferida) {
    const hojaNombrada = workbook.getWorksheet(CONFIG_LECTURA_EXCEL.hojaPreferida);
    if (!hojaNombrada) {
      throw new ErrorImportacion(
        "ARCHIVO_INVALIDO",
        400,
        `El archivo no contiene la hoja esperada "${CONFIG_LECTURA_EXCEL.hojaPreferida}".`,
      );
    }
    return hojaNombrada;
  }

  const primeraHoja = workbook.worksheets[0];
  if (!primeraHoja) {
    throw new ErrorImportacion(
      "ARCHIVO_VACIO",
      400,
      "El archivo Excel no contiene hojas con datos.",
    );
  }
  return primeraHoja;
}

/**
 * Lee un archivo `.xlsx` desde memoria y extrae las filas crudas mapeadas según `mapeo.ts`.
 */
export async function leerTrackerExcel(
  entrada: Buffer | ArrayBuffer | Uint8Array,
): Promise<ResultadoLecturaExcel> {
  if (entrada.byteLength === 0) {
    throw new ErrorImportacion("ARCHIVO_VACIO", 400, "El archivo seleccionado está vacío.");
  }

  if (entrada.byteLength > CONFIG_LECTURA_EXCEL.tamanoMaximoBytes) {
    const limiteMb = Math.floor(CONFIG_LECTURA_EXCEL.tamanoMaximoBytes / (1024 * 1024));
    throw new ErrorImportacion(
      "ARCHIVO_INVALIDO",
      400,
      `El archivo supera el tamaño máximo permitido de ${limiteMb} MB.`,
    );
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(convertirAArrayBuffer(entrada));
  } catch {
    throw new ErrorImportacion(
      "ARCHIVO_INVALIDO",
      400,
      "No se pudo leer el archivo. Verifica que sea un libro válido en formato .xlsx.",
    );
  }

  const hoja = seleccionarHoja(workbook);
  const filaEncabezados = hoja.getRow(CONFIG_LECTURA_EXCEL.filaEncabezados);

  const encabezadosDetectados: string[] = [];
  const indiceColumnaPorCampo = new Map<CampoImportacion, number>();
  const columnasMapeadas: Partial<Record<CampoImportacion, string>> = {};

  filaEncabezados.eachCell({ includeEmpty: false }, (celda, numeroColumna) => {
    const crudo = extraerValorCelda(celda.value);
    const texto = crudo === null || crudo === undefined ? "" : String(crudo).trim();
    if (!texto) {
      return;
    }
    encabezadosDetectados.push(texto);
    const campo = resolverCampoPorEncabezado(texto);
    if (campo && !indiceColumnaPorCampo.has(campo)) {
      indiceColumnaPorCampo.set(campo, numeroColumna);
      columnasMapeadas[campo] = texto;
    }
  });

  const columnasFaltantes = COLUMNAS_REQUERIDAS.filter(
    (campo) => !indiceColumnaPorCampo.has(campo),
  );

  const filas: FilaCrudaExcel[] = [];
  const ultimaFila = hoja.rowCount;
  const primeraFilaDatos = CONFIG_LECTURA_EXCEL.filaEncabezados + 1;

  for (let numeroFila = primeraFilaDatos; numeroFila <= ultimaFila; numeroFila += 1) {
    const fila = hoja.getRow(numeroFila);
    const valores: Partial<Record<CampoImportacion, unknown>> = {};
    let tieneContenido = false;

    for (const [campo, numeroColumna] of indiceColumnaPorCampo.entries()) {
      const valor = extraerValorCelda(fila.getCell(numeroColumna).value);
      valores[campo] = valor;
      if (!esValorVacio(valor)) {
        tieneContenido = true;
      }
    }

    if (!tieneContenido) {
      continue;
    }

    filas.push({
      numeroFila,
      valores,
    });

    if (filas.length > CONFIG_LECTURA_EXCEL.maximoFilasDatos) {
      throw new ErrorImportacion(
        "ARCHIVO_INVALIDO",
        400,
        `El archivo supera el máximo permitido de ${CONFIG_LECTURA_EXCEL.maximoFilasDatos} filas de datos.`,
      );
    }
  }

  return {
    nombreHoja: hoja.name,
    encabezadosDetectados,
    columnasMapeadas,
    columnasFaltantes,
    filas,
  };
}
