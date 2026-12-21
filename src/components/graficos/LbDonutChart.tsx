import "./graficos.css";

export interface DonutSegmento {
  id: string;
  etiqueta: string;
  valorNumerico: number;
  valorTexto: string;
  porcentajeTexto: string;
  colorVar?: string;
}

export interface LbDonutChartProps {
  titulo: string;
  centroLabel?: string;
  centroValor: string;
  segmentos: readonly DonutSegmento[];
  paleta?: readonly string[];
  ariaResumen?: string;
}

const PALETA_POR_DEFECTO: readonly string[] = [
  "var(--color-chart-1)",
  "var(--color-chart-4)",
  "var(--color-chart-3)",
  "var(--color-chart-2)",
  "var(--color-chart-5)",
];

interface SliceCalculado {
  id: string;
  etiquetaLineas: string[];
  subtitulo: string;
  fill: string;
  esCirculoCompleto: boolean;
  pathD: string;
  right: boolean;
  ex: number;
  ey: number;
  midX: number;
  midY: number;
  labelY: number;
  lx: number;
  tx: number;
  anchor: "start" | "end";
  altoBloque: number;
}

function dividirEtiqueta(texto: string, maxChars = 24): string[] {
  if (texto.length <= maxChars) {
    return [texto];
  }
  const palabras = texto.split(/\s+/);
  if (palabras.length < 2) {
    return [texto];
  }

  const mitad = texto.length / 2;
  let mejorCorte = 1;
  let mejorDistancia = Number.POSITIVE_INFINITY;

  for (let i = 1; i < palabras.length; i += 1) {
    const primera = palabras.slice(0, i).join(" ");
    const distancia = Math.abs(primera.length - mitad);
    if (distancia < mejorDistancia) {
      mejorDistancia = distancia;
      mejorCorte = i;
    }
  }

  return [palabras.slice(0, mejorCorte).join(" "), palabras.slice(mejorCorte).join(" ")];
}

function puntoEnArco(cx: number, cy: number, radio: number, angulo: number): [number, number] {
  return [cx + radio * Math.cos(angulo), cy + radio * Math.sin(angulo)];
}

