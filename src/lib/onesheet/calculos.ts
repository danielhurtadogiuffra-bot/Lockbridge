import { Prisma } from "@prisma/client";
import type { Decimal, MonedaCodigo } from "../fondos/types";
import type {
  CalculoFondoOneSheetInput,
  ComposicionOperacionItem,
  IndicadoresAutomaticosFondo,
} from "./types";
import { validarMesOneSheet } from "./validacion";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

function redondearMonto(valor: Decimal): Decimal {
  return valor.toDecimalPlaces(2, MODO_REDONDEO);
}

function redondearCuotas(valor: Decimal): Decimal {
  return valor.toDecimalPlaces(8, MODO_REDONDEO);
}

function redondearPorcentaje(valor: Decimal): Decimal {
  return valor.toDecimalPlaces(2, MODO_REDONDEO);
}

function validarMoneda(actual: MonedaCodigo, esperada: MonedaCodigo, contexto: string): void {
  if (actual !== esperada) {
    throw new Error(
      `Moneda incompatible en ${contexto}: se esperaba ${esperada} y llegó ${actual}.`,
    );
  }
}

function mesIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 7);
}

function finDeMesUtc(mes: string): Date {
  const [anioStr, mesStr] = mes.split("-");
  const anio = Number(anioStr);
  const numeroMes = Number(mesStr);
  return new Date(Date.UTC(anio, numeroMes, 0, 23, 59, 59, 999));
}

export function calcularIndicadoresAutomaticosFondo(
  input: CalculoFondoOneSheetInput,
): IndicadoresAutomaticosFondo {
  const mes = validarMesOneSheet(input.mes);
  const moneda = input.moneda;
  const limiteFinMes = finDeMesUtc(mes).getTime();

  const valoresOrdenados = [...input.valoresCuota]
    .map((vc) => {
      validarMoneda(vc.moneda, moneda, "valorCuota del fondo");
      return vc;
    })
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime());

  const valoresHastaMes = valoresOrdenados.filter((vc) => vc.fecha.getTime() <= limiteFinMes);
  const vcExactoMes = [...valoresHastaMes].reverse().find((vc) => mesIso(vc.fecha) === mes);
  const vcMes = vcExactoMes ?? valoresHastaMes[valoresHastaMes.length - 1] ?? null;

  let vcAnterior: (typeof valoresHastaMes)[number] | null = null;
  if (vcMes) {
    const idxMes = valoresHastaMes.findIndex((vc) => vc === vcMes);
    if (idxMes > 0) {
      vcAnterior = valoresHastaMes[idxMes - 1] ?? null;
    }
  }

  const vcInicial = valoresHastaMes[0] ?? null;

  let cuotasVigentes = CERO;
  const participesActivos = new Set<string>();
  for (const suscripcion of input.suscripciones) {
    validarMoneda(suscripcion.moneda, moneda, "suscripcion del fondo");
    if (suscripcion.cuotas.isNegative()) {
      throw new Error("Las cuotas de una suscripción no pueden ser negativas.");
    }
    cuotasVigentes = cuotasVigentes.add(suscripcion.cuotas);
    if (suscripcion.cuotas.gt(CERO)) {
      participesActivos.add(suscripcion.participeId);
    }
  }
  cuotasVigentes = redondearCuotas(cuotasVigentes);

  const patrimonioMonto = vcMes
    ? redondearMonto(cuotasVigentes.mul(vcMes.valor))
    : redondearMonto(CERO);

  const variacionMensualPorcentaje =
    vcMes && vcAnterior && vcAnterior.valor.gt(CERO)
      ? redondearPorcentaje(vcMes.valor.sub(vcAnterior.valor).mul(CIEN).div(vcAnterior.valor))
      : null;

  const rendimientoAcumuladoPorcentaje =
    vcMes && vcInicial && vcInicial.valor.gt(CERO)
      ? redondearPorcentaje(vcMes.valor.sub(vcInicial.valor).mul(CIEN).div(vcInicial.valor))
      : null;

  let totalAbonosPagados = CERO;
  let cantidadAbonosPagadosMes = 0;
  let totalAbonosProgramados = CERO;
  let cantidadAbonosProgramadosMes = 0;

  for (const abono of input.abonos) {
    validarMoneda(abono.moneda, moneda, "abono del fondo");
    if (abono.estado === "PAGADO") {
      const fechaReferencia = abono.fechaPagada ?? abono.fechaProgramada;
      if (mesIso(fechaReferencia) === mes) {
        totalAbonosPagados = totalAbonosPagados.add(abono.monto);
        cantidadAbonosPagadosMes += 1;
      }
    } else if (abono.estado === "PROGRAMADO" && mesIso(abono.fechaProgramada) === mes) {
      totalAbonosProgramados = totalAbonosProgramados.add(abono.monto);
      cantidadAbonosProgramadosMes += 1;
    }
  }

  let totalOperaciones = CERO;
  for (const op of input.operaciones) {
    validarMoneda(op.moneda, moneda, `operacion ${op.nombre}`);
    if (op.monto.isNegative()) {
      throw new Error(`El monto de la operación "${op.nombre}" no puede ser negativo.`);
    }
    totalOperaciones = totalOperaciones.add(op.monto);
  }
  const montoOperacionesTotal = redondearMonto(totalOperaciones);

  const composicionPorOperacion: ComposicionOperacionItem[] = [...input.operaciones]
    .sort((a, b) => {
      const diff = b.monto.cmp(a.monto);
      return diff !== 0 ? diff : a.nombre.localeCompare(b.nombre, "es-PE");
    })
    .map((op) => {
      const montoRedondeado = redondearMonto(op.monto);
      const porcentaje = totalOperaciones.isZero()
        ? redondearPorcentaje(CERO)
        : redondearPorcentaje(op.monto.mul(CIEN).div(totalOperaciones));
      return {
        operacionId: op.id,
        nombre: op.nombre,
        tipo: op.tipo,
        estado: op.estado,
        monto: montoRedondeado,
        moneda,
        porcentaje,
      };
    });

  return {
    mes,
    moneda,
    fechaCorte: vcMes ? vcMes.fecha : null,
    patrimonioTotal: {
      monto: patrimonioMonto,
      moneda,
    },
    cuotasVigentes,
    valorCuotaMes: vcMes ? vcMes.valor.toDecimalPlaces(4, MODO_REDONDEO) : null,
    valorCuotaAnterior: vcAnterior ? vcAnterior.valor.toDecimalPlaces(4, MODO_REDONDEO) : null,
    variacionMensualPorcentaje,
    rendimientoAcumuladoPorcentaje,
    numeroParticipes: participesActivos.size,
    abonosPagadosMes: {
      monto: redondearMonto(totalAbonosPagados),
      moneda,
    },
    cantidadAbonosPagadosMes,
    abonosProgramadosMes: {
      monto: redondearMonto(totalAbonosProgramados),
      moneda,
    },
    cantidadAbonosProgramadosMes,
    composicionPorOperacion,
    montoOperacionesTotal: {
      monto: montoOperacionesTotal,
      moneda,
    },
  };
}
