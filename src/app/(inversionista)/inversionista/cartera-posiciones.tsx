"use client";

import Link from "next/link";
import { useState } from "react";
import type { EstadoFondoCodigo } from "@/lib/fondos";

export interface PosicionFilaVM {
  suscripcionId: string;
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  moneda: "PEN" | "USD";
  tipoRentaEtiqueta: string;
  aporteTexto: string;
  valorActualTexto: string;
  tasaTexto: string;
  cuotasTexto: string;
  estado: EstadoFondoCodigo;
  estadoEtiqueta: string;
}

type FiltroEstado = "TODAS" | "ACTIVO" | "EN_CAPTACION" | "LIQUIDADO";

interface PestanaFiltro {
  id: FiltroEstado;
  etiqueta: string;
}

const PESTANAS: readonly PestanaFiltro[] = [
  { id: "TODAS", etiqueta: "Todas" },
  { id: "ACTIVO", etiqueta: "Activo" },
  { id: "EN_CAPTACION", etiqueta: "En captación" },
  { id: "LIQUIDADO", etiqueta: "Liquidado" },
];

export interface CarteraPosicionesProps {
  posiciones: readonly PosicionFilaVM[];
}

function claseBadgeEstado(estado: EstadoFondoCodigo): string {
  switch (estado) {
    case "ACTIVO":
      return "lb-inv-badge lb-inv-badge--activo";
    case "EN_CAPTACION":
      return "lb-inv-badge lb-inv-badge--en_captacion";
    case "EN_LIQUIDACION":
      return "lb-inv-badge lb-inv-badge--en_liquidacion";
    case "LIQUIDADO":
      return "lb-inv-badge lb-inv-badge--liquidado";
  }
}

export function CarteraPosiciones({ posiciones }: CarteraPosicionesProps) {
  const [filtro, setFiltro] = useState<FiltroEstado>("TODAS");

  const posicionesFiltradas =
    filtro === "TODAS" ? posiciones : posiciones.filter((posicion) => posicion.estado === filtro);

  const contarPorFiltro = (id: FiltroEstado): number => {
    if (id === "TODAS") {
      return posiciones.length;
    }
    return posiciones.filter((posicion) => posicion.estado === id).length;
  };

  return (
    <section className="lb-inv-table-panel" aria-labelledby="lb-inv-posiciones-titulo">
      <div className="lb-inv-table-head">
        <h2 id="lb-inv-posiciones-titulo" className="lb-inv-section-title">
          Mis inversiones
        </h2>

        <div className="lb-inv-tabs" role="tablist" aria-label="Filtrar inversiones por estado">
          {PESTANAS.map((pestana) => {
            const activa = filtro === pestana.id;
            const cantidad = contarPorFiltro(pestana.id);
            return (
              <button
                key={pestana.id}
                type="button"
                role="tab"
                id={`tab-estado-${pestana.id}`}
                aria-selected={activa}
                aria-controls="panel-posiciones"
                onClick={() => setFiltro(pestana.id)}
                className={activa ? "lb-inv-tab lb-inv-tab--active" : "lb-inv-tab"}
              >
                {pestana.etiqueta} ({cantidad})
              </button>
            );
          })}
        </div>
      </div>

      <div
        id="panel-posiciones"
        role="tabpanel"
        aria-labelledby={`tab-estado-${filtro}`}
        className="lb-inv-table-scroll"
      >
        {posicionesFiltradas.length === 0 ? (
          <div className="lb-inv-table-empty">
            No tienes posiciones en estado{" "}
            {PESTANAS.find((pestana) => pestana.id === filtro)?.etiqueta.toLowerCase() ??
              "seleccionado"}
            .
          </div>
        ) : (
          <table className="lb-inv-table">
            <thead>
              <tr>
                <th>Fondo</th>
                <th>Tipo</th>
                <th className="lb-inv-num">Aporte</th>
                <th className="lb-inv-num">Valor actual</th>
                <th>Tasa objetivo</th>
                <th className="lb-inv-num">Cuotas</th>
                <th>Estado</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {posicionesFiltradas.map((posicion) => (
                <tr key={posicion.suscripcionId}>
                  <td>
                    <span className="lb-inv-fund-name">{posicion.fondoNombre}</span>
                    <span className="lb-inv-fund-meta">
                      {posicion.fondoCodigo} · {posicion.moneda}
                    </span>
                  </td>
                  <td>{posicion.tipoRentaEtiqueta}</td>
                  <td className="lb-inv-num">{posicion.aporteTexto}</td>
                  <td className="lb-inv-num">{posicion.valorActualTexto}</td>
                  <td>{posicion.tasaTexto}</td>
                  <td className="lb-inv-num">{posicion.cuotasTexto}</td>
                  <td>
                    <span className={claseBadgeEstado(posicion.estado)}>
                      {posicion.estadoEtiqueta}
                    </span>
                  </td>
                  <td>
                    <Link
                      href={`/inversionista/one-sheet?fondo=${encodeURIComponent(posicion.fondoId)}`}
                      className="lb-inv-table-link"
                      aria-label={`Ver One Sheet de ${posicion.fondoNombre}`}
                    >
                      One Sheet →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
