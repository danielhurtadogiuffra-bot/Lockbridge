"use client";

import { useState } from "react";
import {
  LbAlert,
  LbBadge,
  LbButton,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
  type LbBadgeVariant,
} from "@/components/ui";
import {
  type BandejaCumplimientoDTO,
  type DecisionCumplimiento,
  type NivelRiesgoPlaft,
  PESTANAS_BANDEJA_CUMPLIMIENTO,
  type ResultadoIdentidad,
  formatearFechaHoraCumplimiento,
} from "@/lib/cumplimiento";

interface BandejaCumplimientoClientProps {
  datosIniciales: BandejaCumplimientoDTO;
}

function varianteDecision(decision: DecisionCumplimiento): LbBadgeVariant {
  switch (decision) {
    case "APROBADO":
      return "success";
    case "OBSERVADO":
      return "warning";
    case "RECHAZADO":
      return "danger";
    case "PENDIENTE":
      return "info";
  }
}

function varianteIdentidad(resultado: ResultadoIdentidad | null): LbBadgeVariant {
  switch (resultado) {
    case "VERIFICADA":
      return "success";
    case "OBSERVADA":
      return "warning";
    case "RECHAZADA":
      return "danger";
    default:
      return "neutral";
  }
}

function varianteRiesgo(nivel: NivelRiesgoPlaft): LbBadgeVariant {
  switch (nivel) {
    case "ALTO":
      return "danger";
    case "MEDIO":
      return "warning";
    case "BAJO":
      return "success";
  }
}

