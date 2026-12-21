import { Prisma } from "@prisma/client";
import {
  calcularAportado,
  calcularCapitalDevuelto,
  calcularComposicionPorFondo,
  calcularComposicionPorTipoRenta,
  calcularSerieMensualValor,
  calcularUtilidadCobrada,
  calcularUtilidadDevengada,
  convertirMoneda,
  obtenerProximoAbono,
  valorActualSuscripcion,
  type ComposicionPorFondoItem,
  type ComposicionPorTipoRentaItem,
  type Decimal,
  type EstadoAbonoCodigo,
  type EstadoFondoCodigo,
  type EstadoOperacionCodigo,
  type ImporteMonetario,
  type MonedaCodigo,
  type OpcionesConversion,
  type PosicionFondoInput,
  type PuntoSerieMensual,
  type SuscripcionHistoriaInput,
  type TipoAbonoCodigo,
  type TipoOperacionCodigo,
  type TipoPersonaCodigo,
  type TipoRentaCodigo,
} from "../../lib/fondos";
import { prisma } from "./prisma";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

export interface FondoResumenDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
  fechaInicio: Date;
  plazoMeses: number;
  tasaObjetivo: Decimal;
  ultimoValorCuota: { fecha: Date; valor: Decimal; moneda: MonedaCodigo } | null;
  cuotasTotales: Decimal;
  patrimonioActual: ImporteMonetario;
  cantidadParticipes: number;
  cantidadOperaciones: number;
  cantidadCuentasBancarias: number;
}

export interface FondoDetalleDTO extends FondoResumenDTO {
  cuentasBancarias: {
    id: string;
    banco: string;
    moneda: MonedaCodigo;
    numeroEnmascarado: string;
  }[];
  operaciones: {
    id: string;
    nombre: string;
    tipo: TipoOperacionCodigo;
    monto: Decimal;
    moneda: MonedaCodigo;
    estado: EstadoOperacionCodigo;
  }[];
  valoresCuota: {
    id: string;
    fecha: Date;
    moneda: MonedaCodigo;
    valor: Decimal;
  }[];
  suscripciones: {
    id: string;
    fecha: Date;
    moneda: MonedaCodigo;
    montoComprometido: Decimal;
    cuotas: Decimal;
    participe: {
      id: string;
      nombre: string;
      tipoPersona: TipoPersonaCodigo;
      documentoEnmascarado: string;
      correo: string;
    };
    cantidadAportes: number;
    cantidadAbonos: number;
  }[];
}

export interface ParticipeResumenDTO {
  id: string;
  tipoPersona: TipoPersonaCodigo;
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
  usuarioId: string | null;
  cantidadSuscripciones: number;
  cantidadFondos: number;
}

export interface AbonoResumenDTO {
  id: string;
  suscripcionId: string;
  fondoId: string;
  fondoNombre: string;
  fechaProgramada: Date;
  fechaPagada: Date | null;
  tipo: TipoAbonoCodigo;
  moneda: MonedaCodigo;
  monto: Decimal;
  estado: EstadoAbonoCodigo;
}

export interface PosicionCarteraDTO {
  suscripcionId: string;
  fondo: {
    id: string;
    codigo: string;
    nombre: string;
    moneda: MonedaCodigo;
    tipoRenta: TipoRentaCodigo;
    estado: EstadoFondoCodigo;
    tasaObjetivo: Decimal;
  };
  fechaSuscripcion: Date;
  montoComprometido: ImporteMonetario;
  cuotas: Decimal;
  ultimoValorCuota: { fecha: Date; valor: Decimal; moneda: MonedaCodigo } | null;
  valorActual: ImporteMonetario;
  aportado: ImporteMonetario;
  utilidadCobrada: ImporteMonetario;
  capitalDevuelto: ImporteMonetario;
  utilidadDevengada: ImporteMonetario;
  proximoAbono: AbonoResumenDTO | null;
}

export interface CarteraConsolidadaDTO {
  monedaBase: MonedaCodigo;
  tipoCambioUsdPen: Decimal | null;
  valorActualTotal: ImporteMonetario;
  aportadoTotal: ImporteMonetario;
  utilidadCobradaTotal: ImporteMonetario;
  capitalDevueltoTotal: ImporteMonetario;
  utilidadDevengadaTotal: ImporteMonetario;
  composicionPorFondo: ComposicionPorFondoItem[];
  composicionPorTipoRenta: ComposicionPorTipoRentaItem[];
  serieMensual: PuntoSerieMensual[];
}

