import { Prisma } from "@prisma/client";
import type { Decimal, MonedaCodigo } from "../fondos/types";
import {
  formatearMesCorto,
  formatearMesLargo,
  formatearMoneda,
  formatearNumero,
  formatearPorcentaje,
} from "../onesheet/formato";
import type { IndicadoresOneSheetEditables } from "../onesheet/types";
import { validarIndicadoresOneSheet, validarResumenEjecutivo } from "../onesheet/validacion";
import type {
  CierreMensualConVariacion,
  CierreMensualRegistro,
  ComparativaFlujo,
  EstadoCierreMensualCodigo,
  FlujoMensualCalculado,
  FlujoMensualRegistro,
  FondoResumenCierre,
  ResumenFlujoMensual,
  ValorCuotaReferencia,
  ValorCuotaReferenciaVista,
} from "./types";
import { ErrorCierre } from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

export const ETIQUETA_ESTADO_CIERRE: Record<EstadoCierreMensualCodigo, string> = {
  BORRADOR: "Borrador",
  APROBADO: "Aprobado",
  AJUSTE: "Ajuste",
};

/**
 * Calcula el valor cuota dividiendo patrimonio neto entre número de cuotas.
 * Usa exclusivamente `Prisma.Decimal` con redondeo a 8 decimales.
 */
export function calcularValorCuota(patrimonioNeto: Decimal, numeroCuotas: Decimal): Decimal {
  if (patrimonioNeto.isNegative()) {
    throw new ErrorCierre("VALIDACION", "El patrimonio neto no puede ser negativo.");
  }
  if (numeroCuotas.lte(CERO)) {
    throw new ErrorCierre(
      "VALIDACION",
      "El número de cuotas debe ser mayor a cero para calcular el valor cuota.",
    );
  }
  return patrimonioNeto.div(numeroCuotas).toDecimalPlaces(8, MODO_REDONDEO);
}

/**
 * Calcula la variación porcentual mensual entre dos valores cuota positivos.
 */
export function calcularVariacionPorcentual(
  actual: Decimal,
  anterior: Decimal | null,
): Decimal | null {
  if (!anterior || anterior.lte(CERO)) {
    return null;
  }
  return actual.sub(anterior).mul(CIEN).div(anterior).toDecimalPlaces(2, MODO_REDONDEO);
}

/**
 * Devuelve todos los cierres vigentes (última versión por mes) ordenados del más reciente
 * al más antiguo, con la variación porcentual calculada respecto al mes vigente anterior.
 */
export function construirSerieCierresVigentes(
  cierres: readonly CierreMensualRegistro[],
): CierreMensualConVariacion[] {
  const porMes = new Map<string, CierreMensualRegistro[]>();
  for (const cierre of cierres) {
    const lista = porMes.get(cierre.mes) ?? [];
    lista.push(cierre);
    porMes.set(cierre.mes, lista);
  }

  const mesesAsc = Array.from(porMes.keys()).sort((a, b) => a.localeCompare(b));
  const vigentesAsc: CierreMensualConVariacion[] = [];

  for (let i = 0; i < mesesAsc.length; i += 1) {
    const mes = mesesAsc[i]!;
    const versiones = [...(porMes.get(mes) ?? [])].sort((a, b) => a.version - b.version);
    const vigente = versiones[versiones.length - 1];
    if (!vigente) {
      continue;
    }

    const anterior = i > 0 ? (vigentesAsc[vigentesAsc.length - 1] ?? null) : null;
    const variacion = calcularVariacionPorcentual(vigente.valorCuota, anterior?.valorCuota ?? null);

    vigentesAsc.push({
      ...vigente,
      valorCuotaAnterior: anterior ? anterior.valorCuota : null,
      variacionMensualPorcentaje: variacion,
      cantidadAjustes: versiones.filter((v) => v.estado === "AJUSTE").length,
      tieneVersionesPosteriores: false,
    });
  }

  return vigentesAsc.reverse();
}

/**
 * Enriquece el historial completo de cierres y ajustes marcando cuáles tienen versiones posteriores.
 */
