import { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import {
  aDecimal,
  etiquetaEstadoCierre,
  formatearFechaDocumento,
  formatearMesEtiqueta,
  neutralizarCeldaFormula,
  sanitizarNombreArchivoReporte,
} from "./formato";
import {
  construirFilasPagos,
  construirFilasParticipes,
  construirFilasValorCuota,
  NOTA_RENTABILIDAD_HISTORICA,
} from "./memoria";
import { argbExcel, obtenerPaletaReporte } from "./paleta";
import type { DatosBaseFondoAnio, ReporteXlsxTipo } from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MAX_ENTERO_SEGURO = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Asigna un valor `Decimal` a una celda de Excel preservando exactitud.
 * Si el entero escalado excede `Number.MAX_SAFE_INTEGER`, escribe texto exacto
 * para impedir pérdida de precisión por redondeo IEEE 754.
 */
function asignarCeldaDecimal(
  cell: ExcelJS.Cell,
  valorCrudo: string | Prisma.Decimal | null,
  decimales: number,
  numFmt: string,
): void {
  if (valorCrudo === null || valorCrudo === undefined) {
    cell.value = "";
    cell.alignment = { horizontal: "right" };
    return;
  }

  const decimal = aDecimal(valorCrudo).toDecimalPlaces(decimales, Prisma.Decimal.ROUND_HALF_UP);
  const textoExacto = decimal.toFixed(decimales);
  const digitosEscalados = textoExacto.replace(".", "").replace(/^-/, "");

  let cabeExactoEnNumber = false;
  try {
    cabeExactoEnNumber = BigInt(digitosEscalados || "0") <= MAX_ENTERO_SEGURO;
  } catch {
    cabeExactoEnNumber = false;
  }

  if (cabeExactoEnNumber) {
    cell.value = Number(textoExacto);
    cell.numFmt = numFmt;
  } else {
    cell.value = textoExacto;
    cell.numFmt = "@";
  }
  cell.alignment = { horizontal: "right" };
}

function asignarCeldaTexto(cell: ExcelJS.Cell, valor: string | null | undefined): void {
  cell.value = neutralizarCeldaFormula(valor);
  cell.alignment = { horizontal: "left", vertical: "middle" };
}

function aplicarEstiloEncabezado(
  row: ExcelJS.Row,
  totalCols: number,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): void {
  row.height = 24;
  for (let c = 1; c <= totalCols; c += 1) {
    const cell = row.getCell(c);
    cell.font = {
      name: paleta.fontSans,
      size: 10,
      bold: true,
      color: { argb: argbExcel(paleta.inkInverse) },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argbExcel(paleta.navy) },
    };
    cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
    cell.border = {
      bottom: { style: "medium", color: { argb: argbExcel(paleta.gold) } },
    };
  }
}

function aplicarBordeFilaDatos(
  row: ExcelJS.Row,
  totalCols: number,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
  esPar: boolean,
): void {
  row.height = 20;
  for (let c = 1; c <= totalCols; c += 1) {
    const cell = row.getCell(c);
    if (!cell.font) {
      cell.font = { name: paleta.fontSans, size: 10, color: { argb: argbExcel(paleta.ink) } };
    } else {
      cell.font = {
        ...cell.font,
        name: paleta.fontSans,
        size: 10,
        color: cell.font.color ?? { argb: argbExcel(paleta.ink) },
      };
    }
    if (esPar) {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: argbExcel(paleta.surfaceSunken) },
      };
    }
    cell.border = {
      bottom: { style: "thin", color: { argb: argbExcel(paleta.line) } },
    };
  }
}

function aplicarCabeceraInstitucional(
  sheet: ExcelJS.Worksheet,
  titulo: string,
  subtitulo: string,
  totalCols: number,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): number {
  sheet.mergeCells(1, 1, 1, totalCols);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = neutralizarCeldaFormula(titulo);
  titleCell.font = {
    name: paleta.fontSans,
    size: 13,
    bold: true,
    color: { argb: argbExcel(paleta.navy) },
  };
  titleCell.alignment = { horizontal: "left", vertical: "middle" };
  sheet.getRow(1).height = 24;

  sheet.mergeCells(2, 1, 2, totalCols);
  const subCell = sheet.getCell(2, 1);
  subCell.value = neutralizarCeldaFormula(subtitulo);
  subCell.font = {
    name: paleta.fontSans,
    size: 10,
    color: { argb: argbExcel(paleta.inkMuted) },
  };
  subCell.alignment = { horizontal: "left", vertical: "middle" };
  sheet.getRow(2).height = 18;

  sheet.getRow(3).height = 8;
  return 4;
}

