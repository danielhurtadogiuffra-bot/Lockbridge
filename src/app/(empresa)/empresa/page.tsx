import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LbAlert, LbBadge, type LbBadgeVariant } from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import {
  ETIQUETA_ETAPA_EMPRESA,
  ETIQUETA_TIPO_OPERACION_EMPRESA,
  type EtapaOperacionEmpresa,
  formatearFechaEmpresa,
  formatearMontoEmpresa,
  servicioEmpresa,
} from "@/server/empresa";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Mis operaciones",
  description: "Carga de información solicitada y reportes mensuales de tus operaciones.",
};

function varianteEtapa(etapa: EtapaOperacionEmpresa): LbBadgeVariant {
  switch (etapa) {
    case "DESEMBOLSADO":
      return "success";
    case "FORMALIZACION":
      return "warning";
    case "EVALUACION":
    case "COMITE":
    case "INFORMACION":
      return "info";
    case "PROSPECTO":
      return "neutral";
  }
}

export default async function EmpresaInicioPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/empresa");
  }
  if (!puede(usuario, "portal:empresa")) {
    redirect("/acceso-denegado");
  }

  const panel = await servicioEmpresa.obtenerPanelEmpresa(usuario);

  return (
    <>
      <header className="lb-emp-header">
        <div className="lb-emp-header-text">
          <span className="lb-emp-eyebrow">Portal de originador</span>
          <h1 className="lb-emp-title">Mis operaciones</h1>
          <p className="lb-emp-subtitle">
            {panel.originador
              ? `${panel.originador.razonSocial} · RUC ${panel.originador.ruc}`
              : "Sube los documentos solicitados y los reportes mensuales de tus operaciones."}
          </p>
        </div>
      </header>

      {!panel.vinculado ? (
        <LbAlert variant="warning" title="Cuenta pendiente de vinculación">
          Tu acceso aún no está asociado a una empresa originadora. Comunícate con tu ejecutivo de
          Lockbridge para habilitar tus operaciones.
        </LbAlert>
      ) : (
        <>
          <section className="lb-emp-kpi-grid" aria-label="Resumen de pendientes y reportes">
            <div className="lb-emp-kpi-card">
              <span className="lb-emp-kpi-label">Operaciones activas</span>
              <span className="lb-emp-kpi-value">{panel.resumen.totalOperaciones}</span>
              <span className="lb-emp-kpi-hint">Asignadas a tu empresa</span>
            </div>
            <div className="lb-emp-kpi-card">
              <span className="lb-emp-kpi-label">Ítems pendientes</span>
              <span className="lb-emp-kpi-value">{panel.resumen.itemsPendientes}</span>
              <span className="lb-emp-kpi-hint">Por cargar</span>
            </div>
            <div className="lb-emp-kpi-card">
              <span className="lb-emp-kpi-label">Ítems observados</span>
              <span
                className={
                  panel.resumen.itemsObservados > 0
                    ? "lb-emp-kpi-value lb-emp-kpi-value--warning"
                    : "lb-emp-kpi-value"
                }
              >
                {panel.resumen.itemsObservados}
              </span>
              <span className="lb-emp-kpi-hint">Requieren subsanación</span>
            </div>
            <div className="lb-emp-kpi-card">
              <span className="lb-emp-kpi-label">Reportes mensuales</span>
              <span className="lb-emp-kpi-value">{panel.resumen.reportesMensuales}</span>
              <span className="lb-emp-kpi-hint">Registrados en plataforma</span>
            </div>
          </section>

          <section className="lb-emp-panel" aria-labelledby="titulo-lista-operaciones">
            <div className="lb-emp-panel-head">
              <div>
                <h2 id="titulo-lista-operaciones" className="lb-emp-panel-title">
                  Operaciones de tu empresa
                </h2>
                <p className="lb-emp-panel-desc">
                  Ingresa a cada operación para cargar los documentos solicitados, consultar
                  observaciones y enviar reportes mensuales.
                </p>
              </div>
            </div>

            {panel.operaciones.length === 0 ? (
              <div className="lb-emp-empty">
                <strong>Aún no tienes operaciones registradas.</strong>
                <p>
                  Cuando Lockbridge habilite una operación para tu empresa, podrás verla aquí junto
                  con la lista de información requerida.
                </p>
              </div>
            ) : (
              <table className="lb-emp-table">
                <thead>
                  <tr>
                    <th>Operación</th>
                    <th>Estado</th>
                    <th className="lb-emp-num">Monto</th>
                    <th>Solicitud de información</th>
                    <th className="lb-emp-num">Reportes</th>
                    <th>Actualizado</th>
                    <th className="lb-emp-num">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {panel.operaciones.map((op) => (
                    <tr key={op.id}>
                      <td data-label="Operación">
                        <span className="lb-emp-cell-title">{op.nombre}</span>
                        <span className="lb-emp-cell-sub">
                          {ETIQUETA_TIPO_OPERACION_EMPRESA[op.tipo]}
                        </span>
                      </td>
                      <td data-label="Estado">
                        <LbBadge variant={varianteEtapa(op.etapa)}>
                          {ETIQUETA_ETAPA_EMPRESA[op.etapa]}
                        </LbBadge>
                      </td>
                      <td data-label="Monto" className="lb-emp-num">
                        {formatearMontoEmpresa(op.monto, op.moneda)}
                      </td>
                      <td data-label="Solicitud de información">
                        <div className="lb-emp-status-row">
                          <LbBadge variant={op.itemsObservados > 0 ? "danger" : "neutral"}>
                            {op.itemsObservados}{" "}
                            {op.itemsObservados === 1 ? "observado" : "observados"}
                          </LbBadge>
                          <LbBadge variant={op.itemsPendientes > 0 ? "warning" : "success"}>
                            {op.itemsPendientes}{" "}
                            {op.itemsPendientes === 1 ? "pendiente" : "pendientes"}
                          </LbBadge>
                        </div>
                        <span className="lb-emp-cell-sub">
                          {op.itemsEntregados} en revisión · {op.itemsAprobados} aprobados
                        </span>
                      </td>
                      <td data-label="Reportes" className="lb-emp-num">
                        {op.reportesTotal}
                      </td>
                      <td data-label="Actualizado">{formatearFechaEmpresa(op.updatedAt)}</td>
                      <td data-label="Acción" className="lb-emp-num">
                        <Link
                          href={`/empresa/operaciones/${encodeURIComponent(op.id)}`}
                          className="lb-emp-link"
                        >
                          Ver operación
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
