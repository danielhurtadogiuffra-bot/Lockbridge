import { SIMBOLO_MONEDA, formatearMesCorto, formatearMonto } from "@/components/backoffice";
import type { FlujoMensualVista } from "@/lib/cierre/types";
import type { MonedaCodigo } from "@/lib/fondos/types";

export interface FlujoRealProyectadoChartProps {
  fondoNombre: string;
  moneda: MonedaCodigo;
  flujos: readonly FlujoMensualVista[];
  mesSeleccionado: string;
}

function calcularRangoEjeY(
  minValor: number,
  maxValor: number,
): { min: number; max: number; ticks: number[] } {
  const minEfectivo = Math.min(0, minValor);
  const maxEfectivo = Math.max(0, maxValor);
  const amplitud = maxEfectivo - minEfectivo;

  if (amplitud <= 0) {
    return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] };
  }

  const bruto = (amplitud * 1.15) / 4;
  const magnitud = Math.pow(10, Math.floor(Math.log10(bruto)));
  const normalizado = bruto / magnitud;

  let paso: number;
  if (normalizado <= 1) {
    paso = 1 * magnitud;
  } else if (normalizado <= 2) {
    paso = 2 * magnitud;
  } else if (normalizado <= 2.5) {
    paso = 2.5 * magnitud;
  } else if (normalizado <= 5) {
    paso = 5 * magnitud;
  } else {
    paso = 10 * magnitud;
  }

  const min = minEfectivo < 0 ? Math.floor(minEfectivo / paso) * paso : 0;
  const max = maxEfectivo > 0 ? Math.ceil(maxEfectivo / paso) * paso : 0;

  const ticks: number[] = [];
  const totalPasos = Math.round((max - min) / paso);
  for (let i = 0; i <= totalPasos; i += 1) {
    const valor = min + i * paso;
    ticks.push(Math.abs(valor) < 1e-9 ? 0 : valor);
  }
  if (!ticks.includes(0)) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }

  return { min, max: max === min ? min + paso : max, ticks };
}

function formatearTick(valor: number): string {
  const abs = Math.abs(valor);
  const signo = valor < 0 ? "−" : "";
  if (Number.isInteger(abs)) {
    return `${signo}${abs.toLocaleString("en-US")}`;
  }
  return `${signo}${abs.toFixed(1)}`;
}

function formatearValorCorto(valor: number): string {
  const abs = Math.abs(valor);
  const signo = valor < 0 ? "−" : "";
  if (abs >= 100) {
    return `${signo}${Math.round(abs).toLocaleString("en-US")}`;
  }
  if (Number.isInteger(abs)) {
    return `${signo}${abs}`;
  }
  return `${signo}${abs.toFixed(1)}`;
}

/**
 * Gráfico SVG accesible de barras agrupadas comparando flujo neto mensual
 * real contra proyectado. Usa exclusivamente tokens de marca.
 */