function aplicarFilaTotal(
  row: ExcelJS.Row,
  totalCols: number,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): void {
  row.height = 22;
  for (let c = 1; c <= totalCols; c += 1) {
    const cell = row.getCell(c);
    cell.font = {
      name: paleta.fontSans,
      size: 10,
      bold: true,
      color: { argb: argbExcel(paleta.navy) },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argbExcel(paleta.infoBg) },
    };
    cell.border = {
      top: { style: "thin", color: { argb: argbExcel(paleta.blue) } },
      bottom: { style: "medium", color: { argb: argbExcel(paleta.navy) } },
    };
  }
}

function construirHojaParticipes(
  workbook: ExcelJS.Workbook,
  datos: DatosBaseFondoAnio,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): void {
  const sheet = workbook.addWorksheet("Registro de partícipes");
  const filasVc = construirFilasValorCuota(datos);
  const vcCierre = filasVc[0]?.valorCuota ?? null;
  const filas = construirFilasParticipes(datos, vcCierre);

  const encabezados = [
    "Fondo",
    "Código",
    "Moneda",
    "Partícipe",
    "Tipo persona",
    "Documento (enmascarado)",
    "Banco abono",
    "Cuenta (enmascarada)",
    "Fecha suscripción",
    "Monto comprometido",
    `Aportes ${datos.anio}`,
    "Aportes acumulados",
    "Cuotas vigentes",
    "Valor cuota cierre",
    "Valor estimado",
  ];

  const rowHeaderIdx = aplicarCabeceraInstitucional(
    sheet,
    `Registro de partícipes · ${datos.fondo.nombre}`,
    `Ejercicio ${datos.anio} · Moneda ${datos.fondo.moneda} · Corte ${formatearFechaDocumento(datos.fechaCorte)} · Datos personales enmascarados`,
    encabezados.length,
    paleta,
  );

  const headerRow = sheet.getRow(rowHeaderIdx);
  encabezados.forEach((h, idx) => {
    headerRow.getCell(idx + 1).value = h;
  });
  aplicarEstiloEncabezado(headerRow, encabezados.length, paleta);
  sheet.views = [{ state: "frozen", ySplit: rowHeaderIdx }];

  let totalComprometido = CERO;
  let totalAportesAnio = CERO;
  let totalAportesAcum = CERO;
  let totalCuotas = CERO;
  let totalValorEstimado = CERO;

  filas.forEach((fila, i) => {
    const r = sheet.getRow(rowHeaderIdx + 1 + i);
    asignarCeldaTexto(r.getCell(1), fila.fondoNombre);
    asignarCeldaTexto(r.getCell(2), fila.fondoCodigo);
    asignarCeldaTexto(r.getCell(3), fila.moneda);
    asignarCeldaTexto(r.getCell(4), fila.participeNombre);
    asignarCeldaTexto(r.getCell(5), fila.tipoPersonaEtiqueta);
    asignarCeldaTexto(r.getCell(6), fila.documentoEnmascarado);
    asignarCeldaTexto(r.getCell(7), fila.bancoAbono);
    asignarCeldaTexto(r.getCell(8), fila.cuentaAbonoEnmascarada);
    asignarCeldaTexto(r.getCell(9), fila.fechaSuscripcionIso);
    asignarCeldaDecimal(r.getCell(10), fila.montoComprometido, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(11), fila.aportesAnio, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(12), fila.aportesAcumulados, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(13), fila.cuotas, 8, "#,##0.00000000");
    asignarCeldaDecimal(r.getCell(14), fila.valorCuotaCierre, 8, "0.00000000");
    asignarCeldaDecimal(r.getCell(15), fila.valorEstimado, 2, "#,##0.00");
    aplicarBordeFilaDatos(r, encabezados.length, paleta, i % 2 === 1);

    totalComprometido = totalComprometido.add(aDecimal(fila.montoComprometido));
    totalAportesAnio = totalAportesAnio.add(aDecimal(fila.aportesAnio));
    totalAportesAcum = totalAportesAcum.add(aDecimal(fila.aportesAcumulados));
    totalCuotas = totalCuotas.add(aDecimal(fila.cuotas));
    if (fila.valorEstimado !== null) {
      totalValorEstimado = totalValorEstimado.add(aDecimal(fila.valorEstimado));
    }
  });

  const totalRow = sheet.getRow(rowHeaderIdx + 1 + filas.length);
  asignarCeldaTexto(totalRow.getCell(1), "Total");
  asignarCeldaTexto(totalRow.getCell(3), datos.fondo.moneda);
  asignarCeldaDecimal(totalRow.getCell(10), totalComprometido, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(11), totalAportesAnio, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(12), totalAportesAcum, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(13), totalCuotas, 8, "#,##0.00000000");
  asignarCeldaDecimal(totalRow.getCell(15), vcCierre ? totalValorEstimado : null, 2, "#,##0.00");
  aplicarFilaTotal(totalRow, encabezados.length, paleta);

  const anchos = [28, 14, 9, 28, 17, 22, 18, 20, 16, 18, 16, 18, 19, 17, 18];
  anchos.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });
}

