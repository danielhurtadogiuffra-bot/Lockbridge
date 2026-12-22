import { Prisma } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ETIQUETA_ESTADO_FONDO,
  ETIQUETA_MONEDA,
  ETIQUETA_TIPO_ABONO,
  ETIQUETA_TIPO_RENTA,
  VARIANTE_ESTADO_FONDO,
  formatearFechaCorta,
  formatearPorcentaje,
} from "@/components/backoffice";
import { LbBadge, LbSectionHeader } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { calcularAportado, valorActualSuscripcion } from "@/lib/fondos";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { obtenerFichaPublicaBackoffice } from "@/server/catalogo";
import { listarMovimientosBancarios, obtenerDetalleFondo, prisma } from "@/server/fondos";
import { FondoTabsView, type FondoVistaSerializada } from "./fondo-tabs-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Detalle del fondo",
  description: "Resumen, partícipes, valor cuota, abonos y movimientos bancarios del fondo",
};

const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

interface FondoDetallePageProps {
  params: Promise<{ fondoId: string }>;
}

export default async function FondoDetallePage({ params }: FondoDetallePageProps) {
  const { fondoId } = await params;
  const usuario = await obtenerUsuarioActual();

  if (!usuario) {
    redirect(`/ingresar?destino=/backoffice/fondos/${encodeURIComponent(fondoId)}`);
  }
  if (!puede(usuario, "portal:backoffice")) {
    redirect("/acceso-denegado");
  }
  if (!puede(usuario, "fondo:ver", fondoId)) {
    redirect("/acceso-denegado");
  }

  const detalle = await obtenerDetalleFondo(fondoId);
  if (!detalle) {
    notFound();
  }

  const [movimientosPorCuenta, aportesFondo, abonosFondo] = await Promise.all([
    Promise.all(detalle.cuentasBancarias.map((cuenta) => listarMovimientosBancarios(cuenta.id))),
    prisma.aporte.findMany({
      where: { suscripcion: { fondoId } },
      select: {
        suscripcionId: true,
        fecha: true,
        monto: true,
        moneda: true,
      },
    }),
    prisma.abono.findMany({
      where: { suscripcion: { fondoId } },
      orderBy: [{ fechaProgramada: "desc" }, { id: "asc" }],
      select: {
        id: true,
        fechaProgramada: true,
        fechaPagada: true,
        tipo: true,
        estado: true,
        monto: true,
        moneda: true,
        suscripcion: {
          select: {
            participe: {
              select: {
                nombre: true,
                documentoEnmascarado: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const aportesPorSuscripcion = new Map<
    string,
    { fecha: Date; monto: Prisma.Decimal; moneda: "PEN" | "USD" }[]
  >();
  for (const aporte of aportesFondo) {
    const lista = aportesPorSuscripcion.get(aporte.suscripcionId) ?? [];
    lista.push({ fecha: aporte.fecha, monto: aporte.monto, moneda: aporte.moneda });
    aportesPorSuscripcion.set(aporte.suscripcionId, lista);
  }

  const suscripcionesCalculadas = detalle.suscripciones.map((suscripcion) => {
    const aportesSus = aportesPorSuscripcion.get(suscripcion.id) ?? [];
    const aportado = calcularAportado(aportesSus, suscripcion.moneda);
    const valorActual = detalle.ultimoValorCuota
      ? valorActualSuscripcion(
          suscripcion.cuotas,
          detalle.ultimoValorCuota.valor,
          suscripcion.moneda,
        )
      : { monto: CERO.toDecimalPlaces(2, MODO_REDONDEO), moneda: suscripcion.moneda };

    return {
      suscripcion,
      aportado,
      valorActual,
    };
  });

  const totalComprometido = suscripcionesCalculadas.reduce(
    (acc, item) => acc.add(item.suscripcion.montoComprometido),
    CERO,
  );
  const totalAportado = suscripcionesCalculadas.reduce(
    (acc, item) => acc.add(item.aportado.monto),
    CERO,
  );
  const totalValorActual = suscripcionesCalculadas.reduce(
    (acc, item) => acc.add(item.valorActual.monto),
    CERO,
  );

  const suscripcionesSerializadas = suscripcionesCalculadas.map(
    ({ suscripcion, aportado, valorActual }) => ({
      id: suscripcion.id,
      fechaIso: suscripcion.fecha.toISOString(),
      moneda: suscripcion.moneda,
      montoComprometido: suscripcion.montoComprometido.toFixed(2),
      aportado: aportado.monto.toFixed(2),
      valorActual: valorActual.monto.toFixed(2),
      cuotas: suscripcion.cuotas.toFixed(8),
      participeNombre: suscripcion.participe.nombre,
      participeTipoPersona: suscripcion.participe.tipoPersona,
      participeDocumento: suscripcion.participe.documentoEnmascarado,
      participeCorreo: suscripcion.participe.correo,
      cantidadAportes: suscripcion.cantidadAportes,
      cantidadAbonos: suscripcion.cantidadAbonos,
    }),
  );

  const baseValorCuota = detalle.valoresCuota[0]?.valor ?? null;
  let minVc: Prisma.Decimal | null = null;
  let maxVc: Prisma.Decimal | null = null;
  for (const vc of detalle.valoresCuota) {
    if (!minVc || vc.valor.lt(minVc)) minVc = vc.valor;
    if (!maxVc || vc.valor.gt(maxVc)) maxVc = vc.valor;
  }
  const rangoVc = minVc && maxVc ? maxVc.sub(minVc) : CERO;

  const valoresCuotaSerializados = detalle.valoresCuota.map((vc, index) => {
    const anterior = index > 0 ? detalle.valoresCuota[index - 1]?.valor : null;
    const variacionMensualPct =
      anterior && anterior.gt(CERO)
        ? vc.valor
            .sub(anterior)
            .mul(CIEN)
            .div(anterior)
            .toDecimalPlaces(2, MODO_REDONDEO)
            .toFixed(2)
        : null;
    const variacionAcumuladaPct =
      baseValorCuota && baseValorCuota.gt(CERO)
        ? vc.valor
            .sub(baseValorCuota)
            .mul(CIEN)
            .div(baseValorCuota)
            .toDecimalPlaces(2, MODO_REDONDEO)
            .toFixed(2)
        : "0.00";

    const alturaNormalizada =
      minVc && rangoVc.gt(CERO)
        ? vc.valor
            .sub(minVc)
            .div(rangoVc)
            .mul(new Prisma.Decimal(72))
            .add(new Prisma.Decimal(28))
            .toDecimalPlaces(0, MODO_REDONDEO)
            .toNumber()
        : 60;

    return {
      id: vc.id,
      fechaIso: vc.fecha.toISOString(),
      moneda: vc.moneda,
      valor: vc.valor.toFixed(8),
      variacionMensualPct,
      variacionAcumuladaPct,
      alturaBarraPct: alturaNormalizada,
    };
  });

  const abonosPagados = abonosFondo.filter((abono) => abono.estado === "PAGADO");
  const abonosProgramados = abonosFondo.filter((abono) => abono.estado === "PROGRAMADO");
  const abonosAnulados = abonosFondo.filter((abono) => abono.estado === "ANULADO");

  const pagadosCantidad = abonosPagados.length;
  const pagadosMonto = abonosPagados.reduce((acc, abono) => acc.add(abono.monto), CERO);
  const programadosCantidad = abonosProgramados.length;
  const programadosMonto = abonosProgramados.reduce((acc, abono) => acc.add(abono.monto), CERO);
  const anuladosCantidad = abonosAnulados.length;
  const anuladosMonto = abonosAnulados.reduce((acc, abono) => acc.add(abono.monto), CERO);

  const abonosSerializados = abonosFondo.map((abono) => ({
    id: abono.id,
    fechaProgramadaIso: abono.fechaProgramada.toISOString(),
    fechaPagadaIso: abono.fechaPagada ? abono.fechaPagada.toISOString() : null,
    participeNombre: abono.suscripcion.participe.nombre,
    participeDocumento: abono.suscripcion.participe.documentoEnmascarado,
    tipo: abono.tipo,
    estado: abono.estado,
    monto: abono.monto.toFixed(2),
    moneda: abono.moneda,
  }));

  const movimientosPlanos = movimientosPorCuenta.flat().sort((a, b) => {
    const diffFecha = b.fecha.getTime() - a.fecha.getTime();
    if (diffFecha !== 0) return diffFecha;
    return a.id.localeCompare(b.id);
  });

  const conciliadosCount = movimientosPlanos.filter((movimiento) => movimiento.conciliado).length;
  const pendientesCount = movimientosPlanos.length - conciliadosCount;

  const movimientosSerializados = movimientosPlanos.map((movimiento) => {
    const vinculo = movimiento.aporte
      ? "Aporte"
      : movimiento.abono
        ? `Abono · ${ETIQUETA_TIPO_ABONO[movimiento.abono.tipo]}`
        : "Sin conciliar";

    return {
      id: movimiento.id,
      fechaIso: movimiento.fecha.toISOString(),
      descripcion: movimiento.descripcion,
      monto: movimiento.monto.toFixed(2),
      esPositivo: movimiento.monto.gt(CERO),
      moneda: movimiento.moneda,
      conciliado: movimiento.conciliado,
      vinculo,
      cuentaEtiqueta: movimiento.cuenta.numeroEnmascarado,
    };
  });

  const vistaSerializada: FondoVistaSerializada = {
    id: detalle.id,
    codigo: detalle.codigo,
    nombre: detalle.nombre,
    moneda: detalle.moneda,
    tasaObjetivo: detalle.tasaObjetivo.toFixed(2),
    plazoMeses: detalle.plazoMeses,
    patrimonioActual: detalle.patrimonioActual.monto.toFixed(2),
    cuotasTotales: detalle.cuotasTotales.toFixed(8),
    cantidadParticipes: detalle.cantidadParticipes,
    cantidadOperaciones: detalle.cantidadOperaciones,
    ultimoValorCuota: detalle.ultimoValorCuota
      ? {
          fechaIso: detalle.ultimoValorCuota.fecha.toISOString(),
          valor: detalle.ultimoValorCuota.valor.toFixed(8),
          moneda: detalle.ultimoValorCuota.moneda,
        }
      : null,
    cuentasBancarias: detalle.cuentasBancarias,
    operaciones: detalle.operaciones.map((op) => ({
      id: op.id,
      nombre: op.nombre,
      tipo: op.tipo,
      monto: op.monto.toFixed(2),
      moneda: op.moneda,
      estado: op.estado,
    })),
    suscripciones: suscripcionesSerializadas,
    totalesParticipes: {
      comprometido: totalComprometido.toFixed(2),
      aportado: totalAportado.toFixed(2),
      valorActual: totalValorActual.toFixed(2),
    },
    valoresCuota: valoresCuotaSerializados,
    abonos: abonosSerializados,
    resumenAbonos: {
      pagadosCantidad,
      pagadosMonto: pagadosMonto.toFixed(2),
      programadosCantidad,
      programadosMonto: programadosMonto.toFixed(2),
      anuladosCantidad,
      anuladosMonto: anuladosMonto.toFixed(2),
    },
    movimientos: movimientosSerializados,
    resumenMovimientos: {
      total: movimientosSerializados.length,
      conciliados: conciliadosCount,
      pendientes: pendientesCount,
    },
  };

  const fichaPublicaInicial = puede(usuario, "fondo:administrar", fondoId)
    ? await obtenerFichaPublicaBackoffice(usuario, fondoId)
    : null;

  return (
    <div className="lb-bo-stack">
      <nav aria-label="Ruta de navegación" className="lb-bo-breadcrumb">
        <Link href="/backoffice" className="lb-bo-breadcrumb-link">
          Todos los fondos
        </Link>
        <span aria-hidden="true">/</span>
        <span>{detalle.nombre}</span>
      </nav>

      <LbSectionHeader
        eyebrow={detalle.codigo}
        title={detalle.nombre}
        description={`${ETIQUETA_TIPO_RENTA[detalle.tipoRenta]} · ${ETIQUETA_MONEDA[detalle.moneda]} · Plazo ${detalle.plazoMeses} meses · Rentabilidad objetivo ${formatearPorcentaje(detalle.tasaObjetivo.toFixed(2))} anual · Inicio ${formatearFechaCorta(detalle.fechaInicio.toISOString())}`}
        actions={
          <LbBadge variant={VARIANTE_ESTADO_FONDO[detalle.estado]}>
            {ETIQUETA_ESTADO_FONDO[detalle.estado]}
          </LbBadge>
        }
      />

      <FondoTabsView fondo={vistaSerializada} fichaPublicaInicial={fichaPublicaInicial} />
    </div>
  );
}