export function FlujoRealProyectadoChart({
  fondoNombre,
  moneda,
  flujos,
  mesSeleccionado,
}: FlujoRealProyectadoChartProps) {
  const serieVisible = flujos.slice(-6);
  const simbolo = SIMBOLO_MONEDA[moneda];

  const maxAbsoluto = serieVisible.reduce(
    (acc, item) =>
      Math.max(acc, Math.abs(Number(item.flujoReal)), Math.abs(Number(item.flujoProyectado))),
    0,
  );
  const usarMiles = maxAbsoluto >= 1000;
  const divisor = usarMiles ? 1000 : 1;
  const unidadEtiqueta = usarMiles ? `${simbolo} miles` : simbolo;

  const titulo = `Flujo neto mensual · ${fondoNombre} · real contra proyectado (${unidadEtiqueta})`;
  const idBase = `lb-ci-flujo-${fondoNombre
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
  const titleId = `${idBase}-title`;
  const descId = `${idBase}-desc`;

  const detalleAria = serieVisible
    .map(
      (item) =>
        `${formatearMesCorto(item.mes)}: real ${formatearMonto(item.flujoReal, moneda)}, proyectado ${formatearMonto(item.flujoProyectado, moneda)}`,
    )
    .join("; ");

  const ariaLabel =
    serieVisible.length === 0
      ? `${titulo}. Aún no hay flujos mensuales registrados.`
      : `${titulo}. ${detalleAria}.`;

  const flujoSeleccionado = flujos.find((f) => f.mes === mesSeleccionado) ?? null;
  const flujoDestacado =
    flujoSeleccionado ?? (serieVisible.length > 0 ? serieVisible[serieVisible.length - 1]! : null);

  const viewWidth = 680;
  const viewHeight = 290;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 64;
  const plotWidth = viewWidth - padLeft - padRight;
  const plotHeight = viewHeight - padTop - padBottom;

  const valoresEscalados = serieVisible.flatMap((item) => [
    Number(item.flujoReal) / divisor,
    Number(item.flujoProyectado) / divisor,
  ]);
  const minVal = valoresEscalados.length > 0 ? Math.min(...valoresEscalados) : 0;
  const maxVal = valoresEscalados.length > 0 ? Math.max(...valoresEscalados) : 100;
  const { min, max, ticks } = calcularRangoEjeY(minVal, maxVal);
  const rango = max - min;

  const yDe = (valorEscalado: number): number =>
    padTop + ((max - valorEscalado) / rango) * plotHeight;
  const yCero = yDe(0);

  const anchoGrupo = serieVisible.length > 0 ? plotWidth / serieVisible.length : plotWidth;
  const anchoBarra = Math.min(28, Math.max(12, anchoGrupo * 0.28));
  const separacionBarras = 6;

  return (
    <div className="lb-ci-card">
      <div className="lb-ci-chart-header">
        <div className="lb-ci-card-heading">
          <h2 className="lb-ci-card-title">{titulo}</h2>
          <p className="lb-ci-card-subtitle">
            Comparación entre cobranza y flujo neto real frente al proyectado en {moneda}.
          </p>
        </div>
        <div className="lb-ci-chart-legend" aria-hidden="true">
          <span className="lb-ci-legend-item">
            <span className="lb-ci-legend-swatch lb-ci-legend-swatch--real" />
            <span>Real</span>
          </span>
          <span className="lb-ci-legend-item">
            <span className="lb-ci-legend-swatch lb-ci-legend-swatch--proyectado" />
            <span>Proyectado</span>
          </span>
          {flujoSeleccionado ? (
            <span className="lb-ci-legend-item">
              <span className="lb-ci-legend-swatch lb-ci-legend-swatch--seleccionado" />
              <span>Mes seleccionado</span>
            </span>
          ) : null}
        </div>
      </div>

      {serieVisible.length === 0 ? (
        <div className="lb-ci-chart-empty" role="img" aria-label={ariaLabel}>
          Aún no hay flujos mensuales registrados para este fondo. Completa el formulario para
          comparar el flujo real contra el proyectado.
        </div>
      ) : (
        <div className="lb-ci-chart-wrap">
          <svg
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            role="img"
            aria-labelledby={`${titleId} ${descId}`}
            className="lb-ci-chart-svg"
          >
            <title id={titleId}>{titulo}</title>
            <desc id={descId}>{ariaLabel}</desc>

            {ticks.map((tick) => {
              const y = yDe(tick);
              const esCero = tick === 0;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft - 6}
                    x2={viewWidth - padRight}
                    y1={y.toFixed(1)}
                    y2={y.toFixed(1)}
                    className={esCero ? "lb-ci-chart-baseline" : "lb-ci-chart-grid"}
                  />
                  <text
                    x={padLeft - 12}
                    y={(y + 4).toFixed(1)}
                    textAnchor="end"
                    className="lb-ci-chart-axis"
                  >
                    {formatearTick(tick)}
                  </text>
                </g>
              );
            })}

            {serieVisible.map((item, idx) => {
              const realEsc = Number(item.flujoReal) / divisor;
              const proyEsc = Number(item.flujoProyectado) / divisor;
              const centroX = padLeft + anchoGrupo * idx + anchoGrupo / 2;
              const esActivo = item.mes === mesSeleccionado;

              const yReal = yDe(realEsc);
              const altoReal = Math.max(2, Math.abs(yCero - yReal));
              const rectYReal = realEsc >= 0 ? yReal : yCero;
              const xReal = centroX - separacionBarras / 2 - anchoBarra;

              const yProy = yDe(proyEsc);
              const altoProy = Math.max(2, Math.abs(yCero - yProy));
              const rectYProy = proyEsc >= 0 ? yProy : yCero;
              const xProy = centroX + separacionBarras / 2;

              const etiquetaMes = formatearMesCorto(item.mes);

              return (
                <g key={item.id}>
                  {esActivo ? (
                    <>
                      <rect
                        x={(padLeft + anchoGrupo * idx + 6).toFixed(1)}
                        y={padTop - 8}
                        width={(anchoGrupo - 12).toFixed(1)}
                        height={plotHeight + 16}
                        rx={8}
                        fill="var(--color-info-bg)"
                        fillOpacity="0.65"
                      />
                      <rect
                        x={(padLeft + anchoGrupo * idx + 14).toFixed(1)}
                        y={padTop + plotHeight + 10}
                        width={(anchoGrupo - 28).toFixed(1)}
                        height={3}
                        rx={2}
                        fill="var(--color-chart-4)"
                      />
                    </>
                  ) : null}

                  <rect
                    x={xReal.toFixed(1)}
                    y={rectYReal.toFixed(1)}
                    width={anchoBarra.toFixed(1)}
                    height={altoReal.toFixed(1)}
                    rx={3}
                    fill="var(--color-chart-1)"
                  />
                  <rect
                    x={xProy.toFixed(1)}
                    y={rectYProy.toFixed(1)}
                    width={anchoBarra.toFixed(1)}
                    height={altoProy.toFixed(1)}
                    rx={3}
                    fill="var(--color-chart-3)"
                  />

                  <text
                    x={centroX.toFixed(1)}
                    y={(padTop + plotHeight + 30).toFixed(1)}
                    textAnchor="middle"
                    className={
                      esActivo ? "lb-ci-chart-month lb-ci-chart-month--active" : "lb-ci-chart-month"
                    }
                  >
                    {etiquetaMes}
                  </text>
                  <text
                    x={centroX.toFixed(1)}
                    y={(padTop + plotHeight + 48).toFixed(1)}
                    textAnchor="middle"
                    className="lb-ci-chart-value"
                  >
                    {formatearValorCorto(realEsc)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {flujoDestacado ? (
        <>
          <p className={`lb-ci-chart-summary lb-ci-chart-summary--${flujoDestacado.comparativa}`}>
            {flujoDestacado.fraseResumen}
          </p>
          {flujoDestacado.comentario ? (
            <div className="lb-ci-comment-box">
              <span className="lb-ci-comment-label">
                Comentario del mes · {formatearMesCorto(flujoDestacado.mes)}
              </span>
              <p className="lb-ci-comment-text">{flujoDestacado.comentario}</p>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