export function construirHistorialCierres(
  cierres: readonly CierreMensualRegistro[],
): CierreMensualConVariacion[] {
  const vigentesPorMes = new Map<string, CierreMensualConVariacion>();
  for (const v of construirSerieCierresVigentes(cierres)) {
    vigentesPorMes.set(v.mes, v);
  }

  const maxVersionPorMes = new Map<string, number>();
  const conteoAjustesPorMes = new Map<string, number>();
  for (const cierre of cierres) {
    const prevMax = maxVersionPorMes.get(cierre.mes) ?? 0;
    if (cierre.version > prevMax) {
      maxVersionPorMes.set(cierre.mes, cierre.version);
    }
    if (cierre.estado === "AJUSTE") {
      conteoAjustesPorMes.set(cierre.mes, (conteoAjustesPorMes.get(cierre.mes) ?? 0) + 1);
    }
  }

  return [...cierres]
    .sort((a, b) => {
      const diffMes = b.mes.localeCompare(a.mes);
      return diffMes !== 0 ? diffMes : b.version - a.version;
    })
    .map((cierre) => {
      const vigenteMes = vigentesPorMes.get(cierre.mes);
      const maxVersion = maxVersionPorMes.get(cierre.mes) ?? cierre.version;
      const variacion = calcularVariacionPorcentual(
        cierre.valorCuota,
        vigenteMes?.valorCuotaAnterior ?? null,
      );

      return {
        ...cierre,
        valorCuotaAnterior: vigenteMes?.valorCuotaAnterior ?? null,
        variacionMensualPorcentaje: variacion,
        cantidadAjustes: conteoAjustesPorMes.get(cierre.mes) ?? 0,
        tieneVersionesPosteriores: cierre.version < maxVersion,
      };
    });
}

/**
 * Calcula desviación monetaria y porcentual entre flujo real y flujo proyectado.
 */
export function calcularResumenFlujoMensual(
  mes: string,
  moneda: MonedaCodigo,
  flujoProyectado: Decimal,
  flujoReal: Decimal,
): ResumenFlujoMensual {
  const desviacionMonto = flujoReal.sub(flujoProyectado).toDecimalPlaces(2, MODO_REDONDEO);
  const desviacionPorcentaje = flujoProyectado.isZero()
    ? null
    : desviacionMonto.mul(CIEN).div(flujoProyectado.abs()).toDecimalPlaces(2, MODO_REDONDEO);

  let comparativa: ComparativaFlujo = "en_linea";
  if (desviacionMonto.lt(CERO)) {
    comparativa = "bajo";
  } else if (desviacionMonto.gt(CERO)) {
    comparativa = "sobre";
  }

  const etiquetaMes = formatearMesCorto(mes);
  const fraseMes = etiquetaMes.charAt(0).toUpperCase() + etiquetaMes.slice(1);

  let fraseResumen: string;
  if (comparativa === "en_linea") {
    fraseResumen = `${fraseMes} cerró en línea con lo proyectado (${formatearMoneda(flujoReal, moneda)}).`;
  } else if (desviacionPorcentaje !== null) {
    const absPct = desviacionPorcentaje.abs().toFixed(2);
    const direccion = comparativa === "bajo" ? "bajo" : "sobre";
    fraseResumen = `${fraseMes} quedó ${absPct} % ${direccion} lo proyectado (${formatearMoneda(desviacionMonto.abs(), moneda)}).`;
  } else {
    const direccion = comparativa === "bajo" ? "bajo" : "sobre";
    fraseResumen = `${fraseMes} quedó ${formatearMoneda(desviacionMonto.abs(), moneda)} ${direccion} lo proyectado.`;
  }

  return {
    desviacionMonto,
    desviacionPorcentaje,
    comparativa,
    fraseResumen,
  };
}

export function enriquecerFlujosMensuales(
  flujos: readonly FlujoMensualRegistro[],
): FlujoMensualCalculado[] {
  return [...flujos]
    .sort((a, b) => a.mes.localeCompare(b.mes))
    .map((flujo) => ({
      ...flujo,
      resumen: calcularResumenFlujoMensual(
        flujo.mes,
        flujo.moneda,
        flujo.flujoProyectado,
        flujo.flujoReal,
      ),
    }));
}

