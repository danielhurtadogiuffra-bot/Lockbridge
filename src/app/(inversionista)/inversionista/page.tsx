import { Prisma } from "@prisma/client";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  LbDonutChart,
  LbMonthlyLineChart,
  type DonutSegmento,
  type PuntoLineaMensual,
} from "@/components/graficos";
import {
  LbKpiCard,
  etiquetaEstadoFondo,
  etiquetaTipoRenta,
  formatearFechaCorta,
  formatearFechaDiaMes,
  formatearMesAnioCorto,
  formatearMonto,
  formatearMontoCorto,
  formatearNumeroDecimal,
  formatearPorcentaje,
  formatearTasaObjetivo,
  nombreMoneda,
  simboloMoneda,
} from "@/components/inversionista";
import { puede } from "@/lib/acceso";
import { filtrarFondosSuscritos, inversionistaPuedeVerFondo } from "@/lib/acceso/inversionista";
import type { MonedaCodigo } from "@/lib/fondos";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { obtenerCarteraParticipe, prisma } from "@/server/fondos";
import { CarteraPosiciones, type PosicionFilaVM } from "./cartera-posiciones";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Mi cartera",
  description: "Resumen consolidado de la cartera, distribución por fondo y evolución mensual.",
};

const TIPO_CAMBIO_REFERENCIAL = new Prisma.Decimal("3.38");
const FECHA_REFERENCIA_ABONOS = new Date("2026-12-01T00:00:00.000Z");
const CERO = new Prisma.Decimal(0);
const CIEN = new Prisma.Decimal(100);
const MIL = new Prisma.Decimal(1000);

function AccesosProximamente() {
  return (
    <section className="lb-inv-shortcuts" aria-labelledby="lb-inv-accesos-titulo">
      <h2 id="lb-inv-accesos-titulo" className="lb-inv-section-title">
        Más servicios del portal
      </h2>
      <div className="lb-inv-shortcuts-grid">
        <article className="lb-inv-shortcut-card">
          <div className="lb-inv-shortcut-head">
            <h3 className="lb-inv-shortcut-title">Nuevas inversiones</h3>
            <span className="lb-inv-shortcut-pill">Próximamente</span>
          </div>
          <p className="lb-inv-shortcut-desc">
            Catálogo de fondos abiertos según tu perfil, con detalle de operaciones, garantías y
            cronograma estimado.
          </p>
        </article>

        <article className="lb-inv-shortcut-card">
          <div className="lb-inv-shortcut-head">
            <h3 className="lb-inv-shortcut-title">Mis datos</h3>
            <span className="lb-inv-shortcut-pill">Próximamente</span>
          </div>
          <p className="lb-inv-shortcut-desc">
            Actualización anual de datos personales, cuenta bancaria para abonos, perfil de
            inversionista y preferencias de correo.
          </p>
        </article>
      </div>
    </section>
  );
}

