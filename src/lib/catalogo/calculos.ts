import { Prisma } from "@prisma/client";
import {
  calcularLtv,
  saldoCapitalProyecto,
  tasacionVigenteTotal,
  type CuotaCalculoInput,
  type GarantiaCalculoInput,
} from "../supervision/calculos";
import {
  AVISO_RENTABILIDAD_PROYECTADA,
  AVISO_SIMULADOR_REFERENCIAL,
  TASA_RETENCION_IR_PN_PCT,
  type CuotaSimulacionItem,
  type EntradaSimulacionRetorno,
  type EscenarioSimulacionItem,
  type MonedaCatalogo,
  type OperacionComposicionInput,
  type ResultadoComposicionFondo,
  type ResultadoSimulacionRetorno,
  type SegmentoComposicionDTO,
} from "./types";
import { ErrorValidacionFichaPublica, parsearDecimalEstricto } from "./validacion";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const DOCE = new Prisma.Decimal(12);
const DOS = new Prisma.Decimal(2);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;
const TASA_IR = new Prisma.Decimal(TASA_RETENCION_IR_PN_PCT).div(CIEN);

function redondear2(valor: Prisma.Decimal): Prisma.Decimal {
  return valor.toDecimalPlaces(2, MODO_REDONDEO);
}

function resolverPasoMeses(frecuenciaPagos: string | null | undefined, plazoMeses: number): number {
  const normalizada = (frecuenciaPagos ?? "").trim().toLowerCase();
  if (normalizada.includes("mensual")) {
    return 1;
  }
  if (normalizada.includes("trimestral")) {
    return 3;
  }
  if (normalizada.includes("semestral")) {
    return 6;
  }
  if (normalizada.includes("anual")) {
    return 12;
  }
  return Math.max(plazoMeses, 1);
}

function construirEtiquetaPeriodo(mes: number, plazoMeses: number, pasoMeses: number): string {
  if (pasoMeses >= plazoMeses) {
    return `Mes ${mes} (vencimiento)`;
  }
  return `Mes ${mes}`;
}