export function BandejaCumplimientoClient({ datosIniciales }: BandejaCumplimientoClientProps) {
  const [tabActiva, setTabActiva] = useState<DecisionCumplimiento>("PENDIENTE");
  const { items, conteos } = datosIniciales;

  const filtrados = items.filter((item) => item.decision === tabActiva);

  return (
    <div className="lb-cm-page">
      <section className="lb-cm-kpis" aria-label="Resumen de expedientes">
        <div className="lb-cm-kpi">
          <span className="lb-cm-kpi-label">Pendientes de revisión</span>
          <span className="lb-cm-kpi-value">{conteos.PENDIENTE}</span>
        </div>
        <div className="lb-cm-kpi">
          <span className="lb-cm-kpi-label">Observados</span>
          <span className="lb-cm-kpi-value lb-cm-kpi-value--warning">{conteos.OBSERVADO}</span>
        </div>
        <div className="lb-cm-kpi">
          <span className="lb-cm-kpi-label">Aprobados</span>
          <span className="lb-cm-kpi-value lb-cm-kpi-value--success">{conteos.APROBADO}</span>
        </div>
        <div className="lb-cm-kpi">
          <span className="lb-cm-kpi-label">Rechazados</span>
          <span className="lb-cm-kpi-value lb-cm-kpi-value--danger">{conteos.RECHAZADO}</span>
        </div>
      </section>

      <div className="lb-cm-tabs" role="tablist" aria-label="Filtrar expedientes por estado">
        {PESTANAS_BANDEJA_CUMPLIMIENTO.map((pestana) => {
          const activa = tabActiva === pestana.id;
          return (
            <button
              key={pestana.id}
              type="button"
              role="tab"
              aria-selected={activa}
              className={activa ? "lb-cm-tab lb-cm-tab--active" : "lb-cm-tab"}
              onClick={() => setTabActiva(pestana.id)}
            >
              <span>{pestana.etiqueta}</span>
              <span className="lb-cm-tab-count">{conteos[pestana.id]}</span>
            </button>
          );
        })}
      </div>

      {filtrados.length === 0 ? (
        <div className="lb-cm-card lb-cm-empty">
          <LbAlert variant="info" title="Sin expedientes en esta vista">
            No hay solicitudes de alta en estado{" "}
            {PESTANAS_BANDEJA_CUMPLIMIENTO.find((p) => p.id === tabActiva)?.etiqueta.toLowerCase()}.
          </LbAlert>
        </div>
      ) : (
        <>
          <div className="lb-cm-table-desktop">
            <LbTable
              title="Expedientes de alta"
              meta={`${filtrados.length} ${filtrados.length === 1 ? "expediente" : "expedientes"}`}
              caption="Bandeja de revisión de cumplimiento PLAFT"
              className="lb-cm-table"
            >
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Solicitante</LbTableHeaderCell>
                  <LbTableHeaderCell>Documento</LbTableHeaderCell>
                  <LbTableHeaderCell>Identidad</LbTableHeaderCell>
                  <LbTableHeaderCell>Listas y riesgo</LbTableHeaderCell>
                  <LbTableHeaderCell>Estado y fecha</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {filtrados.map((item) => (
                  <LbTableRow key={item.id}>
                    <LbTableCell strong wrap>
                      {item.solicitanteNombre}
                      <span className="lb-cm-cell-sub">{item.solicitanteCorreo}</span>
                    </LbTableCell>
                    <LbTableCell wrap>
                      {item.tipoDocumento ?? "—"} {item.documentoEnmascarado}
                      {item.esPepDeclarado || item.esPepVerificado ? (
                        <span className="lb-cm-cell-sub">PEP señalado</span>
                      ) : null}
                    </LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={varianteIdentidad(item.resultadoIdentidad)}>
                        {item.etiquetaIdentidad}
                      </LbBadge>
                    </LbTableCell>
                    <LbTableCell wrap>
                      <LbBadge variant={varianteRiesgo(item.nivelRiesgo)}>
                        Riesgo {item.etiquetaNivelRiesgo.toLowerCase()}
                      </LbBadge>
                      <span className="lb-cm-cell-sub">{item.etiquetaListasControl}</span>
                    </LbTableCell>
                    <LbTableCell wrap>
                      <LbBadge variant={varianteDecision(item.decision)}>
                        {item.etiquetaDecision}
                      </LbBadge>
                      <span className="lb-cm-cell-sub">
                        {formatearFechaHoraCumplimiento(item.revisadoEn ?? item.createdAt)}
                      </span>
                    </LbTableCell>
                    <LbTableCell align="right">
                      <LbButton
                        href={`/backoffice/cumplimiento/${encodeURIComponent(item.id)}`}
                        variant="secondary"
                        size="sm"
                        ariaLabel={`Revisar expediente de ${item.solicitanteNombre}`}
                      >
                        Revisar
                      </LbButton>
                    </LbTableCell>
                  </LbTableRow>
                ))}
              </LbTableBody>
            </LbTable>
          </div>

          <div className="lb-cm-cards-mobile" aria-label="Expedientes de alta">
            {filtrados.map((item) => (
              <article key={item.id} className="lb-cm-mobile-card">
                <div className="lb-cm-mobile-card-head">
                  <div className="lb-cm-card-head-copy">
                    <strong className="lb-cm-mobile-name">{item.solicitanteNombre}</strong>
                    <span className="lb-cm-cell-sub">{item.solicitanteCorreo}</span>
                  </div>
                  <LbBadge variant={varianteDecision(item.decision)}>
                    {item.etiquetaDecision}
                  </LbBadge>
                </div>

                <dl className="lb-cm-mobile-dl">
                  <div className="lb-cm-mobile-dl-item">
                    <dt>Documento</dt>
                    <dd>
                      {item.tipoDocumento ?? "—"} {item.documentoEnmascarado}
                      {item.esPepDeclarado || item.esPepVerificado ? " · PEP" : ""}
                    </dd>
                  </div>
                  <div className="lb-cm-mobile-dl-item">
                    <dt>Identidad</dt>
                    <dd>
                      <LbBadge variant={varianteIdentidad(item.resultadoIdentidad)}>
                        {item.etiquetaIdentidad}
                      </LbBadge>
                    </dd>
                  </div>
                  <div className="lb-cm-mobile-dl-item">
                    <dt>Listas y riesgo</dt>
                    <dd>
                      <LbBadge variant={varianteRiesgo(item.nivelRiesgo)}>
                        Riesgo {item.etiquetaNivelRiesgo.toLowerCase()}
                      </LbBadge>
                      <span className="lb-cm-cell-sub">{item.etiquetaListasControl}</span>
                    </dd>
                  </div>
                  <div className="lb-cm-mobile-dl-item">
                    <dt>Fecha</dt>
                    <dd>{formatearFechaHoraCumplimiento(item.revisadoEn ?? item.createdAt)}</dd>
                  </div>
                </dl>

                <LbButton
                  href={`/backoffice/cumplimiento/${encodeURIComponent(item.id)}`}
                  variant="secondary"
                  size="sm"
                  fullWidth
                  ariaLabel={`Revisar expediente de ${item.solicitanteNombre}`}
                >
                  Revisar
                </LbButton>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
