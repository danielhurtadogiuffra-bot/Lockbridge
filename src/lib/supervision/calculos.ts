import { Prisma } from "@prisma/client";
import {
  formatearFechaUiSupervision,
  formatearPeriodoSupervision,
  formatearPorcentajeSupervision,
} from "./formato";
import {
  DIAS_ALERTA_VENCIMIENTO,
  DIAS_ATRASO_DANGER,
  type EstadoAlertaSupervisionCodigo,
  type EstadoCuotaProyectoCodigo,
  type EstadoGarantiaProyectoCodigo,
  type EstadoLtvCodigo,
  type EstadoRevisionReporteOriginadorCodigo,
  type FuenteCajaFondo,
  LTV_ALERTA_DEFECTO,
  LTV_TOPE_DEFECTO,
  type MonedaSupervision,
  type SeveridadAlertaCodigo,
  type TipoAlertaSupervisionCodigo,
} from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MS_POR_DIA = 86_400_000;
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

export type ValorDecimalInput = Prisma.Decimal | string | number;

export function aDecimal(valor: ValorDecimalInput | null | undefined): Prisma.Decimal {
  if (valor === null || valor === undefined) {
    return CERO;
  }
  if (valor instanceof Prisma.Decimal) {
    return valor;
  }
  return new Prisma.Decimal(valor);
}

export function redondearMonto(valor: Prisma.Decimal): Prisma.Decimal {
  return valor.toDecimalPlaces(2, MODO_REDONDEO);
}

export function redondearPorcentaje(valor: Prisma.Decimal): Prisma.Decimal {
  return valor.toDecimalPlaces(2, MODO_REDONDEO);
}

/**
 * Convierte una fecha a medianoche UTC usando sus componentes de año/mes/día UTC,
 * consistente con el almacenamiento de fechas calendario (`YYYY-MM-DDT00:00:00.000Z`).
 */
export function claveDiaUtcMs(fecha: Date): number {
  return Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate());
}

/**
 * Obtiene la fecha calendario actual en Lima (`America/Lima`) normalizada a medianoche UTC.
 */
export function fechaHoyLimaUtc(referencia: Date = new Date()): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referencia);
  return new Date(`${iso}T00:00:00.000Z`);
}

export function diferenciaDiasCalendario(desde: Date, hasta: Date): number {
  return Math.round((claveDiaUtcMs(hasta) - claveDiaUtcMs(desde)) / MS_POR_DIA);
}

export function periodoMesDeFecha(fecha: Date): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  return `${anio}-${mes}`;
}