export function simularRetornoObjetivo(
  entrada: EntradaSimulacionRetorno,
): ResultadoSimulacionRetorno {
  const monto = redondear2(parsearDecimalEstricto(entrada.monto, "el monto a simular"));
  const montoMinimo = redondear2(parsearDecimalEstricto(entrada.montoMinimo, "el monto mínimo"));
  const tasaAnualPct = redondear2(
    parsearDecimalEstricto(entrada.rentabilidadObjetivoAnualPct, "la rentabilidad objetivo anual"),
  );

  if (monto.lte(CERO)) {
    throw new ErrorValidacionFichaPublica("Ingresa un monto mayor a cero para simular.");
  }
  if (montoMinimo.gt(CERO) && monto.lt(montoMinimo)) {
    throw new ErrorValidacionFichaPublica(
      "El monto ingresado es menor al monto mínimo de inversión del fondo.",
    );
  }
  if (!Number.isInteger(entrada.plazoMeses) || entrada.plazoMeses <= 0) {
    throw new ErrorValidacionFichaPublica("El plazo en meses debe ser mayor a cero.");
  }
  if (tasaAnualPct.lte(CERO) || tasaAnualPct.gt(CIEN)) {
    throw new ErrorValidacionFichaPublica(
      "La rentabilidad objetivo anual debe ser mayor a 0 % y menor o igual a 100 %.",
    );
  }

  const pasoMeses = resolverPasoMeses(entrada.frecuenciaPagos, entrada.plazoMeses);
  const frecuenciaEtiqueta =
    entrada.frecuenciaPagos?.trim() ||
    (pasoMeses === 1
      ? "Mensual"
      : pasoMeses === 3
        ? "Trimestral"
        : pasoMeses === 6
          ? "Semestral"
          : "Al vencimiento");

  const tasaMensual = tasaAnualPct.div(CIEN).div(DOCE);
  const retornoBrutoTotal = redondear2(monto.mul(tasaMensual).mul(entrada.plazoMeses));
  const retencionIrTotal = redondear2(retornoBrutoTotal.mul(TASA_IR));
  const retornoNetoTotal = redondear2(retornoBrutoTotal.minus(retencionIrTotal));

  const cronogramaReferencial: CuotaSimulacionItem[] = [];
  let interesBrutoAcum = CERO;
  let interesNetoAcum = CERO;
  let numero = 1;

  for (let mesActual = pasoMeses; ; mesActual += pasoMeses) {
    const mesTope = Math.min(mesActual, entrada.plazoMeses);
    const esUltimo = mesTope >= entrada.plazoMeses;
    const mesesPeriodo =
      numero === 1 ? mesTope : mesTope - (cronogramaReferencial[numero - 2]?.mes ?? 0);

    let interesBrutoPeriodo = redondear2(monto.mul(tasaMensual).mul(mesesPeriodo));
    let interesNetoPeriodo = redondear2(
      interesBrutoPeriodo.mul(new Prisma.Decimal(1).minus(TASA_IR)),
    );

    if (esUltimo) {
      interesBrutoPeriodo = redondear2(retornoBrutoTotal.minus(interesBrutoAcum));
      interesNetoPeriodo = redondear2(retornoNetoTotal.minus(interesNetoAcum));
    }

    interesBrutoAcum = interesBrutoAcum.plus(interesBrutoPeriodo);
    interesNetoAcum = interesNetoAcum.plus(interesNetoPeriodo);

    const capitalPeriodo = esUltimo ? monto : CERO;
    const saldoCapital = esUltimo ? CERO : monto;
    const totalNeto = redondear2(interesNetoPeriodo.plus(capitalPeriodo));

    cronogramaReferencial.push({
      numero,
      etiquetaPeriodo: construirEtiquetaPeriodo(mesTope, entrada.plazoMeses, pasoMeses),
      mes: mesTope,
      interesBruto: interesBrutoPeriodo.toFixed(2),
      interesNetoIr: interesNetoPeriodo.toFixed(2),
      capital: capitalPeriodo.toFixed(2),
      totalNeto: totalNeto.toFixed(2),
      saldoCapital: saldoCapital.toFixed(2),
    });

    if (esUltimo) {
      break;
    }
    numero += 1;
  }

  const escenarios: EscenarioSimulacionItem[] =
    entrada.tipoRenta === "VARIABLE"
      ? (
          [
            {
              id: "conservador" as const,
              etiqueta: "Escenario conservador",
              tasa: Prisma.Decimal.max(tasaAnualPct.minus(DOS), new Prisma.Decimal("0.50")),
            },
            {
              id: "base" as const,
              etiqueta: "Escenario objetivo",
              tasa: tasaAnualPct,
            },
            {
              id: "optimista" as const,
              etiqueta: "Escenario favorable",
              tasa: Prisma.Decimal.min(tasaAnualPct.plus(DOS), CIEN),
            },
          ] satisfies {
            id: "conservador" | "base" | "optimista";
            etiqueta: string;
            tasa: Prisma.Decimal;
          }[]
        ).map((esc) => {
          const bruto = redondear2(monto.mul(esc.tasa.div(CIEN).div(DOCE)).mul(entrada.plazoMeses));
          const ir = redondear2(bruto.mul(TASA_IR));
          const neto = redondear2(bruto.minus(ir));
          return {
            id: esc.id,
            etiqueta: esc.etiqueta,
            tasaAnualPct: redondear2(esc.tasa).toFixed(2),
            retornoBruto: bruto.toFixed(2),
            retencionIr: ir.toFixed(2),
            retornoNeto: neto.toFixed(2),
            totalNeto: redondear2(monto.plus(neto)).toFixed(2),
          };
        })
      : [];

  return {
    moneda: entrada.moneda,
    montoInvertido: monto.toFixed(2),
    plazoMeses: entrada.plazoMeses,
    tasaObjetivoAnualPct: tasaAnualPct.toFixed(2),
    frecuenciaPagos: frecuenciaEtiqueta,
    tipoRenta: entrada.tipoRenta,
    retornoBrutoEstimado: retornoBrutoTotal.toFixed(2),
    retencionIrEstimada: retencionIrTotal.toFixed(2),
    retornoNetoEstimado: retornoNetoTotal.toFixed(2),
    totalBrutoEstimado: redondear2(monto.plus(retornoBrutoTotal)).toFixed(2),
    totalNetoEstimado: redondear2(monto.plus(retornoNetoTotal)).toFixed(2),
    tasaRetencionIrPct: TASA_RETENCION_IR_PN_PCT,
    cronogramaReferencial,
    escenarios,
    aviso: AVISO_SIMULADOR_REFERENCIAL,
    avisoProyeccion: AVISO_RENTABILIDAD_PROYECTADA,
  };
}

/**
 * Calcula la composición del fondo en porcentajes Decimal que suman exactamente 100.00 %.
 * Nunca incluye información de partícipes individuales.
 */