function construirHojaValorCuota(
  workbook: ExcelJS.Workbook,
  datos: DatosBaseFondoAnio,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): void {
  const sheet = workbook.addWorksheet("Valor cuota y cuotas");
  const filas = construirFilasValorCuota(datos).slice().reverse();

  const encabezados = [
    "Fondo",
    "Código",
    "Moneda",
    "Fecha de cierre",
    "Mes",
    "Valor cuota",
    "Variación mes (%)",
    "Cuotas vigentes",
    "Patrimonio estimado",
    "Origen",
  ];

  const rowHeaderIdx = aplicarCabeceraInstitucional(
    sheet,
    `Valor cuota y cuotas · ${datos.fondo.nombre}`,
    `Ejercicio ${datos.anio} · Moneda ${datos.fondo.moneda} · ${NOTA_RENTABILIDAD_HISTORICA}`,
    encabezados.length,
    paleta,
  );

  const headerRow = sheet.getRow(rowHeaderIdx);
  encabezados.forEach((h, idx) => {
    headerRow.getCell(idx + 1).value = h;
  });
  aplicarEstiloEncabezado(headerRow, encabezados.length, paleta);
  sheet.views = [{ state: "frozen", ySplit: rowHeaderIdx }];

  filas.forEach((fila, i) => {
    const r = sheet.getRow(rowHeaderIdx + 1 + i);
    asignarCeldaTexto(r.getCell(1), datos.fondo.nombre);
    asignarCeldaTexto(r.getCell(2), datos.fondo.codigo);
    asignarCeldaTexto(r.getCell(3), fila.moneda);
    asignarCeldaTexto(r.getCell(4), fila.fechaIso);
    asignarCeldaTexto(r.getCell(5), formatearMesEtiqueta(fila.mes));
    asignarCeldaDecimal(r.getCell(6), fila.valorCuota, 8, "0.00000000");
    asignarCeldaDecimal(r.getCell(7), fila.variacionPct, 2, "0.00");
    asignarCeldaDecimal(r.getCell(8), fila.numeroCuotas, 8, "#,##0.00000000");
    asignarCeldaDecimal(r.getCell(9), fila.patrimonioEstimado, 2, "#,##0.00");
    asignarCeldaTexto(r.getCell(10), fila.origen);
    aplicarBordeFilaDatos(r, encabezados.length, paleta, i % 2 === 1);
  });

  const anchos = [28, 14, 9, 15, 16, 15, 16, 19, 20, 28];
  anchos.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });
}