export interface CarteraParticipeDTO {
  participe: {
    id: string;
    tipoPersona: TipoPersonaCodigo;
    nombre: string;
    documentoEnmascarado: string;
    correo: string;
    usuarioId: string | null;
  };
  posiciones: PosicionCarteraDTO[];
  proximoAbonoGlobal: AbonoResumenDTO | null;
  consolidado: CarteraConsolidadaDTO | null;
}

export interface OpcionesCartera extends OpcionesConversion {
  fechaReferencia?: Date;
}

export interface MovimientoBancarioDTO {
  id: string;
  fecha: Date;
  descripcion: string;
  monto: Decimal;
  moneda: MonedaCodigo;
  conciliado: boolean;
  cuenta: {
    id: string;
    banco: string;
    moneda: MonedaCodigo;
    numeroEnmascarado: string;
    fondo: {
      id: string;
      codigo: string;
      nombre: string;
    };
  };
  aporte: {
    id: string;
    fecha: Date;
    monto: Decimal;
    moneda: MonedaCodigo;
    suscripcionId: string;
  } | null;
  abono: {
    id: string;
    fechaProgramada: Date;
    fechaPagada: Date | null;
    tipo: TipoAbonoCodigo;
    monto: Decimal;
    moneda: MonedaCodigo;
    estado: EstadoAbonoCodigo;
    suscripcionId: string;
  } | null;
}

export async function listarFondosResumen(): Promise<FondoResumenDTO[]> {
  const fondos = await prisma.fondo.findMany({
    orderBy: { codigo: "asc" },
    include: {
      valoresCuota: {
        orderBy: { fecha: "desc" },
        take: 1,
      },
      suscripciones: {
        select: {
          participeId: true,
          cuotas: true,
        },
      },
      _count: {
        select: {
          operaciones: true,
          cuentasBancarias: true,
        },
      },
    },
  });

  return fondos.map((fondo) => {
    const ultimoVC = fondo.valoresCuota[0] ?? null;
    const cuotasTotales = fondo.suscripciones
      .reduce((acc, s) => acc.add(s.cuotas), CERO)
      .toDecimalPlaces(8, MODO_REDONDEO);

    const patrimonioActual = ultimoVC
      ? valorActualSuscripcion(cuotasTotales, ultimoVC.valor, fondo.moneda)
      : { monto: CERO.toDecimalPlaces(2, MODO_REDONDEO), moneda: fondo.moneda };

    const participesUnicos = new Set(fondo.suscripciones.map((s) => s.participeId));

    return {
      id: fondo.id,
      codigo: fondo.codigo,
      nombre: fondo.nombre,
      moneda: fondo.moneda,
      tipoRenta: fondo.tipoRenta,
      estado: fondo.estado,
      fechaInicio: fondo.fechaInicio,
      plazoMeses: fondo.plazoMeses,
      tasaObjetivo: fondo.tasaObjetivo,
      ultimoValorCuota: ultimoVC
        ? { fecha: ultimoVC.fecha, valor: ultimoVC.valor, moneda: ultimoVC.moneda }
        : null,
      cuotasTotales,
      patrimonioActual,
      cantidadParticipes: participesUnicos.size,
      cantidadOperaciones: fondo._count.operaciones,
      cantidadCuentasBancarias: fondo._count.cuentasBancarias,
    };
  });
}