export function construirSerieReferenciaVista(
  valoresCuota: readonly ValorCuotaReferencia[],
): ValorCuotaReferenciaVista[] {
  const ordenados = [...valoresCuota].sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
  const resultado: ValorCuotaReferenciaVista[] = [];

  for (let i = 0; i < ordenados.length; i += 1) {
    const actual = ordenados[i]!;
    const anterior = i > 0 ? ordenados[i - 1]! : null;
    const variacion = calcularVariacionPorcentual(actual.valor, anterior?.valor ?? null);
    resultado.push({
      mes: actual.fecha.toISOString().slice(0, 7),
      fechaIso: actual.fecha.toISOString().slice(0, 10),
      moneda: actual.moneda,
      valor: actual.valor.toFixed(8),
      variacionPorcentaje: variacion ? variacion.toFixed(2) : null,
    });
  }

  return resultado.reverse();
}

export interface PayloadOneSheetDesdeCierre {
  fondoId: string;
  mes: string;
  resumenEjecutivo: string;
  indicadoresJson: IndicadoresOneSheetEditables;
}

/**
 * Construye el payload de borrador de One Sheet a partir de un cierre mensual y los flujos
 * registrados del fondo, validándolo con las reglas del paquete 6.
 */
export function construirPayloadOneSheetDesdeCierre(params: {
  fondo: FondoResumenCierre;
  cierre: CierreMensualConVariacion;
  flujos: readonly FlujoMensualCalculado[];
}): PayloadOneSheetDesdeCierre {
  const { fondo, cierre, flujos } = params;
  const etiquetaMoneda = fondo.moneda === "PEN" ? "S/" : "US$";
  const mesLargo = formatearMesLargo(cierre.mes);
  const flujoMes = flujos.find((f) => f.mes === cierre.mes) ?? null;

  const textoVariacion =
    cierre.variacionMensualPorcentaje !== null
      ? formatearPorcentaje(cierre.variacionMensualPorcentaje, 2, true)
      : "sin mes previo";

  const detalleEstado =
    cierre.estado === "AJUSTE"
      ? `ajuste auditado v${cierre.version}`
      : cierre.estado === "APROBADO"
        ? `aprobado v${cierre.version}`
        : `borrador v${cierre.version}`;

  const partesResumen = [
    `Cierre de ${mesLargo} de ${fondo.nombre} (${detalleEstado}).`,
    `El patrimonio neto cerró en ${formatearMoneda(cierre.patrimonioNeto, fondo.moneda)} distribuido en ${formatearNumero(cierre.numeroCuotas, 4)} cuotas, con valor cuota de ${formatearNumero(cierre.valorCuota, 4)} (${textoVariacion} frente al cierre anterior).`,
  ];

  if (flujoMes) {
    partesResumen.push(
      `El flujo neto real fue ${formatearMoneda(flujoMes.flujoReal, fondo.moneda)} frente a ${formatearMoneda(flujoMes.flujoProyectado, fondo.moneda)} proyectados.`,
    );
    if (flujoMes.comentario) {
      partesResumen.push(flujoMes.comentario);
    }
  }

  if (cierre.motivoAjuste) {
    partesResumen.push(`Motivo del ajuste: ${cierre.motivoAjuste}`);
  } else if (cierre.observaciones) {
    partesResumen.push(cierre.observaciones);
  }

  const flujosHastaMes = flujos.filter((f) => f.mes <= cierre.mes).slice(-6);
  const barrasBase =
    flujosHastaMes.length > 0
      ? flujosHastaMes
      : [
          {
            mes: cierre.mes,
            flujoReal: CERO,
            flujoProyectado: CERO,
          },
        ];

  let acumuladoMiles = CERO;
  const barras = barrasBase.map((item) => {
    const mensualMilesDecimal = item.flujoReal.gt(CERO)
      ? item.flujoReal.div(1000).toDecimalPlaces(2, MODO_REDONDEO)
      : CERO;
    acumuladoMiles = acumuladoMiles.add(mensualMilesDecimal);
    return {
      mes: formatearMesCorto(item.mes),
      mensual: Number(mensualMilesDecimal.toFixed(2)),
      acumulado: Number(acumuladoMiles.toFixed(2)),
    };
  });

  const filasEjecucion: string[][] = [
    [
      "Patrimonio neto",
      "Al cierre",
      formatearMoneda(cierre.patrimonioNeto, fondo.moneda),
      "100 %",
      ETIQUETA_ESTADO_CIERRE[cierre.estado],
    ],
    [
      "Número de cuotas",
      "Vigentes",
      formatearNumero(cierre.numeroCuotas, 4),
      "—",
      `Versión ${cierre.version}`,
    ],
    [
      "Valor cuota",
      "Mes actual",
      formatearNumero(cierre.valorCuota, 4),
      cierre.variacionMensualPorcentaje !== null
        ? formatearPorcentaje(cierre.variacionMensualPorcentaje, 2, true)
        : "—",
      detalleEstado,
    ],
  ];

  if (flujoMes) {
    const avanceFlujo =
      flujoMes.resumen.desviacionPorcentaje !== null
        ? formatearPorcentaje(flujoMes.resumen.desviacionPorcentaje, 2, true)
        : "—";
    filasEjecucion.push([
      "Flujo neto real",
      formatearMoneda(flujoMes.flujoProyectado, fondo.moneda),
      formatearMoneda(flujoMes.flujoReal, fondo.moneda),
      avanceFlujo,
      flujoMes.resumen.comparativa === "en_linea"
        ? "En línea"
        : flujoMes.resumen.comparativa === "sobre"
          ? "Sobre proyectado"
          : "Bajo proyectado",
    ]);
  }

  let porcentajeCumplimientoFlujo = 100;
  if (flujoMes && flujoMes.flujoProyectado.gt(CERO)) {
    const ratio = flujoMes.flujoReal
      .mul(CIEN)
      .div(flujoMes.flujoProyectado)
      .toDecimalPlaces(2, MODO_REDONDEO);
    const acotado = ratio.lt(CERO) ? CERO : ratio.gt(CIEN) ? CIEN : ratio;
    porcentajeCumplimientoFlujo = Number(acotado.toFixed(2));
  }

  const indicadoresCandidatos: IndicadoresOneSheetEditables = {
    tituloGrafico: `Flujo neto mensual real (${etiquetaMoneda} miles)`,
    barras,
    tituloTabla: `Resumen de cierre mensual (${mesLargo})`,
    columnasTabla: ["Indicador", "Referencia", `Valor (${etiquetaMoneda})`, "Variación", "Estado"],
    filasEjecucion,
    tituloAvance: "Estado del cierre y flujo",
    indicadoresAvance: [
      {
        etiqueta: "Flujo ejecutado",
        porcentaje: porcentajeCumplimientoFlujo,
        subtitulo: flujoMes ? "frente a lo proyectado" : "sin flujo cargado",
      },
      {
        etiqueta: "Cierre formal",
        porcentaje: cierre.estado === "BORRADOR" ? 50 : 100,
        subtitulo: ETIQUETA_ESTADO_CIERRE[cierre.estado],
      },
    ],
    ltvPorcentaje: null,
    notaPie:
      "Fuente: cierre mensual de Backoffice de Lockbridge Capital SAC. Las rentabilidades pasadas no garantizan resultados futuros.",
  };

  const resumenCombinado = partesResumen.join(" ");
  const resumenSeguro =
    resumenCombinado.length > 2000 ? `${resumenCombinado.slice(0, 1997)}...` : resumenCombinado;

  return {
    fondoId: fondo.id,
    mes: cierre.mes,
    resumenEjecutivo: validarResumenEjecutivo(resumenSeguro),
    indicadoresJson: validarIndicadoresOneSheet(indicadoresCandidatos),
  };
}