function construirHojaPagos(
  workbook: ExcelJS.Workbook,
  datos: DatosBaseFondoAnio,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): void {
  const sheet = workbook.addWorksheet("Pagos del año");
  const filas = construirFilasPagos(datos);

  const encabezados = [
    "Fondo",
    "Código",
    "Moneda",
    "Fecha programada",
    "Fecha pagada",
    "Partícipe",
    "Documento (enmascarado)",
    "Tipo de abono",
    "Estado",
    "Monto bruto",
    "Retención IR",
    "Neto a pagar",
  ];

  const rowHeaderIdx = aplicarCabeceraInstitucional(
    sheet,
    `Pagos del año ${datos.anio} · ${datos.fondo.nombre}`,
    `Moneda ${datos.fondo.moneda} · Corte ${formatearFechaDocumento(datos.fechaCorte)} · Sin números de cuenta completos`,
    encabezados.length,
    paleta,
  );

  const headerRow = sheet.getRow(rowHeaderIdx);
  encabezados.forEach((h, idx) => {
    headerRow.getCell(idx + 1).value = h;
  });
  aplicarEstiloEncabezado(headerRow, encabezados.length, paleta);
  sheet.views = [{ state: "frozen", ySplit: rowHeaderIdx }];

  let totalBruto = CERO;
  let totalRetencion = CERO;
  let totalNeto = CERO;

  filas.forEach((fila, i) => {
    const r = sheet.getRow(rowHeaderIdx + 1 + i);
    asignarCeldaTexto(r.getCell(1), fila.fondoNombre);
    asignarCeldaTexto(r.getCell(2), fila.fondoCodigo);
    asignarCeldaTexto(r.getCell(3), fila.moneda);
    asignarCeldaTexto(r.getCell(4), fila.fechaProgramadaIso);
    asignarCeldaTexto(r.getCell(5), fila.fechaPagadaIso ?? "");
    asignarCeldaTexto(r.getCell(6), fila.participeNombre);
    asignarCeldaTexto(r.getCell(7), fila.documentoEnmascarado);
    asignarCeldaTexto(r.getCell(8), fila.tipoEtiqueta);
    asignarCeldaTexto(r.getCell(9), fila.estadoEtiqueta);
    asignarCeldaDecimal(r.getCell(10), fila.monto, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(11), fila.retencionIr, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(12), fila.netoAPagar, 2, "#,##0.00");
    aplicarBordeFilaDatos(r, encabezados.length, paleta, i % 2 === 1);

    if (fila.estadoCodigo !== "ANULADO") {
      totalBruto = totalBruto.add(aDecimal(fila.monto));
      if (fila.retencionIr !== null) {
        totalRetencion = totalRetencion.add(aDecimal(fila.retencionIr));
      }
      if (fila.netoAPagar !== null) {
        totalNeto = totalNeto.add(aDecimal(fila.netoAPagar));
      }
    }
  });

  const totalRow = sheet.getRow(rowHeaderIdx + 1 + filas.length);
  asignarCeldaTexto(totalRow.getCell(1), "Total (sin anulados)");
  asignarCeldaTexto(totalRow.getCell(3), datos.fondo.moneda);
  asignarCeldaDecimal(totalRow.getCell(10), totalBruto, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(11), totalRetencion, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(12), totalNeto, 2, "#,##0.00");
  aplicarFilaTotal(totalRow, encabezados.length, paleta);

  const anchos = [28, 14, 9, 17, 15, 28, 22, 15, 14, 16, 15, 16];
  anchos.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });
}

