import type {
  BarraOneSheetEditable,
  IndicadorAvanceEditable,
  IndicadoresOneSheetEditables,
} from "./types";

const PATRON_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function exigirTextoNoVacio(valor: unknown, campo: string, maxLargo = 500): string {
  if (typeof valor !== "string") {
    throw new Error(`El campo "${campo}" debe ser un texto.`);
  }
  const limpio = valor.trim();
  if (limpio.length === 0) {
    throw new Error(`El campo "${campo}" no puede estar vacío.`);
  }
  if (limpio.length > maxLargo) {
    throw new Error(`El campo "${campo}" supera el máximo permitido de ${maxLargo} caracteres.`);
  }
  return limpio;
}

function exigirNumeroFinitoNoNegativo(valor: unknown, campo: string): number {
  if (typeof valor !== "number" || !Number.isFinite(valor)) {
    throw new Error(`El campo "${campo}" debe ser un número válido.`);
  }
  if (valor < 0) {
    throw new Error(`El campo "${campo}" no puede ser negativo.`);
  }
  return valor;
}

function exigirPorcentaje(valor: unknown, campo: string): number {
  const num = exigirNumeroFinitoNoNegativo(valor, campo);
  if (num > 100) {
    throw new Error(`El campo "${campo}" debe estar entre 0 y 100.`);
  }
  return Math.round(num * 100) / 100;
}

export function validarMesOneSheet(mes: unknown): string {
  if (typeof mes !== "string") {
    throw new Error("El mes del One Sheet debe tener formato AAAA-MM.");
  }
  const limpio = mes.trim();
  if (!PATRON_MES.test(limpio)) {
    throw new Error(
      "El mes del One Sheet debe tener formato válido AAAA-MM (por ejemplo 2026-11).",
    );
  }
  return limpio;
}

export function validarResumenEjecutivo(resumen: unknown): string {
  return exigirTextoNoVacio(resumen, "resumenEjecutivo", 2000);
}

function validarBarras(valor: unknown): BarraOneSheetEditable[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new Error('El campo "barras" debe incluir al menos un mes.');
  }
  if (valor.length > 24) {
    throw new Error('El campo "barras" no puede superar 24 periodos.');
  }

  return valor.map((item, idx) => {
    if (!esObjetoPlano(item)) {
      throw new Error(`La barra en la posición ${idx + 1} debe ser un objeto válido.`);
    }
    return {
      mes: exigirTextoNoVacio(item.mes, `barras[${idx}].mes`, 20),
      mensual: exigirNumeroFinitoNoNegativo(item.mensual, `barras[${idx}].mensual`),
      acumulado: exigirNumeroFinitoNoNegativo(item.acumulado, `barras[${idx}].acumulado`),
    };
  });
}

function validarColumnasTabla(valor: unknown): string[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new Error('El campo "columnasTabla" debe incluir al menos una columna.');
  }
  if (valor.length > 12) {
    throw new Error('El campo "columnasTabla" no puede superar 12 columnas.');
  }

  return valor.map((col, idx) => exigirTextoNoVacio(col, `columnasTabla[${idx}]`, 60));
}

function validarFilasEjecucion(valor: unknown, cantidadColumnas: number): string[][] {
  if (!Array.isArray(valor)) {
    throw new Error('El campo "filasEjecucion" debe ser una lista de filas.');
  }
  if (valor.length > 40) {
    throw new Error('El campo "filasEjecucion" no puede superar 40 filas.');
  }

  return valor.map((fila, idx) => {
    if (!Array.isArray(fila)) {
      throw new Error(`La fila ${idx + 1} de ejecución debe ser una lista de celdas.`);
    }
    if (fila.length !== cantidadColumnas) {
      throw new Error(
        `La fila ${idx + 1} de ejecución tiene ${fila.length} celdas y se esperaban ${cantidadColumnas}.`,
      );
    }
    return fila.map((celda, colIdx) => {
      if (typeof celda !== "string") {
        throw new Error(`La celda (${idx + 1}, ${colIdx + 1}) de ejecución debe ser un texto.`);
      }
      const limpio = celda.trim();
      if (limpio.length > 120) {
        throw new Error(`La celda (${idx + 1}, ${colIdx + 1}) supera el máximo de 120 caracteres.`);
      }
      return limpio;
    });
  });
}

