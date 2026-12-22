import { Prisma } from "@prisma/client";
import {
  aDecimal,
  claveMesDeFecha,
  enmascararCuenta,
  enmascararDocumento,
  etiquetaEstadoAbono,
  etiquetaEstadoCierre,
  etiquetaEstadoFondo,
  etiquetaEstadoOperacion,
  etiquetaEstadoSesionComite,
  etiquetaResultadoActa,
  etiquetaTipoAbono,
  etiquetaTipoOperacion,
  etiquetaTipoPersona,
  etiquetaTipoRenta,
  formatearFechaDocumento,
  formatearFechaIso,
  formatearFechaUi,
  formatearMesEtiqueta,
  formatearMoneda,
  formatearNumeroDecimal,
  formatearPorcentaje,
} from "./formato";
import {
  type BorradorMemoriaAnual,
  type DatosBaseFondoAnio,
  type FilaCarteraProyecto,
  type FilaPagoReporte,
  type FilaParticipeReporte,
  type FilaValorCuotaReporte,
  FORMATOS_SMV_PENDIENTES,
  SECCIONES_MEMORIA_CATALOGO,
  type SeccionMemoriaBorrador,
} from "./types";

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

export const NOTA_RENTABILIDAD_HISTORICA =
  "Las rentabilidades pasadas no garantizan resultados futuros.";
export const NOTA_FORMATOS_SMV =
  "Los formatos regulatorios de la SMV quedan pendientes hasta contar con la opinión legal correspondiente. La estructura de datos está preparada para incorporarlos cuando se apruebe su alcance.";
export const NOTA_CUSTODIA_FONDOS =
  "La plataforma no recibe ni custodia dinero. Todos los aportes y abonos se realizan mediante cuentas bancarias del fondo.";

function sumarMesesUtc(fecha: Date, meses: number): Date {
  const resultado = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + meses, fecha.getUTCDate()),
  );
  return resultado;
}

function esFechaEnAnio(fecha: Date, anio: number): boolean {
  return fecha.getUTCFullYear() === anio;
}

function finDeAnioUtc(anio: number): Date {
  return new Date(Date.UTC(anio, 11, 31, 23, 59, 59, 999));
}

function calcularCuotasVigentesAlCorte(
  datos: DatosBaseFondoAnio,
  fechaCorte: Date,
): Prisma.Decimal {
  const corteMs = fechaCorte.getTime();
  let total = CERO;

  for (const suscripcion of datos.suscripciones) {
    if (suscripcion.aportes.length > 0) {
      for (const aporte of suscripcion.aportes) {
        if (aporte.fecha.getTime() <= corteMs) {
          total = total.add(aDecimal(aporte.cuotasEmitidas));
        }
      }
    } else if (suscripcion.fecha.getTime() <= corteMs) {
      total = total.add(aDecimal(suscripcion.cuotas));
    }
  }

  return total.toDecimalPlaces(8, MODO_REDONDEO);
}

function obtenerUltimaVersionCierrePorMes(datos: DatosBaseFondoAnio) {
  const porMes = new Map<string, DatosBaseFondoAnio["cierresMensuales"][number]>();
  const ordenados = [...datos.cierresMensuales].sort((a, b) => {
    if (a.mes !== b.mes) {
      return a.mes.localeCompare(b.mes);
    }
    return a.version - b.version;
  });

  for (const cierre of ordenados) {
    porMes.set(cierre.mes, cierre);
  }
  return porMes;
}

