"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LbAlert, LbBadge, LbButton, LbSectionHeader } from "@/components/ui";
import {
  ETIQUETA_ESTADO_ALERTA,
  ETIQUETA_FUENTE_CAJA,
  ETIQUETA_TIPO_ALERTA,
  etiquetaTipoOperacionCorta,
  formatearFechaUiSupervision,
  formatearMonedaCompactaSupervision,
  formatearMonedaSupervision,
  formatearPorcentajeSupervision,
} from "@/lib/supervision";
import type {
  AlertaSupervisionDTO,
  PanelSupervisionDTO,
  ProyectoResumenSupervisionDTO,
  VistaProyectoSupervisionDTO,
} from "@/server/supervision/types";
import { SupervisionProyectoView } from "./SupervisionProyectoView";
import "./supervision.css";

export interface SupervisionPanelClientProps {
  panelInicial: PanelSupervisionDTO;
  rutaBase: string;
  apiBasePath: string;
  tabInicial?: string | null;
}

function extraerMensajeError(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    return data.error;
  }
  return fallback;
}

function textoProgresoProyecto(proyecto: ProyectoResumenSupervisionDTO): string {
  if (proyecto.tipo === "PRESTAMO") {
    return proyecto.cuotasTotal > 0
      ? `Cuota ${proyecto.cuotasPagadas} de ${proyecto.cuotasTotal}`
      : "Sin cronograma";
  }
  const partes: string[] = [];
  if (proyecto.avanceObraPct !== null) {
    partes.push(`Obra ${formatearPorcentajeSupervision(proyecto.avanceObraPct, 0)}`);
  }
  if (proyecto.unidadesVendidasPct !== null) {
    partes.push(`Ventas ${formatearPorcentajeSupervision(proyecto.unidadesVendidasPct, 0)}`);
  }
  return partes.length > 0 ? partes.join(" · ") : "Sin reporte de avance";
}

/**
 * Panel principal de supervisión con jerarquía fondo -> proyecto, resumen del fondo,
 * umbrales LTV configurables y tabla de alertas automáticas.
 * Reutilizado por `/equipo/supervision` y `/backoffice/supervision`.
 */
