import Image from "next/image";
import type { CSSProperties } from "react";
import {
  etiquetaEstadoAbono,
  etiquetaEstadoOperacion,
  etiquetaEstadoReporte,
  etiquetaTipoOperacion,
  etiquetaTipoRenta,
  formatearFechaDocumento,
  formatearFechaInterfaz,
  formatearMesLargo,
  formatearMoneda,
  formatearMonedaCompacta,
  formatearNumero,
  formatearPorcentaje,
  type DatosOneSheetVista,
} from "../../lib/onesheet";
import { calcularGeometriaBarras, calcularGeometriaTorta, TOKENS_COLOR_GRAFICO } from "./graficos";

export interface OneSheetViewProps {
  datos: DatosOneSheetVista;
  mostrarBloqueInversion?: boolean;
}

const ALTURAS_TRAMA_PIE = [
  "lb-os-growth-bar-a",
  "lb-os-growth-bar-b",
  "lb-os-growth-bar-c",
  "lb-os-growth-bar-d",
  "lb-os-growth-bar-b",
  "lb-os-growth-bar-a",
  "lb-os-growth-bar-d",
  "lb-os-growth-bar-c",
  "lb-os-growth-bar-a",
  "lb-os-growth-bar-b",
  "lb-os-growth-bar-d",
  "lb-os-growth-bar-c",
] as const;