export function construirFilasValorCuota(datos: DatosBaseFondoAnio): FilaValorCuotaReporte[] {
  const ordenados = [...datos.valoresCuotaHistorico].sort(
    (a, b) => a.fecha.getTime() - b.fecha.getTime(),
  );
  const cierresPorMes = obtenerUltimaVersionCierrePorMes(datos);
  const filas: FilaValorCuotaReporte[] = [];

  for (let i = 0; i < ordenados.length; i += 1) {
    const actual = ordenados[i]!;
    if (!esFechaEnAnio(actual.fecha, datos.anio)) {
      continue;
    }

    const anterior = i > 0 ? ordenados[i - 1] : undefined;
    const valorActual = aDecimal(actual.valor);
    let variacionPct: string | null = null;
    if (anterior) {
      const valorAnterior = aDecimal(anterior.valor);
      if (valorAnterior.greaterThan(0)) {
        variacionPct = valorActual
          .sub(valorAnterior)
          .mul(CIEN)
          .div(valorAnterior)
          .toDecimalPlaces(2, MODO_REDONDEO)
          .toFixed(2);
      }
    }

    const mes = claveMesDeFecha(actual.fecha);
    const cierreMes = cierresPorMes.get(mes);
    const numeroCuotas = cierreMes
      ? aDecimal(cierreMes.numeroCuotas)
      : calcularCuotasVigentesAlCorte(datos, actual.fecha);
    const patrimonioEstimado = cierreMes
      ? aDecimal(cierreMes.patrimonioNeto)
      : numeroCuotas.mul(valorActual).toDecimalPlaces(2, MODO_REDONDEO);

    filas.push({
      fechaIso: formatearFechaIso(actual.fecha),
      fechaUi: formatearFechaUi(actual.fecha),
      mes,
      moneda: actual.moneda,
      valorCuota: valorActual.toFixed(8),
      variacionPct,
      numeroCuotas: numeroCuotas.toFixed(8),
      patrimonioEstimado: patrimonioEstimado.toFixed(2),
      estadoCierre: cierreMes ? cierreMes.estado : null,
      origen: cierreMes
        ? `Cierre mensual (${etiquetaEstadoCierre(cierreMes.estado)})`
        : "Valor cuota registrado",
    });
  }

  return filas.reverse();
}

export function construirFilasParticipes(
  datos: DatosBaseFondoAnio,
  valorCuotaCierre: string | null,
): FilaParticipeReporte[] {
  const limite = finDeAnioUtc(datos.anio).getTime();
  const vcCierre = valorCuotaCierre ? aDecimal(valorCuotaCierre) : null;

  return datos.suscripciones
    .filter((s) => s.fecha.getTime() <= limite)
    .sort((a, b) => a.participeNombre.localeCompare(b.participeNombre, "es-PE"))
    .map((s) => {
      let aportesAnio = CERO;
      let aportesAcumulados = CERO;
      for (const aporte of s.aportes) {
        const monto = aDecimal(aporte.monto);
        if (aporte.fecha.getTime() <= limite) {
          aportesAcumulados = aportesAcumulados.add(monto);
        }
        if (esFechaEnAnio(aporte.fecha, datos.anio)) {
          aportesAnio = aportesAnio.add(monto);
        }
      }

      const cuotas = aDecimal(s.cuotas).toDecimalPlaces(8, MODO_REDONDEO);
      const valorEstimado = vcCierre
        ? cuotas.mul(vcCierre).toDecimalPlaces(2, MODO_REDONDEO).toFixed(2)
        : null;

      return {
        fondoNombre: datos.fondo.nombre,
        fondoCodigo: datos.fondo.codigo,
        moneda: s.moneda,
        participeNombre: s.participeNombre,
        tipoPersonaEtiqueta: etiquetaTipoPersona(s.participeTipoPersona),
        documentoEnmascarado: enmascararDocumento(s.participeDocumentoEnmascarado),
        bancoAbono: s.participeBancoAbono?.trim() || "No registrado",
        cuentaAbonoEnmascarada: enmascararCuenta(s.participeNumeroCuentaAbono),
        fechaSuscripcionIso: formatearFechaIso(s.fecha),
        montoComprometido: aDecimal(s.montoComprometido).toFixed(2),
        aportesAnio: aportesAnio.toFixed(2),
        aportesAcumulados: aportesAcumulados.toFixed(2),
        cuotas: cuotas.toFixed(8),
        valorCuotaCierre: vcCierre ? vcCierre.toFixed(8) : null,
        valorEstimado,
      };
    });
}