export async function obtenerDetalleFondo(fondoId: string): Promise<FondoDetalleDTO | null> {
  const fondo = await prisma.fondo.findUnique({
    where: { id: fondoId },
    include: {
      cuentasBancarias: {
        orderBy: { banco: "asc" },
      },
      operaciones: {
        orderBy: { createdAt: "asc" },
      },
      valoresCuota: {
        orderBy: { fecha: "asc" },
      },
      suscripciones: {
        orderBy: { fecha: "asc" },
        include: {
          participe: {
            select: {
              id: true,
              nombre: true,
              tipoPersona: true,
              documentoEnmascarado: true,
              correo: true,
            },
          },
          _count: {
            select: {
              aportes: true,
              abonos: true,
            },
          },
        },
      },
    },
  });

  if (!fondo) {
    return null;
  }

  const ultimoVC = fondo.valoresCuota[fondo.valoresCuota.length - 1] ?? null;
  const cuotasTotales = fondo.suscripciones
    .reduce((acc, s) => acc.add(s.cuotas), CERO)
    .toDecimalPlaces(8, MODO_REDONDEO);

  const patrimonioActual = ultimoVC
    ? valorActualSuscripcion(cuotasTotales, ultimoVC.valor, fondo.moneda)
    : { monto: CERO.toDecimalPlaces(2, MODO_REDONDEO), moneda: fondo.moneda };

  const participesUnicos = new Set(fondo.suscripciones.map((s) => s.participeId));

  return {
    id: fondo.id,
    codigo: fondo.codigo,
    nombre: fondo.nombre,
    moneda: fondo.moneda,
    tipoRenta: fondo.tipoRenta,
    estado: fondo.estado,
    fechaInicio: fondo.fechaInicio,
    plazoMeses: fondo.plazoMeses,
    tasaObjetivo: fondo.tasaObjetivo,
    ultimoValorCuota: ultimoVC
      ? { fecha: ultimoVC.fecha, valor: ultimoVC.valor, moneda: ultimoVC.moneda }
      : null,
    cuotasTotales,
    patrimonioActual,
    cantidadParticipes: participesUnicos.size,
    cantidadOperaciones: fondo.operaciones.length,
    cantidadCuentasBancarias: fondo.cuentasBancarias.length,
    cuentasBancarias: fondo.cuentasBancarias.map((cuenta) => ({
      id: cuenta.id,
      banco: cuenta.banco,
      moneda: cuenta.moneda,
      numeroEnmascarado: cuenta.numeroEnmascarado,
    })),
    operaciones: fondo.operaciones.map((op) => ({
      id: op.id,
      nombre: op.nombre,
      tipo: op.tipo,
      monto: op.monto,
      moneda: op.moneda,
      estado: op.estado,
    })),
    valoresCuota: fondo.valoresCuota.map((vc) => ({
      id: vc.id,
      fecha: vc.fecha,
      moneda: vc.moneda,
      valor: vc.valor,
    })),
    suscripciones: fondo.suscripciones.map((s) => ({
      id: s.id,
      fecha: s.fecha,
      moneda: s.moneda,
      montoComprometido: s.montoComprometido,
      cuotas: s.cuotas,
      participe: s.participe,
      cantidadAportes: s._count.aportes,
      cantidadAbonos: s._count.abonos,
    })),
  };
}

export async function listarParticipes(): Promise<ParticipeResumenDTO[]> {
  const participes = await prisma.participe.findMany({
    orderBy: { nombre: "asc" },
    include: {
      suscripciones: {
        select: {
          fondoId: true,
        },
      },
    },
  });

  return participes.map((participe) => ({
    id: participe.id,
    tipoPersona: participe.tipoPersona,
    nombre: participe.nombre,
    documentoEnmascarado: participe.documentoEnmascarado,
    correo: participe.correo,
    usuarioId: participe.usuarioId,
    cantidadSuscripciones: participe.suscripciones.length,
    cantidadFondos: new Set(participe.suscripciones.map((s) => s.fondoId)).size,
  }));
}