export function OneSheetView({ datos, mostrarBloqueInversion = false }: OneSheetViewProps) {
  const { fondo, editables, automaticos, miInversion } = datos;
  const mesLargo = formatearMesLargo(datos.mes);
  const barras = calcularGeometriaBarras(editables.barras);
  const slices = calcularGeometriaTorta(automaticos.composicionPorOperacion);
  const totalOperacionesCompacto = formatearMonedaCompacta(
    automaticos.montoOperacionesTotal.monto,
    automaticos.montoOperacionesTotal.moneda,
  );

  const ltvTexto =
    editables.ltvPorcentaje === null
      ? "No aplica"
      : formatearPorcentaje(editables.ltvPorcentaje, 1);

  const valorCuotaTexto = automaticos.valorCuotaMes
    ? formatearMoneda(automaticos.valorCuotaMes, automaticos.moneda, 4)
    : "Sin registro";

  const variacionTexto =
    automaticos.variacionMensualPorcentaje !== null
      ? formatearPorcentaje(automaticos.variacionMensualPorcentaje, 2, true)
      : "—";

  const rendimientoAcumTexto =
    automaticos.rendimientoAcumuladoPorcentaje !== null
      ? formatearPorcentaje(automaticos.rendimientoAcumuladoPorcentaje, 2, true)
      : "—";

  const fechaCorteTexto = automaticos.fechaCorte
    ? formatearFechaDocumento(automaticos.fechaCorte)
    : "sin fecha de corte registrada";

  return (
    <div className="lb-os-view-root">
      <article className="lb-os-sheet" aria-label={`One Sheet de ${fondo.nombre}, ${mesLargo}`}>
        <header className="lb-os-sheet-header">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={154}
            height={34}
            className="lb-os-sheet-logo"
          />
          <div className="lb-os-sheet-header-meta">
            <span className="lb-os-sheet-kicker">One Sheet mensual · {mesLargo}</span>
            <h2 className="lb-os-sheet-fund-title">{fondo.nombre}</h2>
            <span className="lb-os-sheet-subtitle">
              {fondo.codigo} · {etiquetaTipoRenta(fondo.tipoRenta)} · Moneda {fondo.moneda} ·{" "}
              {etiquetaEstadoReporte(datos.estado)}
            </span>
          </div>
        </header>

        <div className="lb-os-sheet-body">
          <div className="lb-os-top-grid">
            <section className="lb-os-section" aria-labelledby="os-resumen-titulo">
              <div className="lb-os-section-head">
                <h3 id="os-resumen-titulo" className="lb-os-section-title">
                  Resumen ejecutivo
                </h3>
                <span className="lb-os-section-meta">Corte: {fechaCorteTexto}</span>
              </div>
              <p className="lb-os-summary-text">{datos.resumenEjecutivo}</p>
              <div className="lb-os-fund-meta-strip">
                <div className="lb-os-mini-kpi">
                  <span className="lb-os-mini-kpi-label">Patrimonio del fondo</span>
                  <span className="lb-os-mini-kpi-value">
                    {formatearMoneda(automaticos.patrimonioTotal.monto, automaticos.moneda)}
                  </span>
                </div>
                <div className="lb-os-mini-kpi">
                  <span className="lb-os-mini-kpi-label">Valor cuota</span>
                  <span className="lb-os-mini-kpi-value">{valorCuotaTexto}</span>
                </div>
                <div className="lb-os-mini-kpi">
                  <span className="lb-os-mini-kpi-label">Rentabilidad objetivo</span>
                  <span className="lb-os-mini-kpi-value">
                    {formatearPorcentaje(fondo.tasaObjetivo, 2)} anual
                  </span>
                </div>
              </div>
            </section>

            <section className="lb-os-section" aria-labelledby="os-grafico-titulo">
              <div className="lb-os-chart-box">
                <h3 id="os-grafico-titulo" className="lb-os-chart-title">
                  {editables.tituloGrafico}
                </h3>
                <div className="lb-os-chart-legend">
                  <span className="lb-os-legend-item">
                    <span className="lb-os-legend-swatch lb-os-legend-swatch--mensual" />
                    Mensual
                  </span>
                  <span className="lb-os-legend-item">
                    <span className="lb-os-legend-swatch lb-os-legend-swatch--acum" />
                    Acumulado
                  </span>
                </div>
                <div className="lb-os-bars-wrap">
                  <div className="lb-os-bars-stage">
                    {barras.map((barra, idx) => (
                      <div key={`${barra.mes}-${idx}`} className="lb-os-bar-col">
                        <span
                          className="lb-os-bar-acc-pill"
                          title={`Acumulado ${barra.mes}: ${barra.acumuladoTexto}`}
                        >
                          {barra.acumuladoTexto}
                        </span>
                        <div className="lb-os-bar-track">
                          <span className="lb-os-bar-value">{barra.mensualTexto}</span>
                          <div
                            className="lb-os-bar-rect"
                            style={{ height: `${barra.alturaPct}%` }}
                            role="img"
                            aria-label={`${barra.mes}: mensual ${barra.mensualTexto}, acumulado ${barra.acumuladoTexto}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="lb-os-bars-labels">
                    {barras.map((barra, idx) => (
                      <span key={`${barra.mes}-lbl-${idx}`} className="lb-os-bar-label">
                        {barra.mes}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="lb-os-mid-grid">
            <section className="lb-os-section" aria-labelledby="os-ejecucion-titulo">
              <div className="lb-os-section-head">
                <h3 id="os-ejecucion-titulo" className="lb-os-section-title">
                  {editables.tituloTabla}
                </h3>
                <span className="lb-os-section-meta">Detalle informado del periodo</span>
              </div>
              <div className="lb-os-table-wrap">
                <table className="lb-os-table lb-os-table--execution">
                  <thead>
                    <tr>
                      {editables.columnasTabla.map((col, idx) => (
                        <th key={`${col}-${idx}`}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {editables.filasEjecucion.map((fila, rIdx) => {
                      const esTotal = (fila[0] ?? "").trim().toLowerCase() === "total";
                      return (
                        <tr
                          key={`fila-${rIdx}`}
                          className={esTotal ? "lb-os-table-row--total" : undefined}
                        >
                          {fila.map((celda, cIdx) => (
                            <td key={`celda-${rIdx}-${cIdx}`}>{celda}</td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lb-os-section" aria-labelledby="os-avance-titulo">
              <div className="lb-os-section-head">
                <h3 id="os-avance-titulo" className="lb-os-section-title">
                  {editables.tituloAvance}
                </h3>
                <span className="lb-os-section-meta">
                  Avance al cierre de {mesLargo.toLowerCase()}
                </span>
              </div>
              <div className="lb-os-gauges-grid">
                {editables.indicadoresAvance.map((gauge, idx) => {
                  const clamped = Math.max(0, Math.min(100, gauge.porcentaje));
                  const estiloAnillo = { "--lb-gauge-pct": clamped } as CSSProperties;
                  return (
                    <div key={`${gauge.etiqueta}-${idx}`} className="lb-os-gauge-card">
                      <span className="lb-os-gauge-label">{gauge.etiqueta}</span>
                      <div
                        className="lb-os-gauge-window"
                        role="img"
                        aria-label={`${gauge.etiqueta} ${clamped} %`}
                      >
                        <div className="lb-os-gauge-ring" style={estiloAnillo}>
                          <div className="lb-os-gauge-hole" />
                        </div>
                        <span className="lb-os-gauge-value">{formatearPorcentaje(clamped, 0)}</span>
                      </div>
                      <span className="lb-os-gauge-sub">{gauge.subtitulo}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="lb-os-bottom-grid">
            <section className="lb-os-section" aria-labelledby="os-indicadores-titulo">
              <div className="lb-os-section-head">
                <h3 id="os-indicadores-titulo" className="lb-os-section-title">
                  Indicadores de rentabilidad y operación
                </h3>
                <span className="lb-os-section-meta">
                  Cálculo automático en {automaticos.moneda} · corte {fechaCorteTexto}
                </span>
              </div>
              <div className="lb-os-table-wrap">
                <table className="lb-os-table">
                  <thead>
                    <tr>
                      <th>Indicador</th>
                      <th className="lb-os-cell-right">Valor</th>
                      <th>Base y referencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="lb-os-cell-strong">Valor cuota del mes</td>
                      <td className="lb-os-cell-right">{valorCuotaTexto}</td>
                      <td>
                        Moneda {automaticos.moneda} · cierre {mesLargo.toLowerCase()}
                      </td>
                    </tr>
                    <tr>
                      <td className="lb-os-cell-strong">Variación mensual del valor cuota</td>
                      <td className="lb-os-cell-right">{variacionTexto}</td>
                      <td>Respecto al cierre anterior registrado</td>
                    </tr>
                    <tr>
                      <td className="lb-os-cell-strong">Rendimiento acumulado histórico</td>
                      <td className="lb-os-cell-right">{rendimientoAcumTexto}</td>
                      <td>Desde el primer valor cuota registrado del fondo</td>
                    </tr>
                    <tr>
                      <td className="lb-os-cell-strong">Patrimonio total</td>
                      <td className="lb-os-cell-right">
                        {formatearMoneda(automaticos.patrimonioTotal.monto, automaticos.moneda)}
                      </td>
                      <td>
                        {formatearNumero(automaticos.cuotasVigentes, 2)} cuotas vigentes ·{" "}
                        {automaticos.numeroParticipes} partícipes
                      </td>
                    </tr>
                    <tr>
                      <td className="lb-os-cell-strong">Abonos pagados en el mes</td>
                      <td className="lb-os-cell-right">
                        {formatearMoneda(automaticos.abonosPagadosMes.monto, automaticos.moneda)}
                      </td>
                      <td>
                        {automaticos.cantidadAbonosPagadosMes} abonos pagados en{" "}
                        {mesLargo.toLowerCase()}
                      </td>
                    </tr>
                    <tr>
                      <td className="lb-os-cell-strong">Abonos programados en el mes</td>
                      <td className="lb-os-cell-right">
                        {formatearMoneda(
                          automaticos.abonosProgramadosMes.monto,
                          automaticos.moneda,
                        )}
                      </td>
                      <td>
                        {automaticos.cantidadAbonosProgramadosMes} abonos programados en{" "}
                        {mesLargo.toLowerCase()}
                      </td>
                    </tr>
                    <tr>
                      <td className="lb-os-cell-strong">LTV de garantías</td>
                      <td className="lb-os-cell-right">{ltvTexto}</td>
                      <td>Relación deuda sobre tasación de respaldo</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lb-os-section" aria-labelledby="os-composicion-titulo">
              <div className="lb-os-section-head">
                <h3 id="os-composicion-titulo" className="lb-os-section-title">
                  Composición del fondo por operación
                </h3>
                <span className="lb-os-section-meta">
                  Cartera{" "}
                  {formatearMoneda(
                    automaticos.montoOperacionesTotal.monto,
                    automaticos.montoOperacionesTotal.moneda,
                  )}
                </span>
              </div>

              {slices.length > 0 ? (
                <div className="lb-os-pie-layout">
                  <svg
                    viewBox="0 0 800 310"
                    role="img"
                    aria-label="Composición del fondo por operación"
                    className="lb-os-pie-svg"
                  >
                    {slices.map((slice) => (
                      <path
                        key={slice.operacionId}
                        d={slice.d}
                        fill={slice.fill}
                        className="lb-os-pie-slice"
                      >
                        <title>
                          {slice.nombre}: {slice.subtitulo}
                        </title>
                      </path>
                    ))}
                    <circle cx="400" cy="155" r="54" className="lb-os-pie-hole" />
                    <text x="400" y="149" textAnchor="middle" className="lb-os-pie-center-sub">
                      {slices.length} {slices.length === 1 ? "operación" : "operaciones"}
                    </text>
                    <text x="400" y="169" textAnchor="middle" className="lb-os-pie-center-val">
                      {totalOperacionesCompacto}
                    </text>
                    {slices.map((slice) => (
                      <g key={`${slice.operacionId}-lbl`}>
                        <polyline points={slice.polylinePoints} className="lb-os-pie-leader" />
                        <text
                          x={slice.tx}
                          y={slice.ty}
                          textAnchor={slice.anchor}
                          className="lb-os-pie-label"
                        >
                          {slice.nombreCorto}
                        </text>
                        <text
                          x={slice.tx}
                          y={slice.ty2}
                          textAnchor={slice.anchor}
                          className="lb-os-pie-sublabel"
                        >
                          {slice.subtitulo}
                        </text>
                      </g>
                    ))}
                  </svg>

                  <div className="lb-os-table-wrap">
                    <table className="lb-os-table">
                      <thead>
                        <tr>
                          <th>Operación</th>
                          <th>Tipo</th>
                          <th>Estado</th>
                          <th className="lb-os-cell-right">Monto</th>
                          <th className="lb-os-cell-right">Participación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {automaticos.composicionPorOperacion.map((op, idx) => (
                          <tr key={op.operacionId}>
                            <td className="lb-os-cell-strong">
                              <span
                                className="lb-os-swatch-dot"
                                style={{
                                  background:
                                    TOKENS_COLOR_GRAFICO[idx % TOKENS_COLOR_GRAFICO.length],
                                }}
                              />
                              {op.nombre}
                            </td>
                            <td>{etiquetaTipoOperacion(op.tipo)}</td>
                            <td>{etiquetaEstadoOperacion(op.estado)}</td>
                            <td className="lb-os-cell-right">
                              {formatearMoneda(op.monto, op.moneda)}
                            </td>
                            <td className="lb-os-cell-right">
                              {formatearPorcentaje(op.porcentaje, 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="lb-os-summary-text">
                  Este fondo aún no registra operaciones con monto asignado en este periodo.
                </p>
              )}
            </section>
          </div>

          <div className="lb-os-summary-strip">
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Rentabilidad acumulada</span>
              <span className="lb-os-mini-kpi-value">{rendimientoAcumTexto}</span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Rentabilidad objetivo</span>
              <span className="lb-os-mini-kpi-value">
                {formatearPorcentaje(fondo.tasaObjetivo, 2)} anual
              </span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">LTV</span>
              <span className="lb-os-mini-kpi-value">{ltvTexto}</span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Partícipes activos</span>
              <span className="lb-os-mini-kpi-value">{automaticos.numeroParticipes}</span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Plazo del fondo</span>
              <span className="lb-os-mini-kpi-value">{fondo.plazoMeses} meses</span>
            </div>
          </div>
        </div>

        <footer className="lb-os-sheet-footer">
          <div className="lb-os-footer-text">
            <p className="lb-os-footer-note">{editables.notaPie}</p>
            <span className="lb-os-footer-meta">
              {datos.publicadoEn
                ? `Publicado el ${formatearFechaDocumento(datos.publicadoEn)}`
                : "Vista previa en borrador"}
            </span>
          </div>
          <div className="lb-os-growth-strip" aria-hidden="true">
            {ALTURAS_TRAMA_PIE.map((clase, idx) => (
              <div key={`pie-bar-${idx}`} className={clase} />
            ))}
          </div>
        </footer>
      </article>

      {mostrarBloqueInversion && miInversion ? (
        <section className="lb-os-investor-card" aria-labelledby="os-mi-inversion-titulo">
          <div className="lb-os-section-head">
            <h3 id="os-mi-inversion-titulo" className="lb-os-section-title">
              Mi inversión en este fondo
            </h3>
            <span className="lb-os-section-meta">{miInversion.participeNombre}</span>
          </div>
          <div className="lb-os-investor-kpis">
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Cuotas de participación</span>
              <span className="lb-os-mini-kpi-value">{formatearNumero(miInversion.cuotas, 2)}</span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Capital aportado</span>
              <span className="lb-os-mini-kpi-value">
                {formatearMoneda(miInversion.aportado.monto, miInversion.aportado.moneda)}
              </span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Valor actual</span>
              <span className="lb-os-mini-kpi-value">
                {formatearMoneda(miInversion.valorActual.monto, miInversion.valorActual.moneda)}
              </span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Utilidad cobrada</span>
              <span className="lb-os-mini-kpi-value">
                {formatearMoneda(
                  miInversion.utilidadCobrada.monto,
                  miInversion.utilidadCobrada.moneda,
                )}
              </span>
            </div>
            <div className="lb-os-mini-kpi">
              <span className="lb-os-mini-kpi-label">Capital devuelto</span>
              <span className="lb-os-mini-kpi-value">
                {formatearMoneda(
                  miInversion.capitalDevuelto.monto,
                  miInversion.capitalDevuelto.moneda,
                )}
              </span>
            </div>
          </div>

          <div className="lb-os-table-wrap">
            <table className="lb-os-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th className="lb-os-cell-right">Monto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {miInversion.movimientosMes.length > 0 ? (
                  miInversion.movimientosMes.map((mov, idx) => (
                    <tr key={`${mov.fecha}-${mov.concepto}-${idx}`}>
                      <td>{formatearFechaInterfaz(mov.fecha)}</td>
                      <td>{mov.concepto}</td>
                      <td className="lb-os-cell-right">
                        {formatearMoneda(mov.monto.monto, mov.monto.moneda)}
                      </td>
                      <td
                        className={
                          mov.estado === "PAGADO"
                            ? "lb-os-status-pagado"
                            : "lb-os-status-programado"
                        }
                      >
                        {etiquetaEstadoAbono(mov.estado)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4}>
                      No se registraron aportes ni abonos asociados a tu suscripción durante{" "}
                      {mesLargo}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
