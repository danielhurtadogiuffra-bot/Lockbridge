import "./graficos.css";

export interface PuntoLineaMensual {
  etiquetaMes: string;
  fechaIso: string;
  valorCarteraMiles: number;
  valorCarteraTexto: string;
  aportadoMiles: number;
  aportadoTexto: string;
}

export interface LbMonthlyLineChartProps {
  titulo: string;
  subtituloUnidad?: string;
  puntos: readonly PuntoLineaMensual[];
  serieValorLabel?: string;
  serieAportadoLabel?: string;
  ariaResumen?: string;
}

function calcularTopeEjeY(maxValor: number): { max: number; pasos: number[] } {
  if (maxValor <= 0) {
    return { max: 40, pasos: [0, 10, 20, 30, 40] };
  }
  const bruto = (maxValor * 1.15) / 4;
  const magnitud = Math.pow(10, Math.floor(Math.log10(bruto)));
  const normalizado = bruto / magnitud;

  let pasoNice: number;
  if (normalizado <= 1) {
    pasoNice = 1 * magnitud;
  } else if (normalizado <= 2) {
    pasoNice = 2 * magnitud;
  } else if (normalizado <= 2.5) {
    pasoNice = 2.5 * magnitud;
  } else if (normalizado <= 5) {
    pasoNice = 5 * magnitud;
  } else {
    pasoNice = 10 * magnitud;
  }

  const max = pasoNice * 4;
  const pasos = [0, pasoNice, pasoNice * 2, pasoNice * 3, max];
  return { max, pasos };
}

function formatearTick(valor: number): string {
  if (Number.isInteger(valor)) {
    return String(valor);
  }
  return valor.toFixed(1);
}

export function LbMonthlyLineChart({
  titulo,
  subtituloUnidad,
  puntos,
  serieValorLabel = "Valor de la cartera",
  serieAportadoLabel = "Aportado",
  ariaResumen,
}: LbMonthlyLineChartProps) {
  const tituloCompleto = subtituloUnidad ? `${titulo} (${subtituloUnidad})` : titulo;
  const tituloId = `lb-line-${titulo
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
  const descId = `${tituloId}-desc`;

  const detallePuntos = puntos
    .map((p) => `${p.etiquetaMes}: valor ${p.valorCarteraTexto}, aportado ${p.aportadoTexto}`)
    .join("; ");

  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  const resumenBase =
    ariaResumen ??
    (primero && ultimo
      ? `Evolución de ${primero.etiquetaMes} (${primero.valorCarteraTexto}) a ${ultimo.etiquetaMes} (${ultimo.valorCarteraTexto})`
      : "Sin datos mensuales");

  const ariaLabel = `${tituloCompleto}. ${resumenBase}.${detallePuntos ? ` Detalle: ${detallePuntos}` : ""}`;

  const viewWidth = 920;
  const viewHeight = 310;
  const padLeft = 62;
  const padRight = 34;
  const padTop = 32;
  const padBottom = 42;
  const plotWidth = viewWidth - padLeft - padRight;
  const plotHeight = viewHeight - padTop - padBottom;
  const baseY = padTop + plotHeight;

  const maxValor = puntos.reduce(
    (acc, punto) => Math.max(acc, punto.valorCarteraMiles, punto.aportadoMiles),
    0,
  );
  const { max: topeY, pasos } = calcularTopeEjeY(maxValor);

  const xDe = (indice: number): number => {
    if (puntos.length <= 1) {
      return padLeft + plotWidth / 2;
    }
    return padLeft + (indice / (puntos.length - 1)) * plotWidth;
  };

  const yDe = (valorMiles: number): number => {
    return baseY - (valorMiles / topeY) * plotHeight;
  };

  const lineaValor = puntos
    .map(
      (punto, i) =>
        `${i === 0 ? "M" : "L"} ${xDe(i).toFixed(1)} ${yDe(punto.valorCarteraMiles).toFixed(1)}`,
    )
    .join(" ");

  const areaValor =
    puntos.length > 0
      ? `${lineaValor} L ${xDe(puntos.length - 1).toFixed(1)} ${baseY.toFixed(1)} L ${xDe(0).toFixed(1)} ${baseY.toFixed(1)} Z`
      : "";

  const lineaAportado = puntos
    .map((punto, i) => {
      const x = xDe(i).toFixed(1);
      const y = yDe(punto.aportadoMiles).toFixed(1);
      return i === 0 ? `M ${x} ${y}` : `H ${x} V ${y}`;
    })
    .join(" ");

  return (
    <div className="lb-chart-card">
      <div className="lb-chart-header">
        <h2 className="lb-chart-title lb-chart-title--compact">{tituloCompleto}</h2>
        <div className="lb-chart-legend" aria-hidden="true">
          <span className="lb-chart-legend-item">
            <span className="lb-chart-legend-line" />
            <span>{serieValorLabel}</span>
          </span>
          <span className="lb-chart-legend-item">
            <span className="lb-chart-legend-dash" />
            <span>{serieAportadoLabel}</span>
          </span>
        </div>
      </div>

      {puntos.length === 0 ? (
        <div className="lb-chart-empty" role="img" aria-label={ariaLabel}>
          Aún no hay cierres mensuales registrados para mostrar la evolución.
        </div>
      ) : (
        <div className="lb-chart-svg-wrap">
          <svg
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            role="img"
            aria-label={ariaLabel}
            className="lb-chart-svg"
          >
            <title id={tituloId}>{tituloCompleto}</title>
            <desc id={descId}>{ariaLabel}</desc>

            {pasos.map((tick) => {
              const y = yDe(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft - 6}
                    x2={viewWidth - padRight}
                    y1={y.toFixed(1)}
                    y2={y.toFixed(1)}
                    className="lb-chart-grid-line"
                  />
                  <text
                    x={padLeft - 12}
                    y={(y + 4).toFixed(1)}
                    textAnchor="end"
                    className="lb-chart-axis-text"
                  >
                    {formatearTick(tick)}
                  </text>
                </g>
              );
            })}

            {puntos.length > 1 && (
              <>
                <path d={areaValor} fill="var(--color-chart-1)" fillOpacity="0.08" />
                <path
                  d={lineaAportado}
                  fill="none"
                  stroke="var(--color-chart-3)"
                  strokeWidth="2"
                  strokeDasharray="6 5"
                />
                <path d={lineaValor} fill="none" stroke="var(--color-chart-1)" strokeWidth="2.5" />
              </>
            )}

            {puntos.length === 1 && primero && (
              <line
                x1={padLeft}
                x2={viewWidth - padRight}
                y1={yDe(primero.aportadoMiles).toFixed(1)}
                y2={yDe(primero.aportadoMiles).toFixed(1)}
                stroke="var(--color-chart-3)"
                strokeWidth="2"
                strokeDasharray="6 5"
              />
            )}

            {puntos.map((punto, indice) => {
              const x = xDe(indice);
              const y = yDe(punto.valorCarteraMiles);
              const valorCorto = punto.valorCarteraMiles.toFixed(1);
              return (
                <g key={punto.fechaIso}>
                  <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r="4" fill="var(--color-chart-1)" />
                  <text
                    x={x.toFixed(1)}
                    y={(y - 11).toFixed(1)}
                    textAnchor="middle"
                    className="lb-chart-point-value"
                  >
                    {valorCorto}
                  </text>
                  <text
                    x={x.toFixed(1)}
                    y={(baseY + 24).toFixed(1)}
                    textAnchor="middle"
                    className="lb-chart-axis-text"
                  >
                    {punto.etiquetaMes}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