export function calcularComposicionFondo(
  operaciones: readonly OperacionComposicionInput[],
  monedaFondo: MonedaCatalogo,
): ResultadoComposicionFondo {
  const elegibles = operaciones
    .filter((op) => op.moneda === monedaFondo)
    .map((op) => ({
      ...op,
      montoDec: redondear2(new Prisma.Decimal(op.monto)),
    }))
    .filter((op) => op.montoDec.gt(CERO))
    .sort((a, b) => {
      if (!b.montoDec.equals(a.montoDec)) {
        return b.montoDec.cmp(a.montoDec);
      }
      return a.id.localeCompare(b.id);
    });

  if (elegibles.length === 0) {
    return {
      totalMonto: "0.00",
      moneda: monedaFondo,
      segmentos: [],
      sumaPorcentajes: "0.00",
    };
  }

  let total = CERO;
  for (const op of elegibles) {
    total = total.plus(op.montoDec);
  }
  total = redondear2(total);

  const porcentajesDec = elegibles.map((op) => redondear2(op.montoDec.mul(CIEN).div(total)));

  // Ajusta el residuo de redondeo sobre el segmento de mayor peso para sumar exactamente 100.00 %.
  let sumaActual = CERO;
  for (const pct of porcentajesDec) {
    sumaActual = sumaActual.plus(pct);
  }
  const diferencia = redondear2(CIEN.minus(sumaActual));
  if (!diferencia.equals(CERO) && porcentajesDec[0]) {
    porcentajesDec[0] = redondear2(porcentajesDec[0].plus(diferencia));
  }

  const segmentos: SegmentoComposicionDTO[] = elegibles.map((op, idx) => ({
    operacionId: op.id,
    nombre: op.nombre,
    monto: op.montoDec.toFixed(2),
    moneda: op.moneda,
    porcentaje: (porcentajesDec[idx] ?? CERO).toFixed(2),
  }));

  let sumaFinal = CERO;
  for (const seg of segmentos) {
    sumaFinal = sumaFinal.plus(new Prisma.Decimal(seg.porcentaje));
  }

  return {
    totalMonto: total.toFixed(2),
    moneda: monedaFondo,
    segmentos,
    sumaPorcentajes: redondear2(sumaFinal).toFixed(2),
  };
}

export function calcularLtvOperacionCatalogo(params: {
  montoBase: string;
  ltvDeclarado: string | null;
  cuotas: readonly Pick<CuotaCalculoInput, "capital" | "estado">[];
  garantias: readonly Pick<
    GarantiaCalculoInput,
    "estado" | "tasacionVigente" | "fechaTasacion" | "computaEnLtv"
  >[];
  ltvAlertaPct?: string;
  ltvTopePct?: string;
}): {
  saldoCapital: string;
  tasacionTotal: string | null;
  ltvPct: string | null;
} {
  const saldo = saldoCapitalProyecto(params.montoBase, params.cuotas);
  const tasacion = tasacionVigenteTotal(params.garantias);

  if (tasacion.total.gt(CERO)) {
    const res = calcularLtv(saldo, tasacion.total, params.ltvAlertaPct, params.ltvTopePct);
    return {
      saldoCapital: saldo.toFixed(2),
      tasacionTotal: tasacion.total.toFixed(2),
      ltvPct: res.ltvPct ? res.ltvPct.toFixed(2) : null,
    };
  }

  return {
    saldoCapital: saldo.toFixed(2),
    tasacionTotal: null,
    ltvPct: params.ltvDeclarado
      ? redondear2(new Prisma.Decimal(params.ltvDeclarado)).toFixed(2)
      : null,
  };
}

export function calcularPromedioPonderadoDecimal(
  items: readonly { peso: string; valor: string | null }[],
): string | null {
  let sumaPesos = CERO;
  let sumaPonderada = CERO;

  for (const item of items) {
    if (item.valor === null) {
      continue;
    }
    const peso = new Prisma.Decimal(item.peso);
    if (peso.lte(CERO)) {
      continue;
    }
    const valor = new Prisma.Decimal(item.valor);
    sumaPesos = sumaPesos.plus(peso);
    sumaPonderada = sumaPonderada.plus(peso.mul(valor));
  }

  if (sumaPesos.lte(CERO)) {
    return null;
  }

  return redondear2(sumaPonderada.div(sumaPesos)).toFixed(2);
}

/**
 * Construye chips sugeridos de simulación a partir del monto mínimo en Decimal.
 */
export function construirChipsMontoSimulacion(montoMinimo: string): string[] {
  const base = redondear2(new Prisma.Decimal(montoMinimo));
  const multiplicadores = [1, 2, 5, 10];
  return multiplicadores.map((m) => redondear2(base.mul(m)).toFixed(2));
}