function validarIndicadoresAvance(valor: unknown): IndicadorAvanceEditable[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new Error('El campo "indicadoresAvance" debe incluir al menos un indicador.');
  }
  if (valor.length > 8) {
    throw new Error('El campo "indicadoresAvance" no puede superar 8 indicadores.');
  }

  return valor.map((item, idx) => {
    if (!esObjetoPlano(item)) {
      throw new Error(
        `El indicador de avance en la posición ${idx + 1} debe ser un objeto válido.`,
      );
    }
    return {
      etiqueta: exigirTextoNoVacio(item.etiqueta, `indicadoresAvance[${idx}].etiqueta`, 60),
      porcentaje: exigirPorcentaje(item.porcentaje, `indicadoresAvance[${idx}].porcentaje`),
      subtitulo: exigirTextoNoVacio(item.subtitulo, `indicadoresAvance[${idx}].subtitulo`, 80),
    };
  });
}

export function validarIndicadoresOneSheet(input: unknown): IndicadoresOneSheetEditables {
  if (!esObjetoPlano(input)) {
    throw new Error("Los indicadores del One Sheet deben ser un objeto JSON válido.");
  }

  const tituloGrafico = exigirTextoNoVacio(input.tituloGrafico, "tituloGrafico", 120);
  const barras = validarBarras(input.barras);
  const tituloTabla = exigirTextoNoVacio(input.tituloTabla, "tituloTabla", 120);
  const columnasTabla = validarColumnasTabla(input.columnasTabla);
  const filasEjecucion = validarFilasEjecucion(input.filasEjecucion, columnasTabla.length);
  const tituloAvance = exigirTextoNoVacio(input.tituloAvance, "tituloAvance", 120);
  const indicadoresAvance = validarIndicadoresAvance(input.indicadoresAvance);

  let ltvPorcentaje: number | null;
  if (input.ltvPorcentaje === null || input.ltvPorcentaje === undefined) {
    ltvPorcentaje = null;
  } else {
    ltvPorcentaje = exigirPorcentaje(input.ltvPorcentaje, "ltvPorcentaje");
  }

  const notaPie = exigirTextoNoVacio(input.notaPie, "notaPie", 500);

  return {
    tituloGrafico,
    barras,
    tituloTabla,
    columnasTabla,
    filasEjecucion,
    tituloAvance,
    indicadoresAvance,
    ltvPorcentaje,
    notaPie,
  };
}

export function crearIndicadoresPorDefecto(moneda: "PEN" | "USD"): IndicadoresOneSheetEditables {
  const etiquetaMoneda = moneda === "PEN" ? "S/" : "US$";

  return {
    tituloGrafico: `Evolución de cobranzas y ventas (${etiquetaMoneda} miles)`,
    barras: [
      { mes: "Jul", mensual: 120, acumulado: 120 },
      { mes: "Ago", mensual: 135, acumulado: 255 },
      { mes: "Set", mensual: 128, acumulado: 383 },
      { mes: "Oct", mensual: 142, acumulado: 525 },
      { mes: "Nov", mensual: 148, acumulado: 673 },
    ],
    tituloTabla: "Ejecución operativa y comercial",
    columnasTabla: ["Concepto", "Meta", `Monto (${etiquetaMoneda})`, "Avance", "Estado"],
    filasEjecucion: [
      ["Colocación del fondo", "100 %", "0.00", "0 %", "Pendiente de actualización"],
      ["Total", "100 %", "0.00", "0 %", "En seguimiento"],
    ],
    tituloAvance: "Avance de ejecución",
    indicadoresAvance: [
      { etiqueta: "Colocado", porcentaje: 90, subtitulo: "del patrimonio" },
      { etiqueta: "Cobrado al día", porcentaje: 100, subtitulo: "de cuotas vencidas" },
      { etiqueta: "Ejecución", porcentaje: 65, subtitulo: "del plan anual" },
      { etiqueta: "Plazo", porcentaje: 40, subtitulo: "transcurrido" },
    ],
    ltvPorcentaje: null,
    notaPie:
      "Fuente: registros operativos de Lockbridge Capital SAC y valorización mensual del fondo. Las rentabilidades pasadas no garantizan resultados futuros.",
  };
}