export function ultimoMesCerradoLima(hoy: Date = fechaHoyLimaUtc()): string {
  const anio = hoy.getUTCFullYear();
  const mes = hoy.getUTCMonth(); // 0-indexed: si es enero (0), anterior es diciembre del año previo
  if (mes === 0) {
    return `${anio - 1}-12`;
  }
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

export interface CuotaCalculoInput {
  id?: string;
  numero: number;
  fechaVencimiento: Date;
  capital: ValorDecimalInput;
  interes: ValorDecimalInput;
  estado: EstadoCuotaProyectoCodigo;
  pagadoEn: Date | null;
}

export interface GarantiaCalculoInput {
  id: string;
  titulo: string;
  tipo: string;
  estado: EstadoGarantiaProyectoCodigo;
  tasacionVigente: ValorDecimalInput | null;
  fechaTasacion: Date | null;
  venceTasacionEn: Date | null;
  vencePolizaORenuevaEn: Date | null;
  computaEnLtv: boolean;
}

export interface ReporteCalculoInput {
  id: string;
  periodo: string;
  nombre: string;
  estadoRevision: EstadoRevisionReporteOriginadorCodigo;
}

export interface ResultadoTasacionTotal {
  total: Prisma.Decimal;
  fechaMasReciente: Date | null;
  cantidadGarantiasUsadas: number;
  usoMarcadorComputaEnLtv: boolean;
}

export interface ResultadoLtv {
  ltvPct: Prisma.Decimal | null;
  estado: EstadoLtvCodigo;
  ltvAlertaPct: Prisma.Decimal;
  ltvTopePct: Prisma.Decimal;
}

export interface AlertaEvaluada {
  claveUnica: string;
  tipo: TipoAlertaSupervisionCodigo;
  severidad: SeveridadAlertaCodigo;
  mensaje: string;
}

/**
 * Calcula el saldo de capital del proyecto: monto desembolsado menos capital de cuotas pagadas.
 * Nunca devuelve un valor negativo.
 */
export function saldoCapitalProyecto(
  montoBase: ValorDecimalInput,
  cuotas: readonly Pick<CuotaCalculoInput, "capital" | "estado">[],
): Prisma.Decimal {
  const desembolsado = redondearMonto(aDecimal(montoBase));
  let capitalPagado = CERO;

  for (const cuota of cuotas) {
    if (cuota.estado === "PAGADA") {
      capitalPagado = capitalPagado.plus(aDecimal(cuota.capital));
    }
  }

  const saldo = desembolsado.minus(capitalPagado);
  return saldo.isNegative() ? redondearMonto(CERO) : redondearMonto(saldo);
}

/**
 * Suma la tasación vigente de garantías activas (no liberadas).
 * Si existe al menos una garantía activa marcada con `computaEnLtv = true` y tasación > 0,
 * usa únicamente esas garantías; de lo contrario suma todas las activas con tasación > 0.
 */
export function tasacionVigenteTotal(
  garantias: readonly Pick<
    GarantiaCalculoInput,
    "estado" | "tasacionVigente" | "fechaTasacion" | "computaEnLtv"
  >[],
): ResultadoTasacionTotal {
  const activasConTasacion = garantias.filter(
    (g) =>
      g.estado !== "LIBERADA" && g.tasacionVigente !== null && aDecimal(g.tasacionVigente).gt(CERO),
  );

  const marcadas = activasConTasacion.filter((g) => g.computaEnLtv);
  const usoMarcadorComputaEnLtv = marcadas.length > 0;
  const conjunto = usoMarcadorComputaEnLtv ? marcadas : activasConTasacion;

  let total = CERO;
  let fechaMasReciente: Date | null = null;

  for (const garantia of conjunto) {
    total = total.plus(aDecimal(garantia.tasacionVigente));
    if (garantia.fechaTasacion) {
      if (!fechaMasReciente || garantia.fechaTasacion.getTime() > fechaMasReciente.getTime()) {
        fechaMasReciente = garantia.fechaTasacion;
      }
    }
  }

  return {
    total: redondearMonto(total),
    fechaMasReciente,
    cantidadGarantiasUsadas: conjunto.length,
    usoMarcadorComputaEnLtv,
  };
}

/**
 * Calcula LTV = (saldo / tasación vigente) * 100 con precisión Decimal a 2 decimales.
 * Si la tasación es 0 o negativa devuelve `ltvPct: null` y estado `SIN_TASACION`.
 */
export function calcularLtv(
  saldo: ValorDecimalInput,
  tasacion: ValorDecimalInput,
  ltvAlertaPct: ValorDecimalInput = LTV_ALERTA_DEFECTO,
  ltvTopePct: ValorDecimalInput = LTV_TOPE_DEFECTO,
): ResultadoLtv {
  const saldoDec = aDecimal(saldo);
  const tasacionDec = aDecimal(tasacion);
  const alertaDec = redondearPorcentaje(aDecimal(ltvAlertaPct));
  const topeDec = redondearPorcentaje(aDecimal(ltvTopePct));

  if (tasacionDec.lte(CERO)) {
    return {
      ltvPct: null,
      estado: "SIN_TASACION",
      ltvAlertaPct: alertaDec,
      ltvTopePct: topeDec,
    };
  }

  const saldoNoNegativo = saldoDec.isNegative() ? CERO : saldoDec;
  const ltvPct = redondearPorcentaje(saldoNoNegativo.mul(CIEN).div(tasacionDec));

  let estado: EstadoLtvCodigo = "NORMAL";
  if (ltvPct.gte(topeDec)) {
    estado = "TOPE";
  } else if (ltvPct.gte(alertaDec)) {
    estado = "ALERTA";
  }

  return {
    ltvPct,
    estado,
    ltvAlertaPct: alertaDec,
    ltvTopePct: topeDec,
  };
}

/**
 * Días de atraso dinámicos para una cuota.
 * - Si está pagada: diferencia positiva entre vencimiento y fecha de pago.
 * - Si sigue pendiente o atrasada: diferencia positiva entre vencimiento y `hoy`.
 */
export function calcularDiasAtrasoCuota(
  fechaVencimiento: Date,
  estado: EstadoCuotaProyectoCodigo,
  pagadoEn: Date | null,
  hoy: Date = fechaHoyLimaUtc(),
): number {
  if (estado === "PAGADA") {
    if (!pagadoEn) {
      return 0;
    }
    return Math.max(0, diferenciaDiasCalendario(fechaVencimiento, pagadoEn));
  }
  return Math.max(0, diferenciaDiasCalendario(fechaVencimiento, hoy));
}

/**
 * Determina el estado operativo efectivo de una cuota considerando la fecha actual.
 */
export function estadoEfectivoCuota(
  fechaVencimiento: Date,
  estadoGuardado: EstadoCuotaProyectoCodigo,
  hoy: Date = fechaHoyLimaUtc(),
): EstadoCuotaProyectoCodigo {
  if (estadoGuardado === "PAGADA") {
    return "PAGADA";
  }
  if (estadoGuardado === "ATRASADA") {
    return "ATRASADA";
  }
  return diferenciaDiasCalendario(fechaVencimiento, hoy) > 0 ? "ATRASADA" : "PENDIENTE";
}

export interface EvaluarAlertasProyectoInput {
  operacionId: string;
  estadoOperacion: string;
  fechaInicioSupervision?: Date | null;
  cuotas: readonly CuotaCalculoInput[];
  garantias: readonly GarantiaCalculoInput[];
  reportes: readonly ReporteCalculoInput[];
  ltv: ResultadoLtv;
  hoy?: Date;
  diasVentanaVencimiento?: number;
}

/**
 * Evalúa de forma pura e idempotente las 4 alertas automáticas de un proyecto:
 * 1. `CUOTA_ATRASADA`
 * 2. `LTV_SOBRE_ALERTA` / `LTV_SOBRE_TOPE`
 * 3. `VENCIMIENTO_30_DIAS` (póliza o tasación que vence en <= 30 días o ya venció)
 * 4. `REPORTE_FALTANTE` (fila en `FALTANTE` o ausencia del reporte del último mes cerrado)
 */
export function evaluarAlertasProyecto(input: EvaluarAlertasProyectoInput): AlertaEvaluada[] {
  const hoy = input.hoy ?? fechaHoyLimaUtc();
  const ventana = input.diasVentanaVencimiento ?? DIAS_ALERTA_VENCIMIENTO;
  const alertas: AlertaEvaluada[] = [];

  if (input.estadoOperacion === "PAGADA") {
    return alertas;
  }

  // 1. Cuotas atrasadas
  for (const cuota of input.cuotas) {
    if (cuota.estado === "PAGADA") {
      continue;
    }
    const diasAtraso = calcularDiasAtrasoCuota(cuota.fechaVencimiento, cuota.estado, null, hoy);
    if (diasAtraso > 0 || cuota.estado === "ATRASADA") {
      const severidad: SeveridadAlertaCodigo =
        diasAtraso >= DIAS_ATRASO_DANGER ? "DANGER" : "WARNING";
      const textoDias =
        diasAtraso > 0 ? `${diasAtraso} ${diasAtraso === 1 ? "día" : "días"} de atraso` : "vencida";
      alertas.push({
        claveUnica: `${input.operacionId}:CUOTA_ATRASADA:${cuota.numero}`,
        tipo: "CUOTA_ATRASADA",
        severidad,
        mensaje: `Cuota ${cuota.numero} con ${textoDias} (venció el ${formatearFechaUiSupervision(cuota.fechaVencimiento)}).`,
      });
    }
  }

  // 2. LTV sobre alerta o tope
  if (input.ltv.ltvPct !== null) {
    if (input.ltv.estado === "TOPE") {
      alertas.push({
        claveUnica: `${input.operacionId}:LTV_SOBRE_TOPE`,
        tipo: "LTV_SOBRE_TOPE",
        severidad: "DANGER",
        mensaje: `LTV en ${formatearPorcentajeSupervision(input.ltv.ltvPct.toFixed(2))} alcanza o supera el tope de ${formatearPorcentajeSupervision(input.ltv.ltvTopePct.toFixed(2))}.`,
      });
    } else if (input.ltv.estado === "ALERTA") {
      alertas.push({
        claveUnica: `${input.operacionId}:LTV_SOBRE_ALERTA`,
        tipo: "LTV_SOBRE_ALERTA",
        severidad: "WARNING",
        mensaje: `LTV en ${formatearPorcentajeSupervision(input.ltv.ltvPct.toFixed(2))} supera el umbral de alerta de ${formatearPorcentajeSupervision(input.ltv.ltvAlertaPct.toFixed(2))}.`,
      });
    }
  }

  // 3. Tasación o póliza por vencer en <= 30 días o vencida
  for (const garantia of input.garantias) {
    if (garantia.estado === "LIBERADA") {
      continue;
    }

    if (garantia.venceTasacionEn) {
      const diasRestantes = diferenciaDiasCalendario(hoy, garantia.venceTasacionEn);
      if (diasRestantes <= ventana) {
        const severidad: SeveridadAlertaCodigo = diasRestantes <= 0 ? "DANGER" : "WARNING";
        const detalleVencimiento =
          diasRestantes < 0
            ? `venció hace ${Math.abs(diasRestantes)} ${Math.abs(diasRestantes) === 1 ? "día" : "días"}`
            : diasRestantes === 0
              ? "vence hoy"
              : `vence en ${diasRestantes} ${diasRestantes === 1 ? "día" : "días"}`;
        alertas.push({
          claveUnica: `${input.operacionId}:VENCIMIENTO_30_DIAS:${garantia.id}:tasacion`,
          tipo: "VENCIMIENTO_30_DIAS",
          severidad,
          mensaje: `Tasación de "${garantia.titulo}" ${detalleVencimiento} (${formatearFechaUiSupervision(garantia.venceTasacionEn)}).`,
        });
      }
    }

    if (garantia.vencePolizaORenuevaEn) {
      const diasRestantes = diferenciaDiasCalendario(hoy, garantia.vencePolizaORenuevaEn);
      if (diasRestantes <= ventana) {
        const severidad: SeveridadAlertaCodigo = diasRestantes <= 0 ? "DANGER" : "WARNING";
        const detalleVencimiento =
          diasRestantes < 0
            ? `venció hace ${Math.abs(diasRestantes)} ${Math.abs(diasRestantes) === 1 ? "día" : "días"}`
            : diasRestantes === 0
              ? "vence hoy"
              : `vence en ${diasRestantes} ${diasRestantes === 1 ? "día" : "días"}`;
        alertas.push({
          claveUnica: `${input.operacionId}:VENCIMIENTO_30_DIAS:${garantia.id}:poliza`,
          tipo: "VENCIMIENTO_30_DIAS",
          severidad,
          mensaje: `Póliza o renovación de "${garantia.titulo}" ${detalleVencimiento} (${formatearFechaUiSupervision(garantia.vencePolizaORenuevaEn)}).`,
        });
      }
    }
  }

  // 4. Reporte del originador faltante
  const mesCerrado = ultimoMesCerradoLima(hoy);
  let hayRegistroMesCerrado = false;

  for (const reporte of input.reportes) {
    if (reporte.periodo === mesCerrado) {
      hayRegistroMesCerrado = true;
    }
    if (reporte.estadoRevision === "FALTANTE") {
      alertas.push({
        claveUnica: `${input.operacionId}:REPORTE_FALTANTE:${reporte.id}`,
        tipo: "REPORTE_FALTANTE",
        severidad: "WARNING",
        mensaje: `Reporte faltante (${formatearPeriodoSupervision(reporte.periodo)}): ${reporte.nombre}.`,
      });
    }
  }

  const mesInicio = input.fechaInicioSupervision
    ? periodoMesDeFecha(input.fechaInicioSupervision)
    : null;
  const correspondeExigirMesCerrado = mesInicio === null || mesInicio <= mesCerrado;

  if (!hayRegistroMesCerrado && correspondeExigirMesCerrado) {
    alertas.push({
      claveUnica: `${input.operacionId}:REPORTE_FALTANTE:periodo:${mesCerrado}`,
      tipo: "REPORTE_FALTANTE",
      severidad: "WARNING",
      mensaje: `Falta registrar el reporte del originador correspondiente a ${formatearPeriodoSupervision(mesCerrado)}.`,
    });
  }

  return alertas;
}

/**
 * Reconcilia las alertas evaluadas con las existentes para persistir sin duplicar:
 * - Si ya existe y está `ATENDIDA` con el mismo mensaje/severidad, respeta `ATENDIDA`.
 * - Si ya existe y sigue activa o cambió severidad, mantiene/actualiza.
 * - Si ya no aplica y estaba `ACTIVA`, sugiere resolverla como `ATENDIDA`.
 */
export interface AlertaExistenteResumen {
  id: string;
  claveUnica: string;
  estado: EstadoAlertaSupervisionCodigo;
  mensaje: string;
  severidad: string;
}

export interface PlanSincronizacionAlertas {
  crear: AlertaEvaluada[];
  actualizar: Array<{ id: string; mensaje: string; severidad: SeveridadAlertaCodigo }>;
  resolverIds: string[];
}

export function planificarSincronizacionAlertas(
  evaluadas: readonly AlertaEvaluada[],
  existentes: readonly AlertaExistenteResumen[],
): PlanSincronizacionAlertas {
  const mapaExistentes = new Map(existentes.map((item) => [item.claveUnica, item]));
  const clavesVigentes = new Set(evaluadas.map((item) => item.claveUnica));

  const crear: AlertaEvaluada[] = [];
  const actualizar: Array<{ id: string; mensaje: string; severidad: SeveridadAlertaCodigo }> = [];
  const resolverIds: string[] = [];

  for (const alerta of evaluadas) {
    const previa = mapaExistentes.get(alerta.claveUnica);
    if (!previa) {
      crear.push(alerta);
    } else if (
      previa.estado === "ACTIVA" &&
      (previa.mensaje !== alerta.mensaje || previa.severidad !== alerta.severidad)
    ) {
      actualizar.push({
        id: previa.id,
        mensaje: alerta.mensaje,
        severidad: alerta.severidad,
      });
    }
  }

  for (const previa of existentes) {
    if (previa.estado === "ACTIVA" && !clavesVigentes.has(previa.claveUnica)) {
      resolverIds.push(previa.id);
    }
  }

  return { crear, actualizar, resolverIds };
}

export interface ResumenFondoCalculoInput {
  moneda: MonedaSupervision;
  tasaObjetivo: ValorDecimalInput;
  compromisosTotal: ValorDecimalInput;
  proyectosActivosSaldos: readonly ValorDecimalInput[];
  movimientosBancarios: readonly { monto: ValorDecimalInput; moneda: MonedaSupervision }[];
  aportes: readonly { monto: ValorDecimalInput; moneda: MonedaSupervision }[];
  desembolsos: readonly { monto: ValorDecimalInput; moneda: MonedaSupervision }[];
  abonosPagados: readonly { monto: ValorDecimalInput; moneda: MonedaSupervision }[];
  abonosProgramados: readonly {
    fechaProgramada: Date;
    monto: ValorDecimalInput;
    moneda: MonedaSupervision;
  }[];
  flujosMensuales: readonly {
    mes: string;
    flujoReal: ValorDecimalInput;
    moneda: MonedaSupervision;
  }[];
}

export interface ProximoPagoParticipesDTO {
  fecha: Date;
  montoTotal: Prisma.Decimal;
  moneda: MonedaSupervision;
  cantidadAbonos: number;
}

export interface ResultadoResumenFondo {
  moneda: MonedaSupervision;
  colocado: Prisma.Decimal;
  compromisosTotal: Prisma.Decimal;
  porcentajeSobreCompromisos: Prisma.Decimal | null;
  caja: Prisma.Decimal;
  cajaFuente: FuenteCajaFondo;
  rentabilidadObjetivoPct: Prisma.Decimal;
  proximoPagoParticipes: ProximoPagoParticipesDTO | null;
}

function sumarMoneda(
  items: readonly { monto: ValorDecimalInput; moneda: MonedaSupervision }[],
  moneda: MonedaSupervision,
): { suma: Prisma.Decimal; cantidad: number } {
  let suma = CERO;
  let cantidad = 0;
  for (const item of items) {
    if (item.moneda === moneda) {
      suma = suma.plus(aDecimal(item.monto));
      cantidad += 1;
    }
  }
  return { suma: redondearMonto(suma), cantidad };
}

/**
 * Calcula los 4 indicadores del resumen del fondo en su moneda base:
 * - Colocado (saldo activo de proyectos supervisados y % sobre compromisos)
 * - Caja (movimientos menos desembolsos, o aportes menos desembolsos/abonos, o último flujo)
 * - Rentabilidad objetivo / TIR del fondo
 * - Próximo pago programado a partícipes
 */
export function calcularResumenFondo(input: ResumenFondoCalculoInput): ResultadoResumenFondo {
  let colocado = CERO;
  for (const saldo of input.proyectosActivosSaldos) {
    const val = aDecimal(saldo);
    if (val.gt(CERO)) {
      colocado = colocado.plus(val);
    }
  }
  colocado = redondearMonto(colocado);

  const compromisos = redondearMonto(aDecimal(input.compromisosTotal));
  const porcentajeSobreCompromisos = compromisos.gt(CERO)
    ? redondearPorcentaje(colocado.mul(CIEN).div(compromisos))
    : null;

  const movimientos = sumarMoneda(input.movimientosBancarios, input.moneda);
  const aportes = sumarMoneda(input.aportes, input.moneda);
  const desembolsos = sumarMoneda(input.desembolsos, input.moneda);
  const abonosPagados = sumarMoneda(input.abonosPagados, input.moneda);

  let caja = redondearMonto(CERO);
  let cajaFuente: FuenteCajaFondo = "SIN_MOVIMIENTOS";

  if (movimientos.cantidad > 0) {
    caja = redondearMonto(movimientos.suma.minus(desembolsos.suma));
    cajaFuente = "MOVIMIENTOS";
  } else if (aportes.cantidad > 0 || desembolsos.cantidad > 0 || abonosPagados.cantidad > 0) {
    caja = redondearMonto(aportes.suma.minus(desembolsos.suma).minus(abonosPagados.suma));
    cajaFuente = "APORTES_NETOS";
  } else {
    const flujosMoneda = input.flujosMensuales
      .filter((f) => f.moneda === input.moneda)
      .sort((a, b) => b.mes.localeCompare(a.mes));
    if (flujosMoneda[0]) {
      caja = redondearMonto(aDecimal(flujosMoneda[0].flujoReal));
      cajaFuente = "ULTIMO_FLUJO";
    }
  }

  const programadosMoneda = input.abonosProgramados
    .filter((a) => a.moneda === input.moneda)
    .sort((a, b) => a.fechaProgramada.getTime() - b.fechaProgramada.getTime());

  let proximoPagoParticipes: ProximoPagoParticipesDTO | null = null;
  if (programadosMoneda[0]) {
    const diaMasProximo = claveDiaUtcMs(programadosMoneda[0].fechaProgramada);
    let totalDia = CERO;
    let cantidad = 0;
    for (const abono of programadosMoneda) {
      if (claveDiaUtcMs(abono.fechaProgramada) === diaMasProximo) {
        totalDia = totalDia.plus(aDecimal(abono.monto));
        cantidad += 1;
      }
    }
    proximoPagoParticipes = {
      fecha: programadosMoneda[0].fechaProgramada,
      montoTotal: redondearMonto(totalDia),
      moneda: input.moneda,
      cantidadAbonos: cantidad,
    };
  }

  return {
    moneda: input.moneda,
    colocado,
    compromisosTotal: compromisos,
    porcentajeSobreCompromisos,
    caja,
    cajaFuente,
    rentabilidadObjetivoPct: redondearPorcentaje(aDecimal(input.tasaObjetivo)),
    proximoPagoParticipes,
  };
}