export async function obtenerCarteraParticipe(
  participeId: string,
  opciones?: OpcionesCartera,
): Promise<CarteraParticipeDTO | null> {
  const participe = await prisma.participe.findUnique({
    where: { id: participeId },
    include: {
      suscripciones: {
        orderBy: { fecha: "asc" },
        include: {
          fondo: {
            include: {
              valoresCuota: {
                orderBy: { fecha: "asc" },
              },
            },
          },
          aportes: {
            orderBy: { fecha: "asc" },
          },
          abonos: {
            orderBy: { fechaProgramada: "asc" },
          },
        },
      },
    },
  });

  if (!participe) {
    return null;
  }

  const todosLosAbonos: AbonoResumenDTO[] = [];
  const posicionesComposicion: PosicionFondoInput[] = [];
  const historiasSerie: SuscripcionHistoriaInput[] = [];
  const fechasCorteMap = new Map<number, Date>();

  const posiciones: PosicionCarteraDTO[] = participe.suscripciones.map((suscripcion) => {
    const ultimoVC =
      suscripcion.fondo.valoresCuota[suscripcion.fondo.valoresCuota.length - 1] ?? null;

    if (suscripcion.cuotas.gt(CERO) && !ultimoVC) {
      throw new Error(
        `El fondo ${suscripcion.fondo.codigo} no registra valor cuota para valorar la suscripción ${suscripcion.id}.`,
      );
    }

    const valorActual = ultimoVC
      ? valorActualSuscripcion(suscripcion.cuotas, ultimoVC.valor, suscripcion.moneda)
      : { monto: CERO.toDecimalPlaces(2, MODO_REDONDEO), moneda: suscripcion.moneda };

    const aportesInput = suscripcion.aportes.map((aporte) => ({
      fecha: aporte.fecha,
      monto: aporte.monto,
      moneda: aporte.moneda,
      cuotasEmitidas: aporte.cuotasEmitidas,
    }));

    const abonosDTO: AbonoResumenDTO[] = suscripcion.abonos.map((abono) => ({
      id: abono.id,
      suscripcionId: suscripcion.id,
      fondoId: suscripcion.fondo.id,
      fondoNombre: suscripcion.fondo.nombre,
      fechaProgramada: abono.fechaProgramada,
      fechaPagada: abono.fechaPagada,
      tipo: abono.tipo,
      moneda: abono.moneda,
      monto: abono.monto,
      estado: abono.estado,
    }));

    todosLosAbonos.push(...abonosDTO);

    const aportado = calcularAportado(aportesInput, suscripcion.moneda);
    const utilidadCobrada = calcularUtilidadCobrada(abonosDTO, suscripcion.moneda);
    const capitalDevuelto = calcularCapitalDevuelto(abonosDTO, suscripcion.moneda);
    const utilidadDevengada = calcularUtilidadDevengada({
      valorActual,
      aportado,
      capitalDevuelto,
    });
    const proximoAbono = obtenerProximoAbono(abonosDTO, opciones?.fechaReferencia);

    posicionesComposicion.push({
      fondoId: suscripcion.fondo.id,
      fondoNombre: suscripcion.fondo.nombre,
      tipoRenta: suscripcion.fondo.tipoRenta,
      valorActual,
    });

    for (const vc of suscripcion.fondo.valoresCuota) {
      fechasCorteMap.set(vc.fecha.getTime(), vc.fecha);
    }

    historiasSerie.push({
      suscripcionId: suscripcion.id,
      fondoId: suscripcion.fondo.id,
      moneda: suscripcion.moneda,
      aportes: aportesInput,
      valoresCuota: suscripcion.fondo.valoresCuota.map((vc) => ({
        fecha: vc.fecha,
        valor: vc.valor,
        moneda: vc.moneda,
      })),
    });

    return {
      suscripcionId: suscripcion.id,
      fondo: {
        id: suscripcion.fondo.id,
        codigo: suscripcion.fondo.codigo,
        nombre: suscripcion.fondo.nombre,
        moneda: suscripcion.fondo.moneda,
        tipoRenta: suscripcion.fondo.tipoRenta,
        estado: suscripcion.fondo.estado,
        tasaObjetivo: suscripcion.fondo.tasaObjetivo,
      },
      fechaSuscripcion: suscripcion.fecha,
      montoComprometido: {
        monto: suscripcion.montoComprometido,
        moneda: suscripcion.moneda,
      },
      cuotas: suscripcion.cuotas,
      ultimoValorCuota: ultimoVC
        ? { fecha: ultimoVC.fecha, valor: ultimoVC.valor, moneda: ultimoVC.moneda }
        : null,
      valorActual,
      aportado,
      utilidadCobrada,
      capitalDevuelto,
      utilidadDevengada,
      proximoAbono,
    };
  });

  const proximoAbonoGlobal = obtenerProximoAbono(todosLosAbonos, opciones?.fechaReferencia);

  let consolidado: CarteraConsolidadaDTO | null = null;
  if (opciones) {
    const { monedaBase, tipoCambioUsdPen } = opciones;
    let valorActualTotal = CERO;
    let aportadoTotal = CERO;
    let utilidadCobradaTotal = CERO;
    let capitalDevueltoTotal = CERO;
    let utilidadDevengadaTotal = CERO;

    for (const posicion of posiciones) {
      valorActualTotal = valorActualTotal.add(
        convertirMoneda(posicion.valorActual, monedaBase, tipoCambioUsdPen).monto,
      );
      aportadoTotal = aportadoTotal.add(
        convertirMoneda(posicion.aportado, monedaBase, tipoCambioUsdPen).monto,
      );
      utilidadCobradaTotal = utilidadCobradaTotal.add(
        convertirMoneda(posicion.utilidadCobrada, monedaBase, tipoCambioUsdPen).monto,
      );
      capitalDevueltoTotal = capitalDevueltoTotal.add(
        convertirMoneda(posicion.capitalDevuelto, monedaBase, tipoCambioUsdPen).monto,
      );
      utilidadDevengadaTotal = utilidadDevengadaTotal.add(
        convertirMoneda(posicion.utilidadDevengada, monedaBase, tipoCambioUsdPen).monto,
      );
    }

    const fechasCorte = Array.from(fechasCorteMap.values()).sort(
      (a, b) => a.getTime() - b.getTime(),
    );

    consolidado = {
      monedaBase,
      tipoCambioUsdPen: tipoCambioUsdPen ?? null,
      valorActualTotal: {
        monto: valorActualTotal.toDecimalPlaces(2, MODO_REDONDEO),
        moneda: monedaBase,
      },
      aportadoTotal: {
        monto: aportadoTotal.toDecimalPlaces(2, MODO_REDONDEO),
        moneda: monedaBase,
      },
      utilidadCobradaTotal: {
        monto: utilidadCobradaTotal.toDecimalPlaces(2, MODO_REDONDEO),
        moneda: monedaBase,
      },
      capitalDevueltoTotal: {
        monto: capitalDevueltoTotal.toDecimalPlaces(2, MODO_REDONDEO),
        moneda: monedaBase,
      },
      utilidadDevengadaTotal: {
        monto: utilidadDevengadaTotal.toDecimalPlaces(2, MODO_REDONDEO),
        moneda: monedaBase,
      },
      composicionPorFondo: calcularComposicionPorFondo(posicionesComposicion, {
        monedaBase,
        tipoCambioUsdPen,
      }),
      composicionPorTipoRenta: calcularComposicionPorTipoRenta(posicionesComposicion, {
        monedaBase,
        tipoCambioUsdPen,
      }),
      serieMensual: calcularSerieMensualValor(historiasSerie, fechasCorte, {
        monedaBase,
        tipoCambioUsdPen,
      }),
    };
  }

  return {
    participe: {
      id: participe.id,
      tipoPersona: participe.tipoPersona,
      nombre: participe.nombre,
      documentoEnmascarado: participe.documentoEnmascarado,
      correo: participe.correo,
      usuarioId: participe.usuarioId,
    },
    posiciones,
    proximoAbonoGlobal,
    consolidado,
  };
}

