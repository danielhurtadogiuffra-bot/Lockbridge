import fs from "node:fs";
import path from "node:path";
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
  serializarDatosOneSheet,
  type DatosOneSheet,
  type DatosOneSheetVista,
} from "../../lib/onesheet";
import { calcularGeometriaBarras, calcularGeometriaTorta, TOKENS_COLOR_GRAFICO } from "./graficos";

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

let cacheRecursosPdf: {
  tokensCss: string;
  oneSheetCss: string;
  logoDataUri: string;
} | null = null;

function escaparHtml(valor: string): string {
  return valor
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function esDatosOneSheetDecimal(datos: DatosOneSheet | DatosOneSheetVista): datos is DatosOneSheet {
  return typeof datos.fondo.tasaObjetivo !== "string";
}

function cargarRecursosPdf(): {
  tokensCss: string;
  oneSheetCss: string;
  logoDataUri: string;
} {
  if (cacheRecursosPdf) {
    return cacheRecursosPdf;
  }

  const root = process.cwd();
  const rutaTokens = path.resolve(root, "src", "styles", "tokens.css");
  const rutaOneSheetCss = path.resolve(root, "src", "components", "onesheet", "onesheet.css");
  const rutaLogo = path.resolve(
    root,
    "public",
    "brand",
    "logos",
    "lockbridge-horizontal-bicolor-oscuro.svg",
  );
  const dirFuentes = path.resolve(root, "public", "brand", "fonts");

  let tokensCss = fs.readFileSync(rutaTokens, "utf8");
  tokensCss = tokensCss.replace(/url\("\/brand\/fonts\/([^"]+)"\)/g, (coincidencia, nombre) => {
    const rutaFuente = path.join(dirFuentes, nombre);
    if (!fs.existsSync(rutaFuente)) {
      return coincidencia;
    }
    const base64 = fs.readFileSync(rutaFuente).toString("base64");
    return `url("data:font/ttf;base64,${base64}")`;
  });

  const oneSheetCss = fs.readFileSync(rutaOneSheetCss, "utf8");
  const logoSvg = fs.readFileSync(rutaLogo).toString("base64");

  cacheRecursosPdf = {
    tokensCss,
    oneSheetCss,
    logoDataUri: `data:image/svg+xml;base64,${logoSvg}`,
  };

  return cacheRecursosPdf;
}