export function construirFilasPagos(datos: DatosBaseFondoAnio): FilaPagoReporte[] {
  const filas: FilaPagoReporte[] = [];

  for (const suscripcion of datos.suscripciones) {
    const docEnmascarado = enmascararDocumento(suscripcion.participeDocumentoEnmascarado);
    for (const abono of suscripcion.abonos) {
      const enAnioProgramado = esFechaEnAnio(abono.fechaProgramada, datos.anio);
      const enAnioPagado = abono.fechaPagada ? esFechaEnAnio(abono.fechaPagada, datos.anio) : false;
      if (!enAnioProgramado && !enAnioPagado) {
        continue;
      }

      filas.push({
        fondoNombre: datos.fondo.nombre,
        fondoCodigo: datos.fondo.codigo,
        moneda: abono.moneda,
        fechaProgramadaIso: formatearFechaIso(abono.fechaProgramada),
        fechaPagadaIso: abono.fechaPagada ? formatearFechaIso(abono.fechaPagada) : null,
        participeNombre: suscripcion.participeNombre,
        documentoEnmascarado: docEnmascarado,
        tipoEtiqueta: etiquetaTipoAbono(abono.tipo),
        estadoEtiqueta: etiquetaEstadoAbono(abono.estado),
        estadoCodigo: abono.estado,
        monto: aDecimal(abono.monto).toFixed(2),
        retencionIr: abono.retencionIr !== null ? aDecimal(abono.retencionIr).toFixed(2) : null,
        netoAPagar: abono.netoAPagar !== null ? aDecimal(abono.netoAPagar).toFixed(2) : null,
      });
    }
  }

  return filas.sort((a, b) => a.fechaProgramadaIso.localeCompare(b.fechaProgramadaIso));
}

export function construirCarteraProyectos(datos: DatosBaseFondoAnio): FilaCarteraProyecto[] {
  return datos.operaciones
    .slice()
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es-PE"))
    .map((op) => {
      let saldoCapital: Prisma.Decimal;
      if (op.cuotasProyecto.length > 0) {
        saldoCapital = op.cuotasProyecto
          .filter((c) => c.estado !== "PAGADA")
          .reduce((acc, c) => acc.add(aDecimal(c.capital)), CERO)
          .toDecimalPlaces(2, MODO_REDONDEO);
      } else {
        saldoCapital = aDecimal(op.monto).toDecimalPlaces(2, MODO_REDONDEO);
      }

      let vencimiento = "Por definir";
      if (op.cuotasProyecto.length > 0) {
        const maxima = op.cuotasProyecto.reduce(
          (max, c) => (c.fechaVencimiento.getTime() > max.getTime() ? c.fechaVencimiento : max),
          op.cuotasProyecto[0]!.fechaVencimiento,
        );
        vencimiento = formatearFechaUi(maxima);
      } else if (op.desembolsoFecha && op.plazoMeses) {
        vencimiento = formatearFechaUi(sumarMesesUtc(op.desembolsoFecha, op.plazoMeses));
      } else if (op.plazoMeses) {
        vencimiento = `${op.plazoMeses} meses`;
      }

      const garantiasComputables = op.garantias.filter(
        (g) => g.computaEnLtv && g.estado !== "LIBERADA" && g.tasacionVigente !== null,
      );
      const valorGarantiaDec =
        garantiasComputables.length > 0
          ? garantiasComputables
              .reduce((acc, g) => acc.add(aDecimal(g.tasacionVigente)), CERO)
              .toDecimalPlaces(2, MODO_REDONDEO)
          : null;

      let ltvPct: string | null = null;
      if (op.ltv !== null) {
        ltvPct = aDecimal(op.ltv).toDecimalPlaces(2, MODO_REDONDEO).toFixed(2);
      } else if (valorGarantiaDec && valorGarantiaDec.greaterThan(0)) {
        ltvPct = saldoCapital
          .mul(CIEN)
          .div(valorGarantiaDec)
          .toDecimalPlaces(2, MODO_REDONDEO)
          .toFixed(2);
      }

      const originador = op.originadorNombre
        ? op.originadorRuc
          ? `${op.originadorNombre} (RUC ${op.originadorRuc})`
          : op.originadorNombre
        : "Por asignar";

      return {
        operacionNombre: op.nombre,
        tipoEtiqueta: etiquetaTipoOperacion(op.tipo),
        estadoEtiqueta: etiquetaEstadoOperacion(op.estado),
        originador,
        saldoCapital: saldoCapital.toFixed(2),
        moneda: op.moneda,
        vencimiento,
        valorGarantia: valorGarantiaDec ? valorGarantiaDec.toFixed(2) : null,
        ltvPct,
      };
    });
}