export async function listarMovimientosBancarios(
  cuentaId?: string,
): Promise<MovimientoBancarioDTO[]> {
  const movimientos = await prisma.movimientoBancario.findMany({
    where: cuentaId ? { cuentaId } : undefined,
    orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
    include: {
      cuenta: {
        include: {
          fondo: {
            select: {
              id: true,
              codigo: true,
              nombre: true,
            },
          },
        },
      },
      aporte: {
        select: {
          id: true,
          fecha: true,
          monto: true,
          moneda: true,
          suscripcionId: true,
        },
      },
      abono: {
        select: {
          id: true,
          fechaProgramada: true,
          fechaPagada: true,
          tipo: true,
          monto: true,
          moneda: true,
          estado: true,
          suscripcionId: true,
        },
      },
    },
  });

  return movimientos.map((movimiento) => ({
    id: movimiento.id,
    fecha: movimiento.fecha,
    descripcion: movimiento.descripcion,
    monto: movimiento.monto,
    moneda: movimiento.moneda,
    conciliado: movimiento.aporteId !== null || movimiento.abonoId !== null,
    cuenta: {
      id: movimiento.cuenta.id,
      banco: movimiento.cuenta.banco,
      moneda: movimiento.cuenta.moneda,
      numeroEnmascarado: movimiento.cuenta.numeroEnmascarado,
      fondo: movimiento.cuenta.fondo,
    },
    aporte: movimiento.aporte,
    abono: movimiento.abono,
  }));
}