export default async function MiCarteraPage() {
  const usuario = await obtenerUsuarioActual();

  if (!usuario) {
    redirect("/ingresar?destino=/inversionista");
  }

  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const participe = await prisma.participe.findFirst({
    where: {
      OR: [{ usuarioId: usuario.id }, ...(usuario.email ? [{ correo: usuario.email }] : [])],
    },
    select: {
      id: true,
      nombre: true,
    },
  });

  if (!participe) {
    const saludo = usuario.nombre?.trim() || usuario.email || "inversionista";
    return (
      <>
        <header className="lb-inv-page-header">
          <div>
            <span className="lb-inv-greeting">Hola, {saludo}</span>
            <h1 className="lb-inv-title">Mi cartera</h1>
          </div>
        </header>

        <section className="lb-inv-empty-state">
          <p>Aún no tienes inversiones. Revisa los fondos abiertos en Nuevas inversiones.</p>
          <p>
            Si ya cuentas con suscripciones registradas con Lockbridge, comunícate con nuestro
            equipo para vincular tu ficha de partícipe.
          </p>
        </section>

        <AccesosProximamente />
      </>
    );
  }

  const suscripcionesResumen = await prisma.suscripcion.findMany({
    where: { participeId: participe.id },
    select: {
      fondoId: true,
      moneda: true,
    },
  });

  if (suscripcionesResumen.length === 0) {
    return (
      <>
        <header className="lb-inv-page-header">
          <div>
            <span className="lb-inv-greeting">Hola, {participe.nombre}</span>
            <h1 className="lb-inv-title">Mi cartera</h1>
          </div>
        </header>

        <section className="lb-inv-empty-state">
          <p>Aún no tienes inversiones. Revisa los fondos abiertos en Nuevas inversiones.</p>
        </section>

        <AccesosProximamente />
      </>
    );
  }

  const monedasUnicas = new Set<MonedaCodigo>(
    suscripcionesResumen.map((suscripcion) => suscripcion.moneda),
  );
  const esMultimoneda = monedasUnicas.size > 1;
  const monedaBase: MonedaCodigo = esMultimoneda
    ? "USD"
    : (suscripcionesResumen[0]?.moneda ?? "USD");
  const tipoCambioUsdPen = esMultimoneda ? TIPO_CAMBIO_REFERENCIAL : undefined;

  const cartera = await obtenerCarteraParticipe(participe.id, {
    monedaBase,
    tipoCambioUsdPen,
    fechaReferencia: FECHA_REFERENCIA_ABONOS,
  });

  if (!cartera || !cartera.consolidado) {
    return (
      <>
        <header className="lb-inv-page-header">
          <div>
            <span className="lb-inv-greeting">Hola, {participe.nombre}</span>
            <h1 className="lb-inv-title">Mi cartera</h1>
          </div>
        </header>

        <section className="lb-inv-empty-state">
          <p>Aún no tienes inversiones. Revisa los fondos abiertos en Nuevas inversiones.</p>
        </section>

        <AccesosProximamente />
      </>
    );
  }

  const fondosSuscritosIds = new Set(
    suscripcionesResumen.map((suscripcion) => suscripcion.fondoId),
  );
  const posicionesVisibles = cartera.posiciones.filter((posicion) =>
    inversionistaPuedeVerFondo(usuario, posicion.fondo.id, fondosSuscritosIds),
  );
  const fondosPermitidos = filtrarFondosSuscritos(
    posicionesVisibles.map((posicion) => ({ id: posicion.fondo.id })),
    fondosSuscritosIds,
  );
  const cantidadFondos = fondosPermitidos.length;

  const { consolidado, proximoAbonoGlobal } = cartera;

  const fechaCorte = posicionesVisibles.reduce<Date | null>((masReciente, posicion) => {
    const fechaVc = posicion.ultimoValorCuota?.fecha ?? null;
    if (!fechaVc) return masReciente;
    if (!masReciente || fechaVc.getTime() > masReciente.getTime()) {
      return fechaVc;
    }
    return masReciente;
  }, null);

  const diferenciaSobreAportado = consolidado.valorActualTotal.monto.sub(
    consolidado.aportadoTotal.monto,
  );
  const variacionPct = consolidado.aportadoTotal.monto.gt(CERO)
    ? diferenciaSobreAportado.mul(CIEN).div(consolidado.aportadoTotal.monto)
    : CERO;

  const utilidadGenerada = consolidado.utilidadCobradaTotal.monto.add(
    consolidado.utilidadDevengadaTotal.monto,
  );

  const detalleUtilidad = [
    `${formatearMonto(consolidado.utilidadCobradaTotal.monto, monedaBase)} cobrada + ${formatearMonto(consolidado.utilidadDevengadaTotal.monto, monedaBase)} devengada`,
    consolidado.capitalDevueltoTotal.monto.gt(CERO)
      ? `Capital devuelto: ${formatearMonto(consolidado.capitalDevueltoTotal.monto, monedaBase)}`
      : null,
  ]
    .filter((parte): parte is string => Boolean(parte))
    .join(" · ");

  const segmentosPorFondo: DonutSegmento[] = consolidado.composicionPorFondo
    .filter((item) => inversionistaPuedeVerFondo(usuario, item.fondoId, fondosSuscritosIds))
    .map((item) => ({
      id: item.fondoId,
      etiqueta: item.fondoNombre,
      valorNumerico: Number(item.valor.toFixed(2)),
      valorTexto: formatearMonto(item.valor, item.moneda),
      porcentajeTexto: formatearPorcentaje(item.porcentaje, { decimales: 1 }),
    }));

  const segmentosPorTipoRenta: DonutSegmento[] = consolidado.composicionPorTipoRenta.map(
    (item) => ({
      id: item.tipoRenta,
      etiqueta: etiquetaTipoRenta(item.tipoRenta),
      valorNumerico: Number(item.valor.toFixed(2)),
      valorTexto: formatearMonto(item.valor, item.moneda),
      porcentajeTexto: formatearPorcentaje(item.porcentaje, { decimales: 1 }),
    }),
  );

  const filasPosiciones: PosicionFilaVM[] = posicionesVisibles.map((posicion) => ({
    suscripcionId: posicion.suscripcionId,
    fondoId: posicion.fondo.id,
    fondoCodigo: posicion.fondo.codigo,
    fondoNombre: posicion.fondo.nombre,
    moneda: posicion.fondo.moneda,
    tipoRentaEtiqueta: etiquetaTipoRenta(posicion.fondo.tipoRenta),
    aporteTexto: formatearMonto(posicion.aportado.monto, posicion.aportado.moneda),
    valorActualTexto: formatearMonto(posicion.valorActual.monto, posicion.valorActual.moneda),
    tasaTexto: formatearTasaObjetivo(posicion.fondo.tasaObjetivo, posicion.fondo.tipoRenta),
    cuotasTexto: formatearNumeroDecimal(posicion.cuotas, 2),
    estado: posicion.fondo.estado,
    estadoEtiqueta: etiquetaEstadoFondo(posicion.fondo.estado),
  }));

  const puntosLinea: PuntoLineaMensual[] = consolidado.serieMensual.map((punto) => ({
    etiquetaMes: formatearMesAnioCorto(punto.fecha),
    fechaIso: punto.fecha.toISOString().slice(0, 10),
    valorCarteraMiles: Number(punto.valorCartera.div(MIL).toFixed(2)),
    valorCarteraTexto: formatearMonto(punto.valorCartera, punto.moneda),
    aportadoMiles: Number(punto.aportadoAcumulado.div(MIL).toFixed(2)),
    aportadoTexto: formatearMonto(punto.aportadoAcumulado, punto.moneda),
  }));

  const totalCorto = formatearMontoCorto(consolidado.valorActualTotal.monto, monedaBase);

  return (
    <>
      <header className="lb-inv-page-header">
        <div>
          <span className="lb-inv-greeting">Hola, {cartera.participe.nombre}</span>
          <h1 className="lb-inv-title">Mi cartera</h1>
        </div>

        <div className="lb-inv-meta">
          <span>
            {fechaCorte ? `Datos al ${formatearFechaCorta(fechaCorte)}` : "Sin fecha de corte"} ·
            Moneda base: {nombreMoneda(monedaBase)}
          </span>
          {esMultimoneda && (
            <span className="lb-inv-meta-fx">
              Tipo de cambio referencial usado: 1 USD = S/ {TIPO_CAMBIO_REFERENCIAL.toFixed(2)}
            </span>
          )}
        </div>
      </header>

      <section className="lb-inv-kpi-grid" aria-label="Indicadores principales de tu cartera">
        <LbKpiCard
          etiqueta="Valor de la cartera"
          valor={formatearMonto(consolidado.valorActualTotal.monto, monedaBase)}
          detalle={`${formatearPorcentaje(variacionPct, { decimales: 1, mostrarSigno: true })} sobre lo aportado`}
          tonoDetalle={variacionPct.gte(CERO) ? "positivo" : "neutral"}
        />

        <LbKpiCard
          etiqueta="Aportado"
          valor={formatearMonto(consolidado.aportadoTotal.monto, monedaBase)}
          detalle={`${cantidadFondos} ${cantidadFondos === 1 ? "fondo" : "fondos"}`}
        />

        <LbKpiCard
          etiqueta="Utilidad generada"
          valor={formatearMonto(utilidadGenerada, monedaBase)}
          detalle={detalleUtilidad}
          tonoValor={utilidadGenerada.gte(CERO) ? "positivo" : "neutral"}
        />

        <LbKpiCard
          etiqueta="Próximo pago"
          valor={
            proximoAbonoGlobal
              ? formatearFechaDiaMes(proximoAbonoGlobal.fechaProgramada)
              : "Sin pagos"
          }
          detalle={
            proximoAbonoGlobal
              ? `${formatearMonto(proximoAbonoGlobal.monto, proximoAbonoGlobal.moneda)} · ${proximoAbonoGlobal.fondoNombre}`
              : "No hay abonos programados"
          }
        />
      </section>

      <section className="lb-inv-panel" aria-label="Composición de la cartera">
        <div className="lb-inv-donuts-grid">
          <LbDonutChart
            titulo="Distribución por fondo"
            centroLabel="Total"
            centroValor={totalCorto}
            segmentos={segmentosPorFondo}
            ariaResumen={`Cartera total consolidada en ${nombreMoneda(monedaBase)}: ${formatearMonto(consolidado.valorActualTotal.monto, monedaBase)}`}
          />

          <LbDonutChart
            titulo="Renta fija y renta variable"
            centroLabel="Total"
            centroValor={totalCorto}
            segmentos={segmentosPorTipoRenta}
            paleta={["var(--color-chart-2)", "var(--color-chart-4)"]}
            ariaResumen={`Distribución por tipo de renta en ${nombreMoneda(monedaBase)}`}
          />
        </div>
      </section>

      <CarteraPosiciones posiciones={filasPosiciones} />

      <section className="lb-inv-panel" aria-label="Evolución mensual de la cartera">
        <LbMonthlyLineChart
          titulo="Valor de la cartera por mes"
          subtituloUnidad={`${simboloMoneda(monedaBase)} miles`}
          puntos={puntosLinea}
        />
      </section>

      <AccesosProximamente />

      <p className="lb-inv-footnote">
        Las rentabilidades pasadas no garantizan resultados futuros. Los aportes y abonos se
        realizan exclusivamente mediante las cuentas bancarias de cada fondo; esta plataforma no
        recibe ni custodia dinero.
      </p>
    </>
  );
}
