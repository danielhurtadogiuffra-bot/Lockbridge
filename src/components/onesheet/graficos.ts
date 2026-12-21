import type { BarraOneSheetEditable, ComposicionOperacionVista } from "../../lib/onesheet";
import { formatearMonedaCompacta } from "../../lib/onesheet";

export const TOKENS_COLOR_GRAFICO = [
  "var(--color-chart-1)",
  "var(--color-chart-4)",
  "var(--color-chart-3)",
  "var(--color-chart-2)",
  "var(--color-chart-5)",
] as const;

export interface BarraGeometria {
  mes: string;
  mensual: number;
  acumulado: number;
  mensualTexto: string;
  acumuladoTexto: string;
  alturaPct: number;
  posicionAcumPct: number;
}

export interface SliceTortaGeometria {
  operacionId: string;
  nombre: string;
  nombreCorto: string;
  subtitulo: string;
  porcentajeTexto: string;
  fill: string;
  d: string;
  polylinePoints: string;
  tx: number;
  ty: number;
  ty2: number;
  anchor: "start" | "end";
}

function recortarEtiqueta(texto: string, maxLargo = 26): string {
  const limpio = texto.trim();
  if (limpio.length <= maxLargo) {
    return limpio;
  }
  return `${limpio.slice(0, maxLargo - 1).trimEnd()}…`;
}

function formatearValorBarra(valor: number): string {
  if (Number.isInteger(valor)) {
    return String(valor);
  }
  return valor.toFixed(1);
}

export function calcularGeometriaBarras(
  barras: readonly BarraOneSheetEditable[],
): BarraGeometria[] {
  if (barras.length === 0) {
    return [];
  }

  const maxMensual = Math.max(...barras.map((b) => b.mensual), 1);
  const maxAcumulado = Math.max(...barras.map((b) => b.acumulado), 1);

  return barras.map((barra) => ({
    mes: barra.mes,
    mensual: barra.mensual,
    acumulado: barra.acumulado,
    mensualTexto: formatearValorBarra(barra.mensual),
    acumuladoTexto: formatearValorBarra(barra.acumulado),
    alturaPct: Math.max(4, Math.round((barra.mensual / maxMensual) * 100)),
    posicionAcumPct: Math.round((barra.acumulado / maxAcumulado) * 100),
  }));
}

export function calcularGeometriaTorta(
  operaciones: readonly ComposicionOperacionVista[],
  cx = 400,
  cy = 155,
  r = 108,
  altoLienzo = 310,
): SliceTortaGeometria[] {
  const validas = operaciones
    .map((op) => ({
      op,
      valor: Number(op.monto),
      pct: Number(op.porcentaje),
    }))
    .filter((item) => Number.isFinite(item.valor) && item.valor > 0);

  const total = validas.reduce((acc, item) => acc + item.valor, 0);
  if (total <= 0 || validas.length === 0) {
    return [];
  }

  const puntoEnCirculo = (angulo: number, radio: number): [number, number] => [
    cx + radio * Math.cos(angulo),
    cy + radio * Math.sin(angulo),
  ];

  let anguloInicio = -Math.PI / 2;

  const crudos = validas.map((item, idx) => {
    const fraccion = item.valor / total;
    const anguloFin = anguloInicio + fraccion * Math.PI * 2;
    const mid = (anguloInicio + anguloFin) / 2;
    const esCirculoCompleto = validas.length === 1 || fraccion >= 0.9999;

    let d: string;
    if (esCirculoCompleto) {
      d = [
        `M ${cx} ${cy - r}`,
        `A ${r} ${r} 0 1 1 ${cx} ${cy + r}`,
        `A ${r} ${r} 0 1 1 ${cx} ${cy - r}`,
        "Z",
      ].join(" ");
    } else {
      const [x0, y0] = puntoEnCirculo(anguloInicio, r);
      const [x1, y1] = puntoEnCirculo(anguloFin, r);
      const arcoMayor = anguloFin - anguloInicio > Math.PI ? 1 : 0;
      d = `M ${cx} ${cy} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${arcoMayor} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
    }

    const ex = puntoEnCirculo(mid, r - 6);
    const ey = puntoEnCirculo(mid, r + 14);
    const derecha = Math.cos(mid) >= 0;
    const fill = TOKENS_COLOR_GRAFICO[idx % TOKENS_COLOR_GRAFICO.length] ?? "var(--color-chart-1)";
    const pctTexto = `${item.op.porcentaje} %`;
    const subtitulo = `${formatearMonedaCompacta(item.op.monto, item.op.moneda)} · ${pctTexto}`;

    anguloInicio = anguloFin;

    return {
      operacionId: item.op.operacionId,
      nombre: item.op.nombre,
      nombreCorto: recortarEtiqueta(item.op.nombre, 26),
      subtitulo,
      porcentajeTexto: pctTexto,
      fill,
      d,
      derecha,
      ex,
      ey,
      ly: ey[1],
    };
  });

  for (const ladoDerecho of [true, false]) {
    const grupo = crudos
      .filter((slice) => slice.derecha === ladoDerecho)
      .sort((a, b) => a.ly - b.ly);

    for (let i = 1; i < grupo.length; i += 1) {
      const actual = grupo[i];
      const previo = grupo[i - 1];
      if (actual && previo && actual.ly - previo.ly < 40) {
        actual.ly = previo.ly + 40;
      }
    }

    const ultimo = grupo[grupo.length - 1];
    const excesoInferior = ultimo ? ultimo.ly - (altoLienzo - 28) : 0;
    if (excesoInferior > 0) {
      for (const slice of grupo) {
        slice.ly -= excesoInferior;
      }
    }

    const primero = grupo[0];
    const excesoSuperior = primero ? 26 - primero.ly : 0;
    if (excesoSuperior > 0) {
      for (const slice of grupo) {
        slice.ly += excesoSuperior;
      }
    }
  }

  return crudos.map((slice) => {
    const lx = slice.derecha ? cx + r + 26 : cx - r - 26;
    const points = [
      `${slice.ex[0].toFixed(1)},${slice.ex[1].toFixed(1)}`,
      `${slice.ey[0].toFixed(1)},${slice.ly.toFixed(1)}`,
      `${lx},${slice.ly.toFixed(1)}`,
    ].join(" ");

    return {
      operacionId: slice.operacionId,
      nombre: slice.nombre,
      nombreCorto: slice.nombreCorto,
      subtitulo: slice.subtitulo,
      porcentajeTexto: slice.porcentajeTexto,
      fill: slice.fill,
      d: slice.d,
      polylinePoints: points,
      tx: slice.derecha ? lx + 6 : lx - 6,
      ty: slice.ly - 3,
      ty2: slice.ly + 13,
      anchor: slice.derecha ? "start" : "end",
    };
  });
}
