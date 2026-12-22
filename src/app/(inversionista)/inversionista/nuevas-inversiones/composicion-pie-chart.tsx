import {
  formatearMontoCatalogo,
  formatearPorcentajeCatalogo,
  type ResultadoComposicionFondo,
} from "@/lib/catalogo";

const COLORES_CHART = [
  "var(--color-chart-1)",
  "var(--color-chart-4)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-5)",
] as const;

interface SlicePie {
  operacionId: string;
  pathD: string;
  color: string;
  esCirculoCompleto: boolean;
}

function puntoEnArco(cx: number, cy: number, radio: number, angulo: number): [number, number] {
  return [cx + radio * Math.cos(angulo), cy + radio * Math.sin(angulo)];
}

function calcularSlices(composicion: ResultadoComposicionFondo): SlicePie[] {
  const cx = 120;
  const cy = 120;
  const radio = 96;
  const segmentos = composicion.segmentos;

  if (segmentos.length === 0) {
    return [];
  }

  let anguloActual = -Math.PI / 2;

  return segmentos.map((seg, indice) => {
    const pct = Number.parseFloat(seg.porcentaje);
    const fraccion = Number.isFinite(pct) ? Math.max(pct, 0) / 100 : 0;
    const esCirculoCompleto = segmentos.length === 1 || fraccion >= 0.9999;
    const anguloFin = anguloActual + fraccion * Math.PI * 2;
    const arcoGrande = anguloFin - anguloActual > Math.PI ? 1 : 0;

    const [x0, y0] = puntoEnArco(cx, cy, radio, anguloActual);
    const [x1, y1] = puntoEnArco(cx, cy, radio, anguloFin);
    const pathD = `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${radio} ${radio} 0 ${arcoGrande} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;

    anguloActual = anguloFin;

    return {
      operacionId: seg.operacionId,
      pathD,
      color: COLORES_CHART[indice % COLORES_CHART.length] ?? "var(--color-chart-1)",
      esCirculoCompleto,
    };
  });
}

export interface ComposicionPieChartProps {
  composicion: ResultadoComposicionFondo;
  nombreFondo: string;
}

export function ComposicionPieChart({ composicion, nombreFondo }: ComposicionPieChartProps) {
  const slices = calcularSlices(composicion);

  if (composicion.segmentos.length === 0) {
    return (
      <p className="lb-cat-empty-text">
        Aún no hay operaciones desembolsadas o vigentes publicables en la moneda del fondo.
      </p>
    );
  }

  const descripcion = composicion.segmentos
    .map(
      (seg) =>
        `${seg.nombre}: ${formatearPorcentajeCatalogo(seg.porcentaje)} (${formatearMontoCatalogo(seg.monto, seg.moneda)})`,
    )
    .join("; ");

  const ariaLabel = `Composición del fondo ${nombreFondo}. Total ${formatearMontoCatalogo(composicion.totalMonto, composicion.moneda)}. ${descripcion}`;

  return (
    <div className="lb-cat-pie-layout">
      <svg viewBox="0 0 240 240" className="lb-cat-pie-svg" role="img" aria-label={ariaLabel}>
        <title>{`Composición del fondo ${nombreFondo}`}</title>
        <desc>{ariaLabel}</desc>

        {slices.map((slice) =>
          slice.esCirculoCompleto ? (
            <circle
              key={slice.operacionId}
              cx={120}
              cy={120}
              r={96}
              fill={slice.color}
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
          ) : (
            <path
              key={slice.operacionId}
              d={slice.pathD}
              fill={slice.color}
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
          ),
        )}

        <circle cx={120} cy={120} r={54} fill="var(--color-surface)" />
        <text x={120} y={114} textAnchor="middle" className="lb-cat-pie-center-label">
          Total cartera
        </text>
        <text x={120} y={132} textAnchor="middle" className="lb-cat-pie-center-value">
          {formatearMontoCatalogo(composicion.totalMonto, composicion.moneda, 0)}
        </text>
      </svg>

      <table className="lb-cat-pie-legend" aria-label="Detalle de composición por operación">
        <thead>
          <tr>
            <th scope="col">Operación</th>
            <th scope="col" className="lb-cat-num">
              Monto
            </th>
            <th scope="col" className="lb-cat-num">
              %
            </th>
          </tr>
        </thead>
        <tbody>
          {composicion.segmentos.map((seg, idx) => (
            <tr key={seg.operacionId}>
              <td>
                <div className="lb-cat-swatch-cell">
                  <span
                    className={`lb-cat-swatch lb-cat-swatch--${idx % COLORES_CHART.length}`}
                    aria-hidden="true"
                  />
                  <span>{seg.nombre}</span>
                </div>
              </td>
              <td className="lb-cat-num">{formatearMontoCatalogo(seg.monto, seg.moneda, 0)}</td>
              <td className="lb-cat-num">{formatearPorcentajeCatalogo(seg.porcentaje)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lb-cat-footnote">
        Suma de composición: {formatearPorcentajeCatalogo(composicion.sumaPorcentajes)}. Solo se
        muestra distribución por operación, sin datos de otros partícipes.
      </p>
    </div>
  );
}
