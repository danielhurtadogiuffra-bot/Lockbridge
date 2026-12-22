"use client";

import { useState } from "react";
import Link from "next/link";
import { formatearMontoCompacto, varianteBadgeEtapa } from "@/components/equipo";
import { LbAlert, LbBadge, LbSectionHeader } from "@/components/ui";
import { TEXTO_EN_SUPERVISION } from "@/lib/formalizacion";
import { ETIQUETA_ETAPA_OPERACION, type EtapaOperacionCodigo } from "@/lib/originacion";
import type {
  OperacionResumenFormalizacionDTO,
  PanelFormalizacionDTO,
  VistaFormalizacionOperacionDTO,
} from "@/server/formalizacion/types";
import { FormalizacionOperacionTab } from "./FormalizacionOperacionTab";
import "./formalizacion.css";

export interface FormalizacionPanelClientProps {
  panelInicial: PanelFormalizacionDTO;
}

/**
 * Panel principal de formalización con jerarquía fondo -> operación.
 */
export function FormalizacionPanelClient({ panelInicial }: FormalizacionPanelClientProps) {
  const [operacionesFondo, setOperacionesFondo] = useState<OperacionResumenFormalizacionDTO[]>(
    panelInicial.operacionesFondo,
  );
  const [vistaActiva, setVistaActiva] = useState<VistaFormalizacionOperacionDTO | null>(
    panelInicial.vistaActiva,
  );

  const fondoActivo = panelInicial.fondos.find((f) => f.id === panelInicial.fondoActivoId) ?? null;

  function actualizarResumenDesdeVista(nuevaVista: VistaFormalizacionOperacionDTO) {
    setVistaActiva(nuevaVista);
    setOperacionesFondo((prev) =>
      prev.map((op) =>
        op.id === nuevaVista.operacion.id
          ? {
              ...op,
              etapa: nuevaVista.operacion.etapa,
              estado: nuevaVista.operacion.estado,
              proximaAccion: nuevaVista.operacion.proximaAccion,
              itemsCompletos: nuevaVista.progreso.completos,
              itemsTotal: nuevaVista.progreso.total,
              todosCompletos: nuevaVista.progreso.todosCompletos,
              desembolsado:
                nuevaVista.desembolso !== null || nuevaVista.operacion.etapa === "DESEMBOLSADO",
              citaNotariaFecha: nuevaVista.expediente?.citaNotariaFecha ?? null,
            }
          : op,
      ),
    );
  }

  return (
    <div className="lb-fm-stack">
      <LbSectionHeader
        eyebrow="Equipo · Formalización"
        title="Formalización y desembolso"
        description="Selecciona primero el fondo y luego la operación para completar el checklist legal, coordinar la notaría y registrar el desembolso."
      />

      {panelInicial.fondos.length === 0 ? (
        <LbAlert variant="info" title="Sin fondos asignados">
          Aún no tienes fondos asignados para consultar formalizaciones.
        </LbAlert>
      ) : (
        <>
          <nav className="lb-fm-fund-strip" aria-label="Fondos disponibles para formalización">
            {panelInicial.fondos.map((fondo) => {
              const activo = fondo.id === panelInicial.fondoActivoId;
              return (
                <Link
                  key={fondo.id}
                  href={`/equipo/formalizacion?fondo=${encodeURIComponent(fondo.id)}`}
                  className={activo ? "lb-fm-fund-pill lb-fm-fund-pill--active" : "lb-fm-fund-pill"}
                  aria-current={activo ? "page" : undefined}
                >
                  <span className="lb-fm-fund-pill-copy">
                    <span className="lb-fm-fund-pill-title">{fondo.nombre}</span>
                    <span className="lb-fm-fund-pill-sub">
                      {fondo.codigo} · {fondo.moneda} · {fondo.totalOperaciones}{" "}
                      {fondo.totalOperaciones === 1 ? "op." : "ops."}
                    </span>
                  </span>
                  <span
                    className="lb-fm-fund-count"
                    aria-label={`${fondo.enFormalizacion} en formalización`}
                  >
                    {fondo.enFormalizacion}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="lb-fm-workspace">
            <aside
              className="lb-fm-op-rail"
              aria-label={`Operaciones de ${fondoActivo?.nombre ?? "este fondo"}`}
            >
              <div>
                <p className="lb-fm-eyebrow">Operaciones del fondo</p>
                <p className="lb-fm-card-sub">
                  {fondoActivo?.nombre ?? "—"} · {operacionesFondo.length}{" "}
                  {operacionesFondo.length === 1 ? "operación" : "operaciones"}
                </p>
              </div>

              {operacionesFondo.length === 0 ? (
                <p className="lb-fm-card-sub">
                  No hay operaciones registradas en este fondo todavía.
                </p>
              ) : (
                <div className="lb-fm-op-list">
                  {operacionesFondo.map((op) => {
                    const activa = op.id === panelInicial.operacionActivaId;
                    const etapa = op.etapa as EtapaOperacionCodigo;
                    return (
                      <Link
                        key={op.id}
                        href={`/equipo/formalizacion?fondo=${encodeURIComponent(op.fondoId)}&operacion=${encodeURIComponent(op.id)}`}
                        className={activa ? "lb-fm-op-item lb-fm-op-item--active" : "lb-fm-op-item"}
                        aria-current={activa ? "page" : undefined}
                      >
                        <span className="lb-fm-op-item-name">{op.nombre}</span>
                        <div className="lb-fm-op-item-meta">
                          <LbBadge
                            variant={op.desembolsado ? "success" : varianteBadgeEtapa(etapa)}
                          >
                            {op.desembolsado
                              ? TEXTO_EN_SUPERVISION
                              : (ETIQUETA_ETAPA_OPERACION[etapa] ?? op.etapa)}
                          </LbBadge>
                          <span>{formatearMontoCompacto(op.monto, op.moneda)}</span>
                        </div>
                        <span className="lb-fm-dl-label">
                          {op.itemsCompletos} de {op.itemsTotal} completos
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </aside>

            <section className="lb-fm-stack" aria-label="Detalle de formalización de la operación">
              {vistaActiva ? (
                <>
                  <div className="lb-fm-op-header">
                    <div>
                      <p className="lb-fm-eyebrow">
                        {vistaActiva.operacion.fondoNombre ?? "Fondo"} ·{" "}
                        {formatearMontoCompacto(
                          vistaActiva.operacion.monto,
                          vistaActiva.operacion.moneda,
                        )}
                      </p>
                      <h2 className="lb-fm-op-title">{vistaActiva.operacion.nombre}</h2>
                    </div>
                    <div className="lb-fm-actions">
                      <LbBadge
                        variant={
                          vistaActiva.estadoSupervision
                            ? "success"
                            : varianteBadgeEtapa(
                                vistaActiva.operacion.etapa as EtapaOperacionCodigo,
                              )
                        }
                      >
                        {vistaActiva.estadoSupervision
                          ? TEXTO_EN_SUPERVISION
                          : (ETIQUETA_ETAPA_OPERACION[
                              vistaActiva.operacion.etapa as EtapaOperacionCodigo
                            ] ?? vistaActiva.operacion.etapa)}
                      </LbBadge>
                      <Link
                        href={`/equipo/operaciones/${encodeURIComponent(vistaActiva.operacion.id)}?tab=formalizacion`}
                        className="lb-fm-link"
                      >
                        Abrir ficha completa →
                      </Link>
                    </div>
                  </div>

                  <FormalizacionOperacionTab
                    key={vistaActiva.operacion.id}
                    operacionId={vistaActiva.operacion.id}
                    vistaInicial={vistaActiva}
                    onVistaActualizada={actualizarResumenDesdeVista}
                  />
                </>
              ) : (
                <div className="lb-fm-card">
                  <p className="lb-fm-card-sub">
                    Selecciona una operación del fondo para revisar su checklist de formalización.
                  </p>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