function calcularSlices(
  segmentosPositivos: readonly DonutSegmento[],
  paleta: readonly string[],
  cx: number,
  cy: number,
  radioExterno: number,
  viewHeight: number,
): SliceCalculado[] {
  const total = segmentosPositivos.reduce((acc, seg) => acc + seg.valorNumerico, 0);
  let anguloActual = -Math.PI / 2;

  const slices: SliceCalculado[] = segmentosPositivos.map((seg, indice) => {
    const fraccion = total > 0 ? seg.valorNumerico / total : 0;
    const anguloFin = anguloActual + fraccion * Math.PI * 2;
    const anguloMedio = (anguloActual + anguloFin) / 2;
    const esCirculoCompleto = segmentosPositivos.length === 1 || fraccion >= 0.9999;
    const arcoGrande = anguloFin - anguloActual > Math.PI ? 1 : 0;

    const [x0, y0] = puntoEnArco(cx, cy, radioExterno, anguloActual);
    const [x1, y1] = puntoEnArco(cx, cy, radioExterno, anguloFin);
    const pathD = `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${radioExterno} ${radioExterno} 0 ${arcoGrande} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;

    const right = esCirculoCompleto ? true : Math.cos(anguloMedio) >= 0;
    const [ex, ey] = puntoEnArco(
      cx,
      cy,
      radioExterno - 4,
      esCirculoCompleto ? -Math.PI / 6 : anguloMedio,
    );
    const [midX, midY] = puntoEnArco(
      cx,
      cy,
      radioExterno + 14,
      esCirculoCompleto ? -Math.PI / 6 : anguloMedio,
    );

    const etiquetaLineas = dividirEtiqueta(seg.etiqueta, 23);
    const altoBloque = etiquetaLineas.length === 2 ? 54 : 40;
    const lx = right ? cx + radioExterno + 22 : cx - radioExterno - 22;

    anguloActual = anguloFin;

    return {
      id: seg.id,
      etiquetaLineas,
      subtitulo: `${seg.valorTexto} · ${seg.porcentajeTexto}`,
      fill: seg.colorVar ?? paleta[indice % paleta.length] ?? "var(--color-chart-1)",
      esCirculoCompleto,
      pathD,
      right,
      ex,
      ey,
      midX,
      midY,
      labelY: midY,
      lx,
      tx: right ? lx + 6 : lx - 6,
      anchor: right ? "start" : "end",
      altoBloque,
    };
  });

  // Ajusta posiciones verticales por lado para evitar solapamientos entre etiquetas guía.
  for (const ladoDerecho of [true, false]) {
    const grupo = slices
      .filter((slice) => slice.right === ladoDerecho)
      .sort((a, b) => a.labelY - b.labelY);

    for (let i = 1; i < grupo.length; i += 1) {
      const anterior = grupo[i - 1];
      const actual = grupo[i];
      if (!anterior || !actual) continue;
      const separacionMinima = (anterior.altoBloque + actual.altoBloque) / 2;
      if (actual.labelY - anterior.labelY < separacionMinima) {
        actual.labelY = anterior.labelY + separacionMinima;
      }
    }

    const primero = grupo[0];
    if (primero && primero.labelY < 32) {
      const ajusteArriba = 32 - primero.labelY;
      for (const slice of grupo) {
        slice.labelY += ajusteArriba;
      }
    }

    const ultimo = grupo[grupo.length - 1];
    if (ultimo) {
      const limiteInferior = viewHeight - (ultimo.etiquetaLineas.length === 2 ? 36 : 24);
      const exceso = ultimo.labelY - limiteInferior;
      if (exceso > 0) {
        for (const slice of grupo) {
          slice.labelY = Math.max(28, slice.labelY - exceso);
        }
      }
    }
  }

  return slices;
}

export function LbDonutChart({
  titulo,
  centroLabel = "Total",
  centroValor,
  segmentos,
  paleta = PALETA_POR_DEFECTO,
  ariaResumen,
}: LbDonutChartProps) {
  const tituloId = `lb-donut-${titulo
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
  const descId = `${tituloId}-desc`;

  const segmentosPositivos = segmentos.filter((seg) => seg.valorNumerico > 0);

  const descripcionValores = segmentos
    .map((seg) => `${seg.etiqueta}: ${seg.porcentajeTexto} (${seg.valorTexto})`)
    .join("; ");

  const ariaLabel = ariaResumen
    ? `${titulo}. ${ariaResumen}. ${descripcionValores}`
    : `${titulo}. Total: ${centroValor}. ${descripcionValores || "Sin posiciones"}`;

  const viewWidth = 600;
  const viewHeight = 300;
  const cx = 300;
  const cy = 150;
  const radioExterno = 84;
  const radioInterno = 52;

  const slices = calcularSlices(segmentosPositivos, paleta, cx, cy, radioExterno, viewHeight);

  return (
    <div className="lb-chart-card">
      <h3 className="lb-chart-title lb-chart-title--compact">{titulo}</h3>

      {slices.length === 0 ? (
        <div className="lb-chart-empty" role="img" aria-label={ariaLabel}>
          Sin posiciones para mostrar en este gráfico.
        </div>
      ) : (
        <div className="lb-chart-svg-wrap">
          <svg
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            role="img"
            aria-label={ariaLabel}
            className="lb-chart-svg"
          >
            <title id={tituloId}>{titulo}</title>
            <desc id={descId}>{ariaLabel}</desc>

            {slices.map((slice) =>
              slice.esCirculoCompleto ? (
                <circle
                  key={slice.id}
                  cx={cx}
                  cy={cy}
                  r={radioExterno}
                  fill={slice.fill}
                  stroke="var(--color-surface)"
                  strokeWidth="2"
                />
              ) : (
                <path
                  key={slice.id}
                  d={slice.pathD}
                  fill={slice.fill}
                  stroke="var(--color-surface)"
                  strokeWidth="2"
                />
              ),
            )}

            <circle cx={cx} cy={cy} r={radioInterno} fill="var(--color-surface)" />
            <text x={cx} y={cy - 4} textAnchor="middle" className="lb-chart-donut-center-label">
              {centroLabel}
            </text>
            <text x={cx} y={cy + 14} textAnchor="middle" className="lb-chart-donut-center-value">
              {centroValor}
            </text>

            {slices.map((slice) => {
              const puntosLinea = `${slice.ex.toFixed(1)},${slice.ey.toFixed(1)} ${slice.midX.toFixed(1)},${slice.labelY.toFixed(1)} ${slice.lx.toFixed(1)},${slice.labelY.toFixed(1)}`;
              const yPrimeraLinea =
                slice.etiquetaLineas.length === 2 ? slice.labelY - 11 : slice.labelY - 2;
              const ySubtitulo =
                slice.etiquetaLineas.length === 2 ? slice.labelY + 18 : slice.labelY + 14;

              return (
                <g key={`label-${slice.id}`}>
                  <polyline points={puntosLinea} className="lb-chart-leader-line" />
                  <text
                    x={slice.tx}
                    y={yPrimeraLinea}
                    textAnchor={slice.anchor}
                    className="lb-chart-donut-label"
                  >
                    {slice.etiquetaLineas.map((linea, idx) => (
                      <tspan key={idx} x={slice.tx} dy={idx === 0 ? 0 : 14}>
                        {linea}
                      </tspan>
                    ))}
                  </text>
                  <text
                    x={slice.tx}
                    y={ySubtitulo}
                    textAnchor={slice.anchor}
                    className="lb-chart-donut-sub"
                  >
                    {slice.subtitulo}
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
