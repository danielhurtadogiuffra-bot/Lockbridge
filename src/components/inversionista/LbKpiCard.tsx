import "./inversionista.css";

export interface LbKpiCardProps {
  etiqueta: string;
  valor: string;
  detalle: string;
  tonoValor?: "neutral" | "positivo";
  tonoDetalle?: "neutral" | "positivo";
}

export function LbKpiCard({
  etiqueta,
  valor,
  detalle,
  tonoValor = "neutral",
  tonoDetalle = "neutral",
}: LbKpiCardProps) {
  const claseValor =
    tonoValor === "positivo" ? "lb-kpi-value lb-kpi-value--positive" : "lb-kpi-value";
  const claseDetalle =
    tonoDetalle === "positivo" ? "lb-kpi-detail lb-kpi-detail--positive" : "lb-kpi-detail";

  return (
    <article className="lb-kpi-card">
      <span className="lb-kpi-label">{etiqueta}</span>
      <span className={claseValor}>{valor}</span>
      <span className={claseDetalle}>{detalle}</span>
    </article>
  );
}