export function renderizarHtmlPdfOneSheet(
  entrada: DatosOneSheet | DatosOneSheetVista,
  opciones?: { mostrarBloqueInversion?: boolean },
): string {
  const datos: DatosOneSheetVista = esDatosOneSheetDecimal(entrada)
    ? serializarDatosOneSheet(entrada)
    : entrada;
  const mostrarBloqueInversion = Boolean(opciones?.mostrarBloqueInversion && datos.miInversion);
  const { tokensCss, oneSheetCss, logoDataUri } = cargarRecursosPdf();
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

  const barrasHtml = barras
    .map(
      (b) => `
      <div class="lb-os-bar-col">
        <span class="lb-os-bar-acc-pill">${escaparHtml(b.acumuladoTexto)}</span>
        <div class="lb-os-bar-track">
          <span class="lb-os-bar-value">${escaparHtml(b.mensualTexto)}</span>
          <div class="lb-os-bar-rect" style="height: ${b.alturaPct}%"></div>
        </div>
      </div>`,
    )
    .join("");

  const etiquetasBarrasHtml = barras
    .map((b) => `<span class="lb-os-bar-label">${escaparHtml(b.mes)}</span>`)
    .join("");

  const encabezadosEjecucionHtml = editables.columnasTabla
    .map((col) => `<th>${escaparHtml(col)}</th>`)
    .join("");

  const filasEjecucionHtml = editables.filasEjecucion
    .map((fila) => {
      const esTotal = (fila[0] ?? "").trim().toLowerCase() === "total";
      const celdas = fila.map((celda) => `<td>${escaparHtml(celda)}</td>`).join("");
      return `<tr${esTotal ? ' class="lb-os-table-row--total"' : ""}>${celdas}</tr>`;
    })
    .join("");

  const gaugesHtml = editables.indicadoresAvance
    .map((gauge) => {
      const clamped = Math.max(0, Math.min(100, gauge.porcentaje));
      return `
      <div class="lb-os-gauge-card">
        <span class="lb-os-gauge-label">${escaparHtml(gauge.etiqueta)}</span>
        <div class="lb-os-gauge-window" role="img" aria-label="${escaparHtml(`${gauge.etiqueta} ${clamped} %`)}">
          <div class="lb-os-gauge-ring" style="--lb-gauge-pct: ${clamped}">
            <div class="lb-os-gauge-hole"></div>
          </div>
          <span class="lb-os-gauge-value">${escaparHtml(formatearPorcentaje(clamped, 0))}</span>
        </div>
        <span class="lb-os-gauge-sub">${escaparHtml(gauge.subtitulo)}</span>
      </div>`;
    })
    .join("");

  const composicionHtml =
    slices.length > 0
      ? `
      <div class="lb-os-pie-layout">
        <svg viewBox="0 0 800 310" role="img" aria-label="Composición del fondo por operación" class="lb-os-pie-svg">
          ${slices.map((s) => `<path d="${s.d}" fill="${s.fill}" class="lb-os-pie-slice"></path>`).join("")}
          <circle cx="400" cy="155" r="54" class="lb-os-pie-hole"></circle>
          <text x="400" y="149" text-anchor="middle" class="lb-os-pie-center-sub">${slices.length} ${slices.length === 1 ? "operación" : "operaciones"}</text>
          <text x="400" y="169" text-anchor="middle" class="lb-os-pie-center-val">${escaparHtml(totalOperacionesCompacto)}</text>
          ${slices
            .map(
              (s) => `
            <polyline points="${s.polylinePoints}" class="lb-os-pie-leader"></polyline>
            <text x="${s.tx}" y="${s.ty}" text-anchor="${s.anchor}" class="lb-os-pie-label">${escaparHtml(s.nombreCorto)}</text>
            <text x="${s.tx}" y="${s.ty2}" text-anchor="${s.anchor}" class="lb-os-pie-sublabel">${escaparHtml(s.subtitulo)}</text>`,
            )
            .join("")}
        </svg>
        <div class="lb-os-table-wrap">
          <table class="lb-os-table">
            <thead>
              <tr>
                <th>Operación</th>
                <th>Tipo</th>
                <th>Estado</th>
                <th class="lb-os-cell-right">Monto</th>
                <th class="lb-os-cell-right">Participación</th>
              </tr>
            </thead>
            <tbody>
              ${automaticos.composicionPorOperacion
                .map((op, idx) => {
                  const color =
                    TOKENS_COLOR_GRAFICO[idx % TOKENS_COLOR_GRAFICO.length] ??
                    "var(--color-chart-1)";
                  return `
                <tr>
                  <td class="lb-os-cell-strong"><span class="lb-os-swatch-dot" style="background: ${color}"></span>${escaparHtml(op.nombre)}</td>
                  <td>${escaparHtml(etiquetaTipoOperacion(op.tipo))}</td>
                  <td>${escaparHtml(etiquetaEstadoOperacion(op.estado))}</td>
                  <td class="lb-os-cell-right">${escaparHtml(formatearMoneda(op.monto, op.moneda))}</td>
                  <td class="lb-os-cell-right">${escaparHtml(formatearPorcentaje(op.porcentaje, 2))}</td>
                </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`
      : `<p class="lb-os-summary-text">Este fondo aún no registra operaciones con monto asignado en este periodo.</p>`;

  const bloqueInversionHtml =
    mostrarBloqueInversion && miInversion
      ? `
      <section class="lb-os-investor-card">
        <div class="lb-os-section-head">
          <h3 class="lb-os-section-title">Mi inversión en este fondo</h3>
          <span class="lb-os-section-meta">${escaparHtml(miInversion.participeNombre)}</span>
        </div>
        <div class="lb-os-investor-kpis">
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Cuotas de participación</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(formatearNumero(miInversion.cuotas, 2))}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Capital aportado</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(formatearMoneda(miInversion.aportado.monto, miInversion.aportado.moneda))}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Valor actual</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(formatearMoneda(miInversion.valorActual.monto, miInversion.valorActual.moneda))}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Utilidad cobrada</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(formatearMoneda(miInversion.utilidadCobrada.monto, miInversion.utilidadCobrada.moneda))}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Capital devuelto</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(formatearMoneda(miInversion.capitalDevuelto.monto, miInversion.capitalDevuelto.moneda))}</span>
          </div>
        </div>
        <div class="lb-os-table-wrap">
          <table class="lb-os-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th class="lb-os-cell-right">Monto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${
                miInversion.movimientosMes.length > 0
                  ? miInversion.movimientosMes
                      .map(
                        (mov) => `
                  <tr>
                    <td>${escaparHtml(formatearFechaInterfaz(mov.fecha))}</td>
                    <td>${escaparHtml(mov.concepto)}</td>
                    <td class="lb-os-cell-right">${escaparHtml(formatearMoneda(mov.monto.monto, mov.monto.moneda))}</td>
                    <td class="${mov.estado === "PAGADO" ? "lb-os-status-pagado" : "lb-os-status-programado"}">${escaparHtml(etiquetaEstadoAbono(mov.estado))}</td>
                  </tr>`,
                      )
                      .join("")
                  : `<tr><td colspan="4">No se registraron aportes ni abonos asociados a tu suscripción durante ${escaparHtml(mesLargo)}.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </section>`
      : "";

  const tramaPieHtml = ALTURAS_TRAMA_PIE.map((clase) => `<div class="${clase}"></div>`).join("");

  return `<!DOCTYPE html>
<html lang="es-PE" data-theme="light">
<head>
  <meta charset="utf-8" />
  <title>One Sheet · ${escaparHtml(fondo.nombre)} · ${escaparHtml(mesLargo)}</title>
  <style>
${tokensCss}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--color-surface);
  color: var(--color-ink);
  font-family: var(--font-sans);
  font-size: 12px;
  line-height: 1.45;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
${oneSheetCss}
  </style>
</head>
<body>
  <main class="lb-os-container">
    <article class="lb-os-sheet">
      <header class="lb-os-sheet-header">
        <img src="${logoDataUri}" alt="Lockbridge Capital" class="lb-os-sheet-logo" />
        <div class="lb-os-sheet-header-meta">
          <span class="lb-os-sheet-kicker">One Sheet mensual · ${escaparHtml(mesLargo)}</span>
          <h1 class="lb-os-sheet-fund-title">${escaparHtml(fondo.nombre)}</h1>
          <span class="lb-os-sheet-subtitle">${escaparHtml(`${fondo.codigo} · ${etiquetaTipoRenta(fondo.tipoRenta)} · Moneda ${fondo.moneda} · ${etiquetaEstadoReporte(datos.estado)}`)}</span>
        </div>
      </header>
      <div class="lb-os-sheet-body">
        <div class="lb-os-top-grid">
          <section class="lb-os-section">
            <div class="lb-os-section-head">
              <h3 class="lb-os-section-title">Resumen ejecutivo</h3>
              <span class="lb-os-section-meta">Corte: ${escaparHtml(fechaCorteTexto)}</span>
            </div>
            <p class="lb-os-summary-text">${escaparHtml(datos.resumenEjecutivo)}</p>
            <div class="lb-os-fund-meta-strip">
              <div class="lb-os-mini-kpi">
                <span class="lb-os-mini-kpi-label">Patrimonio del fondo</span>
                <span class="lb-os-mini-kpi-value">${escaparHtml(formatearMoneda(automaticos.patrimonioTotal.monto, automaticos.moneda))}</span>
              </div>
              <div class="lb-os-mini-kpi">
                <span class="lb-os-mini-kpi-label">Valor cuota</span>
                <span class="lb-os-mini-kpi-value">${escaparHtml(valorCuotaTexto)}</span>
              </div>
              <div class="lb-os-mini-kpi">
                <span class="lb-os-mini-kpi-label">Rentabilidad objetivo</span>
                <span class="lb-os-mini-kpi-value">${escaparHtml(`${formatearPorcentaje(fondo.tasaObjetivo, 2)} anual`)}</span>
              </div>
            </div>
          </section>
          <section class="lb-os-section">
            <div class="lb-os-chart-box">
              <h3 class="lb-os-chart-title">${escaparHtml(editables.tituloGrafico)}</h3>
              <div class="lb-os-chart-legend">
                <span class="lb-os-legend-item"><span class="lb-os-legend-swatch lb-os-legend-swatch--mensual"></span>Mensual</span>
                <span class="lb-os-legend-item"><span class="lb-os-legend-swatch lb-os-legend-swatch--acum"></span>Acumulado</span>
              </div>
              <div class="lb-os-bars-wrap">
                <div class="lb-os-bars-stage">${barrasHtml}</div>
                <div class="lb-os-bars-labels">${etiquetasBarrasHtml}</div>
              </div>
            </div>
          </section>
        </div>

        <div class="lb-os-mid-grid">
          <section class="lb-os-section">
            <div class="lb-os-section-head">
              <h3 class="lb-os-section-title">${escaparHtml(editables.tituloTabla)}</h3>
              <span class="lb-os-section-meta">Detalle informado del periodo</span>
            </div>
            <div class="lb-os-table-wrap">
              <table class="lb-os-table lb-os-table--execution">
                <thead><tr>${encabezadosEjecucionHtml}</tr></thead>
                <tbody>${filasEjecucionHtml}</tbody>
              </table>
            </div>
          </section>

          <section class="lb-os-section">
            <div class="lb-os-section-head">
              <h3 class="lb-os-section-title">${escaparHtml(editables.tituloAvance)}</h3>
              <span class="lb-os-section-meta">Avance al cierre de ${escaparHtml(mesLargo.toLowerCase())}</span>
            </div>
            <div class="lb-os-gauges-grid">${gaugesHtml}</div>
          </section>
        </div>

        <div class="lb-os-bottom-grid">
          <section class="lb-os-section">
            <div class="lb-os-section-head">
              <h3 class="lb-os-section-title">Indicadores de rentabilidad y operación</h3>
              <span class="lb-os-section-meta">Cálculo automático en ${escaparHtml(automaticos.moneda)} · corte ${escaparHtml(fechaCorteTexto)}</span>
            </div>
            <div class="lb-os-table-wrap">
              <table class="lb-os-table">
                <thead>
                  <tr>
                    <th>Indicador</th>
                    <th class="lb-os-cell-right">Valor</th>
                    <th>Base y referencia</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="lb-os-cell-strong">Valor cuota del mes</td>
                    <td class="lb-os-cell-right">${escaparHtml(valorCuotaTexto)}</td>
                    <td>Moneda ${escaparHtml(automaticos.moneda)} · cierre ${escaparHtml(mesLargo.toLowerCase())}</td>
                  </tr>
                  <tr>
                    <td class="lb-os-cell-strong">Variación mensual del valor cuota</td>
                    <td class="lb-os-cell-right">${escaparHtml(variacionTexto)}</td>
                    <td>Respecto al cierre anterior registrado</td>
                  </tr>
                  <tr>
                    <td class="lb-os-cell-strong">Rendimiento acumulado histórico</td>
                    <td class="lb-os-cell-right">${escaparHtml(rendimientoAcumTexto)}</td>
                    <td>Desde el primer valor cuota registrado del fondo</td>
                  </tr>
                  <tr>
                    <td class="lb-os-cell-strong">Patrimonio total</td>
                    <td class="lb-os-cell-right">${escaparHtml(formatearMoneda(automaticos.patrimonioTotal.monto, automaticos.moneda))}</td>
                    <td>${escaparHtml(`${formatearNumero(automaticos.cuotasVigentes, 2)} cuotas vigentes · ${automaticos.numeroParticipes} partícipes`)}</td>
                  </tr>
                  <tr>
                    <td class="lb-os-cell-strong">Abonos pagados en el mes</td>
                    <td class="lb-os-cell-right">${escaparHtml(formatearMoneda(automaticos.abonosPagadosMes.monto, automaticos.moneda))}</td>
                    <td>${automaticos.cantidadAbonosPagadosMes} abonos pagados en ${escaparHtml(mesLargo.toLowerCase())}</td>
                  </tr>
                  <tr>
                    <td class="lb-os-cell-strong">Abonos programados en el mes</td>
                    <td class="lb-os-cell-right">${escaparHtml(formatearMoneda(automaticos.abonosProgramadosMes.monto, automaticos.moneda))}</td>
                    <td>${automaticos.cantidadAbonosProgramadosMes} abonos programados en ${escaparHtml(mesLargo.toLowerCase())}</td>
                  </tr>
                  <tr>
                    <td class="lb-os-cell-strong">LTV de garantías</td>
                    <td class="lb-os-cell-right">${escaparHtml(ltvTexto)}</td>
                    <td>Relación deuda sobre tasación de respaldo</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="lb-os-section">
            <div class="lb-os-section-head">
              <h3 class="lb-os-section-title">Composición del fondo por operación</h3>
              <span class="lb-os-section-meta">Cartera ${escaparHtml(formatearMoneda(automaticos.montoOperacionesTotal.monto, automaticos.montoOperacionesTotal.moneda))}</span>
            </div>
            ${composicionHtml}
          </section>
        </div>

        <div class="lb-os-summary-strip">
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Rentabilidad acumulada</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(rendimientoAcumTexto)}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Rentabilidad objetivo</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(`${formatearPorcentaje(fondo.tasaObjetivo, 2)} anual`)}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">LTV</span>
            <span class="lb-os-mini-kpi-value">${escaparHtml(ltvTexto)}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Partícipes activos</span>
            <span class="lb-os-mini-kpi-value">${automaticos.numeroParticipes}</span>
          </div>
          <div class="lb-os-mini-kpi">
            <span class="lb-os-mini-kpi-label">Plazo del fondo</span>
            <span class="lb-os-mini-kpi-value">${fondo.plazoMeses} meses</span>
          </div>
        </div>
      </div>
      <footer class="lb-os-sheet-footer">
        <div class="lb-os-footer-text">
          <p class="lb-os-footer-note">${escaparHtml(editables.notaPie)}</p>
          <span class="lb-os-footer-meta">${escaparHtml(datos.publicadoEn ? `Publicado el ${formatearFechaDocumento(datos.publicadoEn)}` : "Vista previa en borrador")}</span>
        </div>
        <div class="lb-os-growth-strip" aria-hidden="true">${tramaPieHtml}</div>
      </footer>
    </article>
    ${bloqueInversionHtml}
  </main>
</body>
</html>`;
}