export function SupervisionPanelClient({
  panelInicial,
  rutaBase,
  apiBasePath,
  tabInicial,
}: SupervisionPanelClientProps) {
  const router = useRouter();
  const [fondos, setFondos] = useState(panelInicial.fondos);
  const [proyectosFondo, setProyectosFondo] = useState(panelInicial.proyectosFondo);
  const [alertasGlobales, setAlertasGlobales] = useState<AlertaSupervisionDTO[]>(
    panelInicial.alertasGlobales,
  );
  const [vistaProyecto, setVistaProyecto] = useState<VistaProyectoSupervisionDTO | null>(
    panelInicial.proyectoActivo,
  );

  const fondoActivo =
    fondos.find((f) => f.id === panelInicial.fondoActivoId) ?? panelInicial.fondoActivo;

  const [ltvAlertaInput, setLtvAlertaInput] = useState(
    fondoActivo?.configuracionLtv.ltvAlertaPct ?? "65.00",
  );
  const [ltvTopeInput, setLtvTopeInput] = useState(
    fondoActivo?.configuracionLtv.ltvTopePct ?? "75.00",
  );
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const totalAlertasActivas = alertasGlobales.filter((a) => a.estado === "ACTIVA").length;

  function sincronizarDesdeVistaProyecto(nuevaVista: VistaProyectoSupervisionDTO) {
    setVistaProyecto(nuevaVista);
    setProyectosFondo((prev) =>
      prev.map((item) => (item.id === nuevaVista.proyecto.id ? nuevaVista.proyecto : item)),
    );
    setAlertasGlobales((prev) => {
      const deOtros = prev.filter((a) => a.operacionId !== nuevaVista.proyecto.id);
      const combinadas = [...deOtros, ...nuevaVista.alertas];
      combinadas.sort((a, b) => {
        if (a.estado !== b.estado) return a.estado === "ACTIVA" ? -1 : 1;
        if (a.severidad !== b.severidad) return a.severidad === "DANGER" ? -1 : 1;
        return (
          a.fondoNombre.localeCompare(b.fondoNombre) ||
          a.operacionNombre.localeCompare(b.operacionNombre)
        );
      });
      return combinadas;
    });
    setFondos((prev) =>
      prev.map((f) => {
        if (f.id !== nuevaVista.proyecto.fondoId) return f;
        return {
          ...f,
          configuracionLtv: nuevaVista.configuracionLtv,
        };
      }),
    );
  }

  async function manejarGuardarUmbrales(event: FormEvent) {
    event.preventDefault();
    if (!fondoActivo) return;
    setMensajeOk(null);
    setMensajeError(null);
    setGuardando(true);
    try {
      const res = await fetch(
        `${apiBasePath}/fondos/${encodeURIComponent(fondoActivo.id)}/umbrales`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ltvAlertaPct: ltvAlertaInput,
            ltvTopePct: ltvTopeInput,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudieron actualizar los umbrales."));
        return;
      }
      setFondos((prev) =>
        prev.map((f) =>
          f.id === fondoActivo.id ? { ...f, configuracionLtv: data.configuracion } : f,
        ),
      );
      setMensajeOk(
        `Umbrales de LTV actualizados: alerta ${formatearPorcentajeSupervision(data.configuracion.ltvAlertaPct)} y tope ${formatearPorcentajeSupervision(data.configuracion.ltvTopePct)}.`,
      );
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al guardar los umbrales de LTV.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarSincronizarAlertas() {
    if (!fondoActivo) return;
    setMensajeOk(null);
    setMensajeError(null);
    setGuardando(true);
    try {
      const res = await fetch(
        `${apiBasePath}/fondos/${encodeURIComponent(fondoActivo.id)}/alertas/sincronizar`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudieron sincronizar las alertas."));
        return;
      }
      setMensajeOk(
        `Alertas sincronizadas: ${data.creadas} nuevas, ${data.actualizadas} actualizadas y ${data.resueltas} resueltas.`,
      );
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al sincronizar las alertas.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarMarcarAtendida(alerta: AlertaSupervisionDTO) {
    setMensajeOk(null);
    setMensajeError(null);
    setGuardando(true);
    try {
      const res = await fetch(`${apiBasePath}/alertas/atender`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertaId: alerta.id,
          operacionId: alerta.operacionId,
          claveUnica: alerta.claveUnica,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo marcar la alerta como atendida."));
        return;
      }
      setAlertasGlobales((prev) =>
        prev.map((item) =>
          item.claveUnica === alerta.claveUnica
            ? { ...item, ...data.alerta, estado: "ATENDIDA", persistida: true }
            : item,
        ),
      );
      setMensajeOk("Alerta marcada como atendida.");
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al actualizar la alerta.");
    } finally {
      setGuardando(false);
    }
  }

  const alertasPorFondo = (fondoId: string) =>
    alertasGlobales.filter((a) => a.fondoId === fondoId && a.estado === "ACTIVA").length;

  const alertasDeProyecto = (operacionId: string) =>
    alertasGlobales.filter((a) => a.operacionId === operacionId && a.estado === "ACTIVA");

  const resumen = panelInicial.resumenFondo;

  return (
    <div className="lb-sp-stack">
      <LbSectionHeader
        eyebrow="Supervisión"
        title="Supervisión por proyecto"
        description="Controla cronogramas de pago, garantías con LTV, reportes del originador, comentarios mensuales y alertas por fondo."
        actions={
          <nav className="lb-sp-mode-nav" aria-label="Vistas de supervisión">
            {fondoActivo ? (
              <Link
                href={`${rutaBase}?fondo=${encodeURIComponent(fondoActivo.id)}`}
                className={
                  panelInicial.vista === "resumen"
                    ? "lb-sp-mode-link lb-sp-mode-link--active"
                    : "lb-sp-mode-link"
                }
                aria-current={panelInicial.vista === "resumen" ? "page" : undefined}
              >
                Resumen del fondo
              </Link>
            ) : null}
            <Link
              href={
                fondoActivo
                  ? `${rutaBase}?vista=alertas&fondo=${encodeURIComponent(fondoActivo.id)}`
                  : `${rutaBase}?vista=alertas`
              }
              className={
                panelInicial.vista === "alertas"
                  ? "lb-sp-mode-link lb-sp-mode-link--active"
                  : "lb-sp-mode-link"
              }
              aria-current={panelInicial.vista === "alertas" ? "page" : undefined}
            >
              <span>Alertas de supervisión</span>
              <span
                className={
                  totalAlertasActivas > 0
                    ? "lb-sp-count-pill lb-sp-count-pill--danger"
                    : "lb-sp-count-pill"
                }
                aria-label={`${totalAlertasActivas} alertas activas`}
              >
                {totalAlertasActivas}
              </span>
            </Link>
          </nav>
        }
      />

      {fondos.length === 0 ? (
        <LbAlert variant="info" title="Sin fondos asignados">
          Aún no tienes fondos asignados para supervisar.
        </LbAlert>
      ) : (
        <>
          <nav className="lb-sp-fund-strip" aria-label="Fondos en supervisión">
            {fondos.map((fondo) => {
              const activo = fondo.id === fondoActivo?.id;
              const numAlertas = alertasPorFondo(fondo.id);
              return (
                <Link
                  key={fondo.id}
                  href={
                    panelInicial.vista === "alertas"
                      ? `${rutaBase}?vista=alertas&fondo=${encodeURIComponent(fondo.id)}`
                      : `${rutaBase}?fondo=${encodeURIComponent(fondo.id)}`
                  }
                  className={activo ? "lb-sp-fund-pill lb-sp-fund-pill--active" : "lb-sp-fund-pill"}
                  aria-current={activo ? "page" : undefined}
                >
                  <span className="lb-sp-fund-pill-copy">
                    <span className="lb-sp-fund-pill-title">{fondo.nombre}</span>
                    <span className="lb-sp-fund-pill-sub">
                      {fondo.codigo} · {fondo.moneda} · {fondo.proyectosSupervisados}{" "}
                      {fondo.proyectosSupervisados === 1 ? "proyecto" : "proyectos"}
                    </span>
                  </span>
                  {numAlertas > 0 ? (
                    <span
                      className="lb-sp-count-pill lb-sp-count-pill--danger"
                      aria-label={`${numAlertas} alertas activas en ${fondo.nombre}`}
                    >
                      {numAlertas}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          {mensajeOk ? <LbAlert variant="success">{mensajeOk}</LbAlert> : null}
          {mensajeError ? <LbAlert variant="danger">{mensajeError}</LbAlert> : null}

          <div className="lb-sp-workspace">
            <aside
              className="lb-sp-rail"
              aria-label={`Proyectos de ${fondoActivo?.nombre ?? "este fondo"}`}
            >
              <p className="lb-sp-eyebrow">{fondoActivo?.nombre ?? "Fondo"}</p>

              {fondoActivo ? (
                <Link
                  href={`${rutaBase}?fondo=${encodeURIComponent(fondoActivo.id)}`}
                  className={
                    panelInicial.vista === "resumen"
                      ? "lb-sp-rail-summary-btn lb-sp-rail-summary-btn--active"
                      : "lb-sp-rail-summary-btn"
                  }
                >
                  Resumen del fondo
                </Link>
              ) : null}

              <span className="lb-sp-card-sub">
                Proyectos en supervisión · {proyectosFondo.length}
              </span>

              {proyectosFondo.length === 0 ? (
                <p className="lb-sp-card-sub">Aún no hay proyectos desembolsados en este fondo.</p>
              ) : (
                <div className="lb-sp-rail-list">
                  {proyectosFondo.map((op) => {
                    const activo =
                      panelInicial.vista === "proyecto" && vistaProyecto?.proyecto.id === op.id;
                    const alertasOp = alertasDeProyecto(op.id);
                    return (
                      <Link
                        key={op.id}
                        href={`${rutaBase}?fondo=${encodeURIComponent(op.fondoId)}&operacion=${encodeURIComponent(op.id)}`}
                        className={
                          activo ? "lb-sp-rail-item lb-sp-rail-item--active" : "lb-sp-rail-item"
                        }
                        aria-current={activo ? "page" : undefined}
                      >
                        <span className="lb-sp-rail-item-title">{op.nombre}</span>
                        <span className="lb-sp-rail-item-meta">
                          <span>{etiquetaTipoOperacionCorta(op.tipo)}</span>
                          <span>
                            · LTV{" "}
                            {op.ltvPct !== null ? formatearPorcentajeSupervision(op.ltvPct) : "—"}
                          </span>
                        </span>
                        {alertasOp.length > 0 ? (
                          <span className="lb-sp-rail-item-alert">
                            {alertasOp.length}{" "}
                            {alertasOp.length === 1 ? "alerta activa" : "alertas activas"}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              )}
            </aside>

            <section className="lb-sp-stack" aria-label="Contenido de supervisión">
              {panelInicial.vista === "alertas" ? (
                <div className="lb-sp-card lb-sp-card--flush">
                  <div className="lb-sp-card-header">
                    <div>
                      <h2 className="lb-sp-card-title">Alertas de supervisión</h2>
                      <p className="lb-sp-card-sub">
                        Detección automática de cuotas atrasadas, LTV sobre umbral, vencimientos en
                        30 días y reportes faltantes.
                      </p>
                    </div>
                    {fondoActivo && panelInicial.puedeOperarFondoActivo ? (
                      <LbButton
                        size="sm"
                        variant="secondary"
                        disabled={guardando}
                        onClick={manejarSincronizarAlertas}
                      >
                        Sincronizar alertas
                      </LbButton>
                    ) : null}
                  </div>

                  {alertasGlobales.length === 0 ? (
                    <p className="lb-sp-empty">
                      No hay alertas registradas en los fondos asignados.
                    </p>
                  ) : (
                    <table className="lb-sp-table">
                      <thead>
                        <tr>
                          <th>Fondo</th>
                          <th>Proyecto</th>
                          <th>Alerta</th>
                          <th>Estado</th>
                          <th>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {alertasGlobales.map((alerta) => (
                          <tr key={alerta.claveUnica}>
                            <td data-label="Fondo" className="lb-sp-card-sub lb-sp-td-primary">
                              {alerta.fondoNombre}
                            </td>
                            <td data-label="Proyecto" className="lb-sp-cell-strong">
                              {alerta.operacionNombre}
                            </td>
                            <td data-label="Alerta" className="lb-sp-td-stack">
                              <span
                                className={
                                  alerta.estado === "ATENDIDA"
                                    ? undefined
                                    : alerta.severidad === "DANGER"
                                      ? "lb-sp-cell-danger"
                                      : "lb-sp-cell-warning"
                                }
                              >
                                {alerta.mensaje}
                              </span>
                              <span className="lb-sp-cell-sub">
                                {ETIQUETA_TIPO_ALERTA[alerta.tipo]}
                              </span>
                            </td>
                            <td data-label="Estado">
                              <LbBadge
                                variant={
                                  alerta.estado === "ATENDIDA"
                                    ? "success"
                                    : alerta.severidad === "DANGER"
                                      ? "danger"
                                      : "warning"
                                }
                              >
                                {ETIQUETA_ESTADO_ALERTA[alerta.estado]}
                              </LbBadge>
                            </td>
                            <td data-label="Acción">
                              <div className="lb-sp-actions">
                                <Link
                                  href={`${rutaBase}?fondo=${encodeURIComponent(alerta.fondoId)}&operacion=${encodeURIComponent(alerta.operacionId)}`}
                                  className="lb-sp-link"
                                >
                                  Ver proyecto →
                                </Link>
                                {alerta.estado === "ACTIVA" &&
                                (panelInicial.usuario.rol === "ADMIN" ||
                                  alerta.fondoId !== fondoActivo?.id ||
                                  panelInicial.puedeOperarFondoActivo) &&
                                panelInicial.usuario.rol !== "COMITE" ? (
                                  <LbButton
                                    size="sm"
                                    variant="secondary"
                                    disabled={guardando}
                                    onClick={() => manejarMarcarAtendida(alerta)}
                                  >
                                    Marcar atendida
                                  </LbButton>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : panelInicial.vista === "proyecto" && vistaProyecto ? (
                <SupervisionProyectoView
                  key={vistaProyecto.proyecto.id}
                  vistaInicial={vistaProyecto}
                  proyectosFondo={proyectosFondo}
                  rutaBase={rutaBase}
                  apiBasePath={apiBasePath}
                  tabInicial={tabInicial}
                  onVistaActualizada={sincronizarDesdeVistaProyecto}
                />
              ) : fondoActivo && resumen ? (
                <div className="lb-sp-stack">
                  <div className="lb-sp-card">
                    <div className="lb-sp-row-between">
                      <div>
                        <p className="lb-sp-eyebrow">{fondoActivo.codigo}</p>
                        <h2 className="lb-sp-project-title">{fondoActivo.nombre}</h2>
                        <p className="lb-sp-card-sub">
                          {fondoActivo.tipoRenta === "FIJA" ? "Renta fija" : "Renta variable"} ·{" "}
                          {fondoActivo.moneda} · {resumen.cantidadParticipes}{" "}
                          {resumen.cantidadParticipes === 1 ? "partícipe" : "partícipes"}
                        </p>
                      </div>
                      {panelInicial.puedeOperarFondoActivo ? (
                        <LbButton
                          size="sm"
                          variant="secondary"
                          disabled={guardando}
                          onClick={manejarSincronizarAlertas}
                        >
                          Sincronizar alertas
                        </LbButton>
                      ) : null}
                    </div>
                  </div>

                  <div className="lb-sp-kpi-grid">
                    <div className="lb-sp-kpi-card">
                      <span className="lb-sp-kpi-label">Colocado</span>
                      <span
                        className="lb-sp-kpi-value"
                        title={formatearMonedaSupervision(resumen.colocado, resumen.moneda)}
                      >
                        {formatearMonedaCompactaSupervision(resumen.colocado, resumen.moneda)}
                      </span>
                      <span className="lb-sp-kpi-sub">
                        {resumen.porcentajeSobreCompromisos !== null
                          ? `${formatearPorcentajeSupervision(resumen.porcentajeSobreCompromisos)} sobre compromisos`
                          : "Sin compromisos registrados"}
                      </span>
                    </div>

                    <div className="lb-sp-kpi-card">
                      <span className="lb-sp-kpi-label">Caja del fondo</span>
                      <span
                        className="lb-sp-kpi-value"
                        title={formatearMonedaSupervision(resumen.caja, resumen.moneda)}
                      >
                        {formatearMonedaCompactaSupervision(resumen.caja, resumen.moneda)}
                      </span>
                      <span className="lb-sp-kpi-sub">
                        {ETIQUETA_FUENTE_CAJA[resumen.cajaFuente]}
                      </span>
                    </div>

                    <div className="lb-sp-kpi-card">
                      <span className="lb-sp-kpi-label">Rentabilidad objetivo / TIR</span>
                      <span className="lb-sp-kpi-value">
                        {formatearPorcentajeSupervision(resumen.rentabilidadObjetivoPct)}
                      </span>
                      <span className="lb-sp-kpi-sub">Anual estimada en {resumen.moneda}</span>
                    </div>

                    <div className="lb-sp-kpi-card">
                      <span className="lb-sp-kpi-label">Próximo pago a partícipes</span>
                      <span className="lb-sp-kpi-value">
                        {resumen.proximoPagoParticipes
                          ? formatearFechaUiSupervision(resumen.proximoPagoParticipes.fecha)
                          : "Sin programados"}
                      </span>
                      <span className="lb-sp-kpi-sub">
                        {resumen.proximoPagoParticipes
                          ? `${formatearMonedaCompactaSupervision(resumen.proximoPagoParticipes.montoTotal, resumen.proximoPagoParticipes.moneda)} (${resumen.proximoPagoParticipes.cantidadAbonos} ${resumen.proximoPagoParticipes.cantidadAbonos === 1 ? "abono" : "abonos"})`
                          : "No hay abonos programados pendientes"}
                      </span>
                    </div>
                  </div>

                  <div className="lb-sp-card">
                    <div className="lb-sp-row-between">
                      <div>
                        <h3 className="lb-sp-card-title">Umbrales de LTV del fondo</h3>
                        <p className="lb-sp-card-sub">
                          Regla para alertas automáticas sobre saldo entre tasación vigente.
                          {fondoActivo.configuracionLtv.actualizadoPorCorreo
                            ? ` Última actualización: ${fondoActivo.configuracionLtv.actualizadoPorCorreo}.`
                            : " Valores por defecto: alerta 65 % y tope 75 %."}
                        </p>
                      </div>
                      {!panelInicial.puedeEditarUmbralesFondoActivo ? (
                        <LbBadge variant="neutral">Solo lectura</LbBadge>
                      ) : null}
                    </div>

                    {panelInicial.puedeEditarUmbralesFondoActivo ? (
                      <form className="lb-sp-inline-form" onSubmit={manejarGuardarUmbrales}>
                        <label className="lb-sp-inline-field">
                          <span className="lb-sp-label">Umbral de alerta (%)</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max="99.99"
                            className="lb-sp-input"
                            value={ltvAlertaInput}
                            onChange={(e) => setLtvAlertaInput(e.target.value)}
                            required
                          />
                        </label>
                        <label className="lb-sp-inline-field">
                          <span className="lb-sp-label">Tope máximo (%)</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.02"
                            max="100"
                            className="lb-sp-input"
                            value={ltvTopeInput}
                            onChange={(e) => setLtvTopeInput(e.target.value)}
                            required
                          />
                        </label>
                        <LbButton type="submit" disabled={guardando}>
                          {guardando ? "Guardando..." : "Guardar umbrales"}
                        </LbButton>
                      </form>
                    ) : (
                      <p className="lb-sp-card-sub">
                        Alerta en{" "}
                        <strong>
                          {formatearPorcentajeSupervision(
                            fondoActivo.configuracionLtv.ltvAlertaPct,
                          )}
                        </strong>{" "}
                        · tope en{" "}
                        <strong>
                          {formatearPorcentajeSupervision(fondoActivo.configuracionLtv.ltvTopePct)}
                        </strong>
                        . Solo Backoffice asignado o Administración pueden modificar estos umbrales.
                      </p>
                    )}
                  </div>

                  <div className="lb-sp-card lb-sp-card--flush">
                    <div className="lb-sp-card-header">
                      <h3 className="lb-sp-card-title">Proyectos del fondo</h3>
                      <span className="lb-sp-card-sub">
                        {proyectosFondo.length}{" "}
                        {proyectosFondo.length === 1 ? "proyecto" : "proyectos"}
                      </span>
                    </div>

                    {proyectosFondo.length === 0 ? (
                      <p className="lb-sp-empty">
                        Aún no hay proyectos desembolsados en este fondo.
                      </p>
                    ) : (
                      <table className="lb-sp-table">
                        <thead>
                          <tr>
                            <th>Proyecto</th>
                            <th>Saldo</th>
                            <th>LTV</th>
                            <th>Avance</th>
                            <th>Pagos</th>
                            <th>Alerta</th>
                          </tr>
                        </thead>
                        <tbody>
                          {proyectosFondo.map((op) => {
                            const alertasOp = alertasDeProyecto(op.id);
                            return (
                              <tr key={op.id}>
                                <td data-label="Proyecto" className="lb-sp-td-primary">
                                  <Link
                                    href={`${rutaBase}?fondo=${encodeURIComponent(op.fondoId)}&operacion=${encodeURIComponent(op.id)}`}
                                    className="lb-sp-link"
                                  >
                                    {op.nombre}
                                  </Link>
                                  <span className="lb-sp-cell-sub">
                                    {op.originadorNombre ?? "Originador por confirmar"} ·{" "}
                                    {etiquetaTipoOperacionCorta(op.tipo)}
                                  </span>
                                </td>
                                <td
                                  data-label="Saldo"
                                  className="lb-sp-cell-num"
                                  title={formatearMonedaSupervision(op.saldoCapital, op.moneda)}
                                >
                                  {formatearMonedaCompactaSupervision(op.saldoCapital, op.moneda)}
                                </td>
                                <td data-label="LTV" className="lb-sp-cell-num">
                                  <span
                                    className={
                                      op.ltvEstado === "TOPE"
                                        ? "lb-sp-cell-danger"
                                        : op.ltvEstado === "ALERTA"
                                          ? "lb-sp-cell-warning"
                                          : undefined
                                    }
                                  >
                                    {op.ltvPct !== null
                                      ? formatearPorcentajeSupervision(op.ltvPct)
                                      : "—"}
                                  </span>
                                </td>
                                <td data-label="Avance">{textoProgresoProyecto(op)}</td>
                                <td data-label="Pagos">
                                  {op.cuotasAtrasadas > 0
                                    ? `${op.cuotasAtrasadas} atrasada${op.cuotasAtrasadas === 1 ? "" : "s"}`
                                    : "Al día"}
                                </td>
                                <td data-label="Alerta">
                                  {alertasOp.length > 0 ? (
                                    <span className="lb-sp-cell-danger">
                                      Sí ({alertasOp.length})
                                    </span>
                                  ) : (
                                    <span className="lb-sp-cell-success">Sin alertas</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
