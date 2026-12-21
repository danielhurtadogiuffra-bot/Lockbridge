import type {
  DatosOneSheet,
  DatosOneSheetVista,
  IndicadoresAutomaticosFondo,
  IndicadoresAutomaticosVista,
  ResumenInversionParticipe,
  ResumenInversionParticipeVista,
} from "./types";

export function serializarIndicadoresAutomaticos(
  automaticos: IndicadoresAutomaticosFondo,
): IndicadoresAutomaticosVista {
  return {
    mes: automaticos.mes,
    moneda: automaticos.moneda,
    fechaCorte: automaticos.fechaCorte ? automaticos.fechaCorte.toISOString() : null,
    patrimonioTotal: {
      monto: automaticos.patrimonioTotal.monto.toFixed(2),
      moneda: automaticos.patrimonioTotal.moneda,
    },
    cuotasVigentes: automaticos.cuotasVigentes.toFixed(8),
    valorCuotaMes: automaticos.valorCuotaMes ? automaticos.valorCuotaMes.toFixed(4) : null,
    valorCuotaAnterior: automaticos.valorCuotaAnterior
      ? automaticos.valorCuotaAnterior.toFixed(4)
      : null,
    variacionMensualPorcentaje: automaticos.variacionMensualPorcentaje
      ? automaticos.variacionMensualPorcentaje.toFixed(2)
      : null,
    rendimientoAcumuladoPorcentaje: automaticos.rendimientoAcumuladoPorcentaje
      ? automaticos.rendimientoAcumuladoPorcentaje.toFixed(2)
      : null,
    numeroParticipes: automaticos.numeroParticipes,
    abonosPagadosMes: {
      monto: automaticos.abonosPagadosMes.monto.toFixed(2),
      moneda: automaticos.abonosPagadosMes.moneda,
    },
    cantidadAbonosPagadosMes: automaticos.cantidadAbonosPagadosMes,
    abonosProgramadosMes: {
      monto: automaticos.abonosProgramadosMes.monto.toFixed(2),
      moneda: automaticos.abonosProgramadosMes.moneda,
    },
    cantidadAbonosProgramadosMes: automaticos.cantidadAbonosProgramadosMes,
    composicionPorOperacion: automaticos.composicionPorOperacion.map((op) => ({
      operacionId: op.operacionId,
      nombre: op.nombre,
      tipo: op.tipo,
      estado: op.estado,
      monto: op.monto.toFixed(2),
      moneda: op.moneda,
      porcentaje: op.porcentaje.toFixed(2),
    })),
    montoOperacionesTotal: {
      monto: automaticos.montoOperacionesTotal.monto.toFixed(2),
      moneda: automaticos.montoOperacionesTotal.moneda,
    },
  };
}

export function serializarResumenInversion(
  miInversion: ResumenInversionParticipe | null | undefined,
): ResumenInversionParticipeVista | null {
  if (!miInversion) {
    return null;
  }

  return {
    participeNombre: miInversion.participeNombre,
    moneda: miInversion.moneda,
    cuotas: miInversion.cuotas.toFixed(8),
    aportado: {
      monto: miInversion.aportado.monto.toFixed(2),
      moneda: miInversion.aportado.moneda,
    },
    valorActual: {
      monto: miInversion.valorActual.monto.toFixed(2),
      moneda: miInversion.valorActual.moneda,
    },
    utilidadCobrada: {
      monto: miInversion.utilidadCobrada.monto.toFixed(2),
      moneda: miInversion.utilidadCobrada.moneda,
    },
    capitalDevuelto: {
      monto: miInversion.capitalDevuelto.monto.toFixed(2),
      moneda: miInversion.capitalDevuelto.moneda,
    },
    movimientosMes: miInversion.movimientosMes.map((mov) => ({
      fecha: mov.fecha.toISOString(),
      concepto: mov.concepto,
      monto: {
        monto: mov.monto.monto.toFixed(2),
        moneda: mov.monto.moneda,
      },
      estado: mov.estado,
    })),
  };
}

export function serializarDatosOneSheet(datos: DatosOneSheet): DatosOneSheetVista {
  return {
    reporteId: datos.reporteId,
    mes: datos.mes,
    estado: datos.estado,
    resumenEjecutivo: datos.resumenEjecutivo,
    publicadoEn: datos.publicadoEn ? datos.publicadoEn.toISOString() : null,
    publicadoPorCorreo: datos.publicadoPorCorreo,
    fondo: {
      id: datos.fondo.id,
      codigo: datos.fondo.codigo,
      nombre: datos.fondo.nombre,
      moneda: datos.fondo.moneda,
      tipoRenta: datos.fondo.tipoRenta,
      estado: datos.fondo.estado,
      plazoMeses: datos.fondo.plazoMeses,
      tasaObjetivo: datos.fondo.tasaObjetivo.toFixed(2),
      fechaInicio: datos.fondo.fechaInicio.toISOString(),
    },
    editables: datos.editables,
    automaticos: serializarIndicadoresAutomaticos(datos.automaticos),
    miInversion: serializarResumenInversion(datos.miInversion),
  };
}