function plural(cantidad: number, singular: string, pluralForma: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : pluralForma}`;
}

export function construirBorradorMemoriaAnual(datos: DatosBaseFondoAnio): BorradorMemoriaAnual {
  const filasValorCuota = construirFilasValorCuota(datos);
  const valorCuotaCierre = filasValorCuota[0]?.valorCuota ?? null;
  const cuotasCierre =
    filasValorCuota[0]?.numeroCuotas ??
    calcularCuotasVigentesAlCorte(datos, finDeAnioUtc(datos.anio)).toFixed(8);

  const filasParticipes = construirFilasParticipes(datos, valorCuotaCierre);
  const filasPagos = construirFilasPagos(datos);
  const carteraProyectos = construirCarteraProyectos(datos);
  const cierresPorMes = obtenerUltimaVersionCierrePorMes(datos);

  const pagosPagados = filasPagos.filter((p) => p.estadoCodigo === "PAGADO");
  const pagosProgramados = filasPagos.filter((p) => p.estadoCodigo === "PROGRAMADO");
  const totalPagosPagados = pagosPagados
    .reduce((acc, p) => acc.add(aDecimal(p.monto)), CERO)
    .toDecimalPlaces(2, MODO_REDONDEO);
  const totalPagosProgramados = pagosProgramados
    .reduce((acc, p) => acc.add(aDecimal(p.monto)), CERO)
    .toDecimalPlaces(2, MODO_REDONDEO);

  const totalFlujoReal = datos.flujosMensuales
    .reduce((acc, f) => acc.add(aDecimal(f.flujoReal)), CERO)
    .toDecimalPlaces(2, MODO_REDONDEO);
  const totalFlujoProyectado = datos.flujosMensuales
    .reduce((acc, f) => acc.add(aDecimal(f.flujoProyectado)), CERO)
    .toDecimalPlaces(2, MODO_REDONDEO);

  const totalSaldoCartera = carteraProyectos
    .reduce((acc, c) => acc.add(aDecimal(c.saldoCapital)), CERO)
    .toDecimalPlaces(2, MODO_REDONDEO);

  const participesUnicos = new Set(
    filasParticipes.map((p) => p.documentoEnmascarado + p.participeNombre),
  );

  const moneda = datos.fondo.moneda;
  const tipoRentaEtiqueta = etiquetaTipoRenta(datos.fondo.tipoRenta);
  const estadoEtiqueta = etiquetaEstadoFondo(datos.fondo.estado);
  const tasaObjetivoPct = aDecimal(datos.fondo.tasaObjetivo).toFixed(2);
  const fechaInicioDocumento = formatearFechaDocumento(datos.fondo.fechaInicio);
  const fechaCorteEtiqueta = formatearFechaDocumento(datos.fechaCorte);

  const def = (numero: number) => SECCIONES_MEMORIA_CATALOGO[numero - 1]!;

  // 1. Datos generales y política de inversiones
  const cuentasTxt =
    datos.fondo.cuentasBancarias.length > 0
      ? datos.fondo.cuentasBancarias
          .map((c) => `${c.banco} (${c.moneda}, ${enmascararCuenta(c.numeroEnmascarado)})`)
          .join("; ")
      : "Sin cuentas bancarias registradas";

  const seccion1: SeccionMemoriaBorrador = {
    ...def(1),
    estado: "COMPLETO",
    resumen: `${datos.fondo.nombre} (${datos.fondo.codigo}) · ${tipoRentaEtiqueta} en ${moneda} · rentabilidad objetivo ${formatearPorcentaje(tasaObjetivoPct)} anual.`,
    parrafos: [
      `El ${datos.fondo.nombre} (código ${datos.fondo.codigo}) es un fondo de inversión de ${tipoRentaEtiqueta.toLowerCase()} denominado en ${moneda === "PEN" ? "soles (PEN)" : "dólares estadounidenses (USD)"}. Inició operaciones el ${fechaInicioDocumento}, con un plazo referencial de ${datos.fondo.plazoMeses} meses y estado actual ${estadoEtiqueta.toLowerCase()}.`,
      `La política de inversiones se orienta a operaciones de préstamo y titulización respaldadas por garantías reales verificables, con una rentabilidad objetivo anual de ${formatearPorcentaje(tasaObjetivoPct)} en ${moneda}, neta según reglamento vigente. ${NOTA_RENTABILIDAD_HISTORICA}`,
      datos.reglamentoActual
        ? `Reglamento vigente adjunto: ${datos.reglamentoActual.nombre} (versión ${datos.reglamentoActual.version}, emitido el ${formatearFechaDocumento(datos.reglamentoActual.createdAt)}).`
        : "Aún no se ha adjuntado un archivo de reglamento vigente en el repositorio documental del fondo.",
      `Cuentas bancarias del fondo: ${cuentasTxt}. ${NOTA_CUSTODIA_FONDOS}`,
    ],
    tabla: {
      columnas: ["Campo", "Detalle"],
      filas: [
        ["Denominación", datos.fondo.nombre],
        ["Código del fondo", datos.fondo.codigo],
        ["Moneda y tipo de renta", `${moneda} · ${tipoRentaEtiqueta}`],
        ["Rentabilidad objetivo anual", `${formatearPorcentaje(tasaObjetivoPct)} (${moneda})`],
        ["Plazo referencial", `${datos.fondo.plazoMeses} meses`],
        ["Fecha de inicio", fechaInicioDocumento],
        ["Estado del fondo", estadoEtiqueta],
      ],
    },
  };

  // 2. Comité de inversiones
  const tieneComite =
    datos.miembrosComite.length > 0 ||
    datos.sesionesComite.length > 0 ||
    datos.actasComite.length > 0;
  const filasComiteTabla: string[][] = [];
  for (const s of datos.sesionesComite) {
    filasComiteTabla.push([
      formatearFechaUi(s.fechaProgramada),
      s.titulo,
      etiquetaEstadoSesionComite(s.estado),
      s.quorumConfirmado ? "Confirmado" : "Pendiente",
      String(s.cantidadOperaciones),
    ]);
  }
  const seccion2: SeccionMemoriaBorrador = {
    ...def(2),
    estado: tieneComite ? "COMPLETO" : "PENDIENTE",
    resumen: `${plural(datos.miembrosComite.length, "miembro asignado", "miembros asignados")}, ${plural(datos.sesionesComite.length, "sesión", "sesiones")} y ${plural(datos.actasComite.length, "acta emitida", "actas emitidas")} en ${datos.anio}.`,
    parrafos: [
      datos.miembrosComite.length > 0
        ? `Integrantes asignados al comité de inversiones: ${datos.miembrosComite.map((m) => `${m.nombre} (${m.rolEtiqueta})`).join(", ")}.`
        : "No se registran miembros asignados con rol de comité de inversiones para este fondo.",
      datos.sesionesComite.length > 0
        ? `Durante ${datos.anio} se registraron ${plural(datos.sesionesComite.length, "sesión de comité", "sesiones de comité")} y ${plural(datos.actasComite.length, "acta emitida", "actas emitidas")} sobre presentaciones subidas por operación.`
        : `No se registraron sesiones de comité en el ejercicio ${datos.anio}.`,
    ],
    ...(filasComiteTabla.length > 0
      ? {
          tabla: {
            columnas: ["Fecha", "Sesión", "Estado", "Quórum", "Operaciones"],
            filas: filasComiteTabla,
          },
        }
      : {}),
  };

  // 3. Política de distribución
  const pagosPorTipo = new Map<string, { cantidad: number; monto: Prisma.Decimal }>();
  for (const p of filasPagos) {
    const actual = pagosPorTipo.get(p.tipoEtiqueta) ?? { cantidad: 0, monto: CERO };
    actual.cantidad += 1;
    if (p.estadoCodigo !== "ANULADO") {
      actual.monto = actual.monto.add(aDecimal(p.monto));
    }
    pagosPorTipo.set(p.tipoEtiqueta, actual);
  }
  const seccion3: SeccionMemoriaBorrador = {
    ...def(3),
    estado: filasPagos.length > 0 ? "COMPLETO" : "PENDIENTE",
    resumen: `${plural(pagosPagados.length, "abono pagado", "abonos pagados")} (${formatearMoneda(totalPagosPagados, moneda)}) y ${plural(pagosProgramados.length, "programado", "programados")} (${formatearMoneda(totalPagosProgramados, moneda)}).`,
    parrafos: [
      `Las distribuciones y abonos a partícipes se ejecutan mediante las cuentas bancarias del fondo, de acuerdo con los flujos cobrados y el cronograma vigente.`,
      filasPagos.length > 0
        ? `En ${datos.anio} se registran ${plural(filasPagos.length, "movimiento de abono", "movimientos de abono")}: ${formatearMoneda(totalPagosPagados, moneda)} pagados y ${formatearMoneda(totalPagosProgramados, moneda)} programados en ${moneda}.`
        : `No se registraron abonos programados ni pagados durante ${datos.anio}.`,
    ],
    ...(pagosPorTipo.size > 0
      ? {
          tabla: {
            columnas: ["Tipo de abono", "Cantidad", "Monto total (sin anulados)"],
            filas: Array.from(pagosPorTipo.entries()).map(([tipo, info]) => [
              tipo,
              String(info.cantidad),
              formatearMoneda(info.monto, moneda),
            ]),
          },
        }
      : {}),
  };

  // 4. Resultado operativo
  const cierresOrdenados = Array.from(cierresPorMes.values()).sort((a, b) =>
    a.mes.localeCompare(b.mes),
  );
  const flujosOrdenados = [...datos.flujosMensuales].sort((a, b) => a.mes.localeCompare(b.mes));
  const tieneContabilidad = cierresOrdenados.length > 0 || flujosOrdenados.length > 0;
  const tablaResultado: string[][] = [];
  const mesesUnicos = Array.from(
    new Set([...cierresOrdenados.map((c) => c.mes), ...flujosOrdenados.map((f) => f.mes)]),
  ).sort();
  for (const mes of mesesUnicos) {
    const c = cierresPorMes.get(mes);
    const f = flujosOrdenados.find((x) => x.mes === mes);
    tablaResultado.push([
      formatearMesEtiqueta(mes),
      c ? formatearMoneda(c.patrimonioNeto, c.moneda) : "Sin cierre",
      c ? etiquetaEstadoCierre(c.estado) : "—",
      f ? formatearMoneda(f.flujoProyectado, f.moneda) : "—",
      f ? formatearMoneda(f.flujoReal, f.moneda) : "—",
    ]);
  }
  const seccion4: SeccionMemoriaBorrador = {
    ...def(4),
    estado: tieneContabilidad ? "COMPLETO" : "PENDIENTE",
    resumen: tieneContabilidad
      ? `${plural(cierresOrdenados.length, "cierre mensual", "cierres mensuales")} · flujo real ${formatearMoneda(totalFlujoReal, moneda)} frente a proyectado ${formatearMoneda(totalFlujoProyectado, moneda)}.`
      : `Sin cierres mensuales ni flujos operativos registrados aún en ${datos.anio}.`,
    parrafos: [
      tieneContabilidad
        ? `Durante ${datos.anio} se consolidaron ${plural(cierresOrdenados.length, "cierre mensual", "cierres mensuales")} y ${plural(flujosOrdenados.length, "registro de flujo neto", "registros de flujo neto")}. El flujo real acumulado alcanza ${formatearMoneda(totalFlujoReal, moneda)} frente a ${formatearMoneda(totalFlujoProyectado, moneda)} proyectados.`
        : `A la fecha de corte (${fechaCorteEtiqueta}) no se registran cierres mensuales ni flujos reales en contabilidad del fondo para ${datos.anio}. El resultado se actualizará al aprobar los cierres mensuales.`,
    ],
    ...(tablaResultado.length > 0
      ? {
          tabla: {
            columnas: ["Mes", "Patrimonio neto", "Estado cierre", "Flujo proyectado", "Flujo real"],
            filas: tablaResultado,
          },
        }
      : {}),
  };

  // 5. Cartera por proyecto: originador, saldo, vencimiento, valor y LTV
  const seccion5: SeccionMemoriaBorrador = {
    ...def(5),
    estado: carteraProyectos.length > 0 ? "COMPLETO" : "PENDIENTE",
    resumen: `${plural(carteraProyectos.length, "operación", "operaciones")} · saldo total de capital ${formatearMoneda(totalSaldoCartera, moneda)}.`,
    parrafos: [
      carteraProyectos.length > 0
        ? `La cartera del fondo reúne ${plural(carteraProyectos.length, "operación", "operaciones")} con un saldo de capital referencial de ${formatearMoneda(totalSaldoCartera, moneda)}. Cada operación muestra su originador, vencimiento, tasación vigente de garantías computables y relación préstamo a valor (LTV).`
        : "No se registran operaciones asignadas a este fondo a la fecha de corte.",
    ],
    ...(carteraProyectos.length > 0
      ? {
          tabla: {
            columnas: [
              "Operación",
              "Tipo",
              "Originador",
              "Saldo capital",
              "Vencimiento",
              "Valor garantía",
              "LTV",
            ],
            filas: carteraProyectos.map((c) => [
              c.operacionNombre,
              c.tipoEtiqueta,
              c.originador,
              formatearMoneda(c.saldoCapital, c.moneda),
              c.vencimiento,
              c.valorGarantia ? formatearMoneda(c.valorGarantia, c.moneda) : "Sin tasación",
              c.ltvPct ? formatearPorcentaje(c.ltvPct) : "—",
            ]),
          },
        }
      : {}),
  };

  // 6. Hechos relevantes del año
  const filasHechos: string[][] = [];
  for (const h of datos.hechosRelevantes) {
    filasHechos.push([
      formatearMesEtiqueta(h.mes),
      "Supervisión",
      `${h.operacionNombre} · ${h.titulo}`,
      h.texto,
    ]);
  }
  for (const a of datos.actasComite) {
    filasHechos.push([
      formatearFechaUi(a.emitidaEn),
      "Comité",
      `${a.codigoActa} · ${a.operacionNombre}`,
      `Resultado: ${etiquetaResultadoActa(a.resultado)} (${a.votosAprobar} aprobar, ${a.votosCondiciones} con condiciones, ${a.votosRechazar} rechazar).${a.condiciones ? ` Condiciones: ${a.condiciones}` : ""}`,
    ]);
  }
  const seccion6: SeccionMemoriaBorrador = {
    ...def(6),
    estado: "COMPLETO",
    resumen:
      filasHechos.length > 0
        ? `${plural(datos.hechosRelevantes.length, "hecho relevante", "hechos relevantes")} de supervisión y ${plural(datos.actasComite.length, "acta de comité", "actas de comité")} en ${datos.anio}.`
        : `Sin hechos relevantes publicables ni actas de comité registradas en ${datos.anio}.`,
    parrafos: [
      filasHechos.length > 0
        ? `Se incorporan únicamente los hechos relevantes marcados como publicables en las bitácoras de supervisión y las actas emitidas por el comité de inversiones durante ${datos.anio}.`
        : `Revisadas las bitácoras de supervisión y las actas del comité de inversiones, no se registran hechos relevantes publicables ni decisiones formales en ${datos.anio}.`,
    ],
    ...(filasHechos.length > 0
      ? {
          tabla: {
            columnas: ["Fecha / mes", "Origen", "Referencia", "Detalle"],
            filas: filasHechos,
          },
        }
      : {}),
  };

  // 7. Valor cuota y número de cuotas
  const seccion7: SeccionMemoriaBorrador = {
    ...def(7),
    estado: filasValorCuota.length > 0 ? "COMPLETO" : "PENDIENTE",
    resumen: valorCuotaCierre
      ? `Valor cuota al cierre ${formatearNumeroDecimal(valorCuotaCierre, 4)} · ${formatearNumeroDecimal(cuotasCierre, 2)} cuotas vigentes · ${plural(participesUnicos.size, "partícipe", "partícipes")}.`
      : `Sin registros de valor cuota publicados en ${datos.anio}.`,
    parrafos: [
      filasValorCuota.length > 0
        ? `El valor cuota se calcula como patrimonio neto dividido entre el número de cuotas vigentes al cierre de cada mes. En ${datos.anio} se registran ${plural(filasValorCuota.length, "punto de corte", "puntos de corte")}; el último valor cuota es ${formatearNumeroDecimal(valorCuotaCierre ?? "0", 4)} (${moneda}) con ${formatearNumeroDecimal(cuotasCierre, 2)} cuotas vigentes.`
        : `No se encontraron registros de valor cuota para ${datos.anio}.`,
      NOTA_RENTABILIDAD_HISTORICA,
    ],
    ...(filasValorCuota.length > 0
      ? {
          tabla: {
            columnas: [
              "Fecha cierre",
              "Valor cuota",
              "Var. mes",
              "Cuotas vigentes",
              "Patrimonio estimado",
            ],
            filas: filasValorCuota.map((vc) => [
              vc.fechaUi,
              formatearNumeroDecimal(vc.valorCuota, 4),
              vc.variacionPct !== null ? formatearPorcentaje(vc.variacionPct, 2, true) : "—",
              formatearNumeroDecimal(vc.numeroCuotas, 2),
              formatearMoneda(vc.patrimonioEstimado, vc.moneda),
            ]),
          },
        }
      : {}),
  };

  // 8. Estados financieros auditados
  const seccion8: SeccionMemoriaBorrador = {
    ...def(8),
    estado: datos.estadosAuditadosDoc ? "COMPLETO" : "PENDIENTE",
    resumen: datos.estadosAuditadosDoc
      ? `Adjuntado: ${datos.estadosAuditadosDoc.nombre} (v${datos.estadosAuditadosDoc.version}).`
      : "Pendiente de recepción del informe del auditor externo.",
    parrafos: [
      datos.estadosAuditadosDoc
        ? `Los estados financieros auditados del ejercicio ${datos.anio} se encuentran registrados bajo el documento "${datos.estadosAuditadosDoc.nombre}" (${datos.estadosAuditadosDoc.nombreArchivo}, versión ${datos.estadosAuditadosDoc.version}).`
        : `Esta sección permanece pendiente hasta recibir los estados financieros auditados emitidos por la firma auditora externa para el ejercicio ${datos.anio}. Una vez cargados en Documentos del fondo, se incorporarán en la siguiente versión de la memoria.`,
    ],
  };

  const secciones: SeccionMemoriaBorrador[] = [
    seccion1,
    seccion2,
    seccion3,
    seccion4,
    seccion5,
    seccion6,
    seccion7,
    seccion8,
  ];

  const seccionesCompletas = secciones.filter((s) => s.estado === "COMPLETO").length;

  return {
    anio: datos.anio,
    fechaGeneracionIso: new Date().toISOString(),
    fechaCorteEtiqueta,
    fondo: {
      id: datos.fondo.id,
      codigo: datos.fondo.codigo,
      nombre: datos.fondo.nombre,
      moneda,
      tipoRentaEtiqueta,
      estadoEtiqueta,
      tasaObjetivoPct,
      plazoMeses: datos.fondo.plazoMeses,
      fechaInicioDocumento,
    },
    secciones,
    seccionesCompletas,
    seccionesTotal: secciones.length,
    valorCuotaCierre,
    cuotasCierre,
    cantidadParticipesActivos: participesUnicos.size,
    totalPagosPagadosAnio: totalPagosPagados.toFixed(2),
    totalPagosProgramadosAnio: totalPagosProgramados.toFixed(2),
    totalFlujoRealAnio: totalFlujoReal.toFixed(2),
    totalFlujoProyectadoAnio: totalFlujoProyectado.toFixed(2),
    totalSaldoCartera: totalSaldoCartera.toFixed(2),
    carteraProyectos,
    notaRentabilidad: NOTA_RENTABILIDAD_HISTORICA,
    notaSmv: `${NOTA_FORMATOS_SMV} Referencias reservadas: ${FORMATOS_SMV_PENDIENTES.map((f) => f.codigo).join(", ")}.`,
  };
}