function construirHojasResultadoOperativo(
  workbook: ExcelJS.Workbook,
  datos: DatosBaseFondoAnio,
  paleta: ReturnType<typeof obtenerPaletaReporte>,
): void {
  // Hoja 1: Cierres mensuales
  const sCierres = workbook.addWorksheet("Cierres mensuales");
  const encCierres = [
    "Mes",
    "Versión",
    "Moneda",
    "Patrimonio neto",
    "Número de cuotas",
    "Valor cuota",
    "Estado",
    "Aprobado por",
    "Fecha aprobación",
    "Observaciones",
  ];
  const headerIdx1 = aplicarCabeceraInstitucional(
    sCierres,
    `Resultado operativo · Cierres mensuales ${datos.anio}`,
    `${datos.fondo.nombre} (${datos.fondo.codigo}) · Moneda ${datos.fondo.moneda}`,
    encCierres.length,
    paleta,
  );
  const hr1 = sCierres.getRow(headerIdx1);
  encCierres.forEach((h, idx) => {
    hr1.getCell(idx + 1).value = h;
  });
  aplicarEstiloEncabezado(hr1, encCierres.length, paleta);
  sCierres.views = [{ state: "frozen", ySplit: headerIdx1 }];

  const cierresOrdenados = [...datos.cierresMensuales].sort((a, b) =>
    a.mes !== b.mes ? a.mes.localeCompare(b.mes) : a.version - b.version,
  );
  cierresOrdenados.forEach((c, i) => {
    const r = sCierres.getRow(headerIdx1 + 1 + i);
    asignarCeldaTexto(r.getCell(1), formatearMesEtiqueta(c.mes));
    r.getCell(2).value = c.version;
    r.getCell(2).alignment = { horizontal: "center" };
    asignarCeldaTexto(r.getCell(3), c.moneda);
    asignarCeldaDecimal(r.getCell(4), c.patrimonioNeto, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(5), c.numeroCuotas, 8, "#,##0.00000000");
    asignarCeldaDecimal(r.getCell(6), c.valorCuota, 8, "0.00000000");
    asignarCeldaTexto(r.getCell(7), etiquetaEstadoCierre(c.estado));
    asignarCeldaTexto(r.getCell(8), c.aprobadoPorCorreo ?? "");
    asignarCeldaTexto(r.getCell(9), c.aprobadoEn ? c.aprobadoEn.toISOString().slice(0, 10) : "");
    asignarCeldaTexto(r.getCell(10), c.observaciones ?? "");
    aplicarBordeFilaDatos(r, encCierres.length, paleta, i % 2 === 1);
  });
  [18, 9, 9, 18, 19, 15, 13, 26, 16, 36].forEach((w, idx) => {
    sCierres.getColumn(idx + 1).width = w;
  });

  // Hoja 2: Flujo real vs proyectado
  const sFlujos = workbook.addWorksheet("Flujo real vs proyectado");
  const encFlujos = [
    "Mes",
    "Moneda",
    "Flujo proyectado",
    "Flujo real",
    "Desviación",
    "Desviación (%)",
    "Comentario",
  ];
  const headerIdx2 = aplicarCabeceraInstitucional(
    sFlujos,
    `Flujo real contra proyectado ${datos.anio}`,
    `${datos.fondo.nombre} (${datos.fondo.codigo}) · Moneda ${datos.fondo.moneda}`,
    encFlujos.length,
    paleta,
  );
  const hr2 = sFlujos.getRow(headerIdx2);
  encFlujos.forEach((h, idx) => {
    hr2.getCell(idx + 1).value = h;
  });
  aplicarEstiloEncabezado(hr2, encFlujos.length, paleta);
  sFlujos.views = [{ state: "frozen", ySplit: headerIdx2 }];

  const flujosOrdenados = [...datos.flujosMensuales].sort((a, b) => a.mes.localeCompare(b.mes));
  let totalProy = CERO;
  let totalReal = CERO;

  flujosOrdenados.forEach((f, i) => {
    const proy = aDecimal(f.flujoProyectado);
    const real = aDecimal(f.flujoReal);
    const desv = real.sub(proy);
    const desvPct = proy.abs().greaterThan(0)
      ? desv.mul(CIEN).div(proy.abs()).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      : null;

    const r = sFlujos.getRow(headerIdx2 + 1 + i);
    asignarCeldaTexto(r.getCell(1), formatearMesEtiqueta(f.mes));
    asignarCeldaTexto(r.getCell(2), f.moneda);
    asignarCeldaDecimal(r.getCell(3), proy, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(4), real, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(5), desv, 2, "#,##0.00");
    asignarCeldaDecimal(r.getCell(6), desvPct, 2, "0.00");
    asignarCeldaTexto(r.getCell(7), f.comentario ?? "");
    aplicarBordeFilaDatos(r, encFlujos.length, paleta, i % 2 === 1);

    totalProy = totalProy.add(proy);
    totalReal = totalReal.add(real);
  });

  const desvTotal = totalReal.sub(totalProy);
  const desvTotalPct = totalProy.abs().greaterThan(0)
    ? desvTotal.mul(CIEN).div(totalProy.abs()).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
    : null;
  const totalRow = sFlujos.getRow(headerIdx2 + 1 + flujosOrdenados.length);
  asignarCeldaTexto(totalRow.getCell(1), "Total acumulado");
  asignarCeldaTexto(totalRow.getCell(2), datos.fondo.moneda);
  asignarCeldaDecimal(totalRow.getCell(3), totalProy, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(4), totalReal, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(5), desvTotal, 2, "#,##0.00");
  asignarCeldaDecimal(totalRow.getCell(6), desvTotalPct, 2, "0.00");
  aplicarFilaTotal(totalRow, encFlujos.length, paleta);

  [18, 9, 18, 18, 16, 15, 40].forEach((w, idx) => {
    sFlujos.getColumn(idx + 1).width = w;
  });
}

export async function generarXlsxReporte(
  tipo: ReporteXlsxTipo,
  datos: DatosBaseFondoAnio,
): Promise<{ bytes: Buffer; nombreArchivo: string }> {
  const paleta = obtenerPaletaReporte();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Lockbridge Capital SAC";
  workbook.created = new Date(datos.fechaCorte);
  workbook.modified = new Date();
  workbook.title = `${datos.fondo.codigo} - ${tipo} - ${datos.anio}`;

  let sufijo: string;
  switch (tipo) {
    case "participes":
      construirHojaParticipes(workbook, datos, paleta);
      sufijo = "registro-participes";
      break;
    case "valor_cuota":
      construirHojaValorCuota(workbook, datos, paleta);
      sufijo = "valor-cuota";
      break;
    case "pagos":
      construirHojaPagos(workbook, datos, paleta);
      sufijo = "pagos";
      break;
    case "resultado_operativo":
      construirHojasResultadoOperativo(workbook, datos, paleta);
      sufijo = "resultado-operativo";
      break;
  }

  const raw = await workbook.xlsx.writeBuffer();
  const bytes = Buffer.from(raw);
  const codigoLimpio = sanitizarNombreArchivoReporte(datos.fondo.codigo.toLowerCase());
  const nombreArchivo = sanitizarNombreArchivoReporte(
    `${codigoLimpio}-${sufijo}-${datos.anio}.xlsx`,
  );

  return { bytes, nombreArchivo };
}
