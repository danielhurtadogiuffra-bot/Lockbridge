import Link from "next/link";
import { LbBadge } from "@/components/ui";
import { ETIQUETA_ETAPA_OPERACION } from "@/lib/originacion";
import type { OperacionListaItemDTO } from "@/server/originacion/types";
import { formatearMontoCompacto, varianteBadgeEtapa } from "./formato";

export interface OperacionesFondoRailProps {
  fondoParam: string;
  fondoNombre: string;
  operaciones: readonly OperacionListaItemDTO[];
  operacionActivaId?: string | null;
  enResumenFondo?: boolean;
  puedeEditar: boolean;
}

/**
 * Panel persistente de operaciones del fondo para saltar directamente entre
 * operaciones sin vista de columnas por etapa.
 */
export function OperacionesFondoRail({
  fondoParam,
  fondoNombre,
  operaciones,
  operacionActivaId,
  enResumenFondo = false,
  puedeEditar,
}: OperacionesFondoRailProps) {
  return (
    <aside className="lb-eq-rail" aria-label={`Operaciones de ${fondoNombre}`}>
      <div className="lb-eq-rail-header">
        <span className="lb-eq-rail-eyebrow">Operaciones del fondo</span>
        <span className="lb-eq-rail-title">{fondoNombre}</span>
      </div>

      <Link
        href={`/equipo?fondo=${encodeURIComponent(fondoParam)}`}
        className={enResumenFondo ? "lb-eq-rail-item lb-eq-rail-item--active" : "lb-eq-rail-item"}
        aria-current={enResumenFondo ? "page" : undefined}
      >
        <span className="lb-eq-rail-item-name">Resumen del fondo</span>
        <span className="lb-eq-rail-item-meta">
          <span>
            {operaciones.length} {operaciones.length === 1 ? "operación" : "operaciones"}
          </span>
        </span>
      </Link>

      <div className="lb-eq-rail-list">
        {operaciones.length === 0 ? (
          <div className="lb-eq-rail-empty">
            No hay operaciones registradas en este fondo todavía.
          </div>
        ) : (
          operaciones.map((op) => {
            const activa = operacionActivaId === op.id;
            return (
              <Link
                key={op.id}
                href={`/equipo/operaciones/${encodeURIComponent(op.id)}`}
                className={activa ? "lb-eq-rail-item lb-eq-rail-item--active" : "lb-eq-rail-item"}
                aria-current={activa ? "page" : undefined}
              >
                <div className="lb-eq-rail-item-top">
                  <span className="lb-eq-rail-item-name">{op.nombre}</span>
                </div>
                <div className="lb-eq-rail-item-meta">
                  <LbBadge variant={varianteBadgeEtapa(op.etapa)}>
                    {ETIQUETA_ETAPA_OPERACION[op.etapa]}
                  </LbBadge>
                  <span>{formatearMontoCompacto(op.monto, op.moneda)}</span>
                </div>
                {op.diasEnEtapa !== null ? (
                  <div className="lb-eq-rail-item-meta">
                    <span className={op.alertaRetraso ? "lb-eq-rail-alert" : undefined}>
                      {op.diasEnEtapa} {op.diasEnEtapa === 1 ? "día" : "días"} en etapa
                    </span>
                  </div>
                ) : null}
              </Link>
            );
          })
        )}
      </div>

      {puedeEditar ? (
        <Link
          href={`/equipo/nueva-operacion?fondo=${encodeURIComponent(fondoParam)}`}
          className="lb-eq-rail-new"
        >
          + Nueva operación
        </Link>
      ) : null}
    </aside>
  );
}
