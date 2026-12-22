"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { LbAlert, LbBadge, type LbBadgeVariant, LbButton, LbTabs } from "@/components/ui";
import {
  ESTADOS_GARANTIA_PROYECTO,
  ESTADOS_REVISION_REPORTE,
  ETIQUETA_ESTADO_CUOTA,
  ETIQUETA_ESTADO_GARANTIA,
  ETIQUETA_ESTADO_LTV,
  ETIQUETA_REVISION_REPORTE,
  ETIQUETA_TIPO_GARANTIA,
  ETIQUETA_TIPO_PROYECTO,
  type EstadoGarantiaProyectoCodigo,
  type EstadoRevisionReporteOriginadorCodigo,
  TIPOS_GARANTIA_PROYECTO,
  type TipoGarantiaProyectoCodigo,
  esOperacionPrestamo,
  etiquetaAccionBitacoraSupervision,
  fechaAInputIso,
  formatearFechaHoraLima,
  formatearFechaUiSupervision,
  formatearMonedaCompactaSupervision,
  formatearMonedaSupervision,
  formatearPeriodoSupervision,
  formatearPorcentajeSupervision,
} from "@/lib/supervision";
import { ACEPTAR_ARCHIVOS_INPUT } from "@/server/documentos/types-client";
import type {
  CuotaProyectoDTO,
  GarantiaDTO,
  ProyectoResumenSupervisionDTO,
  ReporteOriginadorDTO,
  VistaProyectoSupervisionDTO,
} from "@/server/supervision/types";

export interface SupervisionProyectoViewProps {
  vistaInicial: VistaProyectoSupervisionDTO;
  proyectosFondo: readonly ProyectoResumenSupervisionDTO[];
  rutaBase: string;
  apiBasePath: string;
  tabInicial?: string | null;
  onVistaActualizada: (nuevaVista: VistaProyectoSupervisionDTO) => void;
}

function varianteEstadoCuota(estado: string): LbBadgeVariant {
  if (estado === "PAGADA") return "success";
  if (estado === "ATRASADA") return "danger";
  return "neutral";
}

function varianteEstadoReporte(estado: string): LbBadgeVariant {
  if (estado === "APROBADO") return "success";
  if (estado === "POR_REVISAR") return "warning";
  if (estado === "OBSERVADO" || estado === "FALTANTE") return "danger";
  return "neutral";
}

function varianteEstadoGarantia(estado: string): LbBadgeVariant {
  if (estado === "VENCIDA") return "danger";
  if (estado === "POR_VENCER") return "warning";
  if (estado === "LIBERADA") return "neutral";
  return "success";
}

function mesActualIso(): string {
  const ahora = new Date();
  return `${ahora.getUTCFullYear()}-${String(ahora.getUTCMonth() + 1).padStart(2, "0")}`;
}

function hoyIso(): string {
  const ahora = new Date();
  return ahora.toISOString().slice(0, 10);
}

function barraAnchoPct(valor: string | number | null): string {
  const num = valor === null ? 0 : Number(valor);
  if (!Number.isFinite(num) || num <= 0) return "0%";
  return `${Math.min(100, num)}%`;
}

function extraerMensajeError(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    return data.error;
  }
  return fallback;
}

function validarTab(tab: string | null | undefined): string {
  const validas = new Set(["seguimiento", "cronograma", "garantias", "reportes", "bitacora"]);
  if (tab && validas.has(tab)) {
    return tab;
  }
  return "seguimiento";
}

export function SupervisionProyectoView({
  vistaInicial,
  proyectosFondo,
  rutaBase,
  apiBasePath,
  tabInicial,
  onVistaActualizada,
}: SupervisionProyectoViewProps) {
  const [vista, setVista] = useState<VistaProyectoSupervisionDTO>(vistaInicial);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Estado formulario comentario mensual
  const [comMes, setComMes] = useState(mesActualIso());
  const [comTexto, setComTexto] = useState("");
  const [comAvance, setComAvance] = useState(vistaInicial.proyecto.avanceObraPct ?? "");
  const [comVentas, setComVentas] = useState(vistaInicial.proyecto.unidadesVendidasPct ?? "");
  const [comCobranza, setComCobranza] = useState(vistaInicial.proyecto.cobranzaVentasPct ?? "");
  const [comEsHecho, setComEsHecho] = useState(false);
  const [comTituloHecho, setComTituloHecho] = useState("");

  // Estado formulario nueva cuota
  const siguienteNumero = vista.cuotas.reduce((max, c) => (c.numero > max ? c.numero : max), 0) + 1;
  const [cuotaNumero, setCuotaNumero] = useState(String(siguienteNumero));
  const [cuotaVence, setCuotaVence] = useState(hoyIso());
  const [cuotaCapital, setCuotaCapital] = useState("0.00");
  const [cuotaInteres, setCuotaInteres] = useState("0.00");

  // Estado formulario pago recibido
  const [cuotaPagoActiva, setCuotaPagoActiva] = useState<CuotaProyectoDTO | null>(null);
  const [pagoFecha, setPagoFecha] = useState(hoyIso());
  const [pagoMonto, setPagoMonto] = useState("");
  const [pagoReferencia, setPagoReferencia] = useState("");

  // Estado formulario garantía
  const [garantiaEditandoId, setGarantiaEditandoId] = useState<string | null>(null);
  const [garTipo, setGarTipo] = useState<TipoGarantiaProyectoCodigo>("HIPOTECA");
  const [garTitulo, setGarTitulo] = useState("");
  const [garDetalle, setGarDetalle] = useState("");
  const [garValorDeclarado, setGarValorDeclarado] = useState("");
  const [garTasacion, setGarTasacion] = useState("");
  const [garFechaTasacion, setGarFechaTasacion] = useState("");
  const [garVenceTasacion, setGarVenceTasacion] = useState("");
  const [garVencePoliza, setGarVencePoliza] = useState("");
  const [garEstado, setGarEstado] = useState<EstadoGarantiaProyectoCodigo>("VIGENTE");
  const [garComputaLtv, setGarComputaLtv] = useState(true);

  // Estado formulario reporte del originador
  const [repPeriodo, setRepPeriodo] = useState(mesActualIso());
  const [repNombre, setRepNombre] = useState("");
  const [repRemitente, setRepRemitente] = useState(vista.proyecto.originadorNombre ?? "");
  const [repEstadoInicial, setRepEstadoInicial] = useState<
    EstadoRevisionReporteOriginadorCodigo | ""
  >("");
  const [repArchivo, setRepArchivo] = useState<File | null>(null);
  const [repInputKey, setRepInputKey] = useState(0);

  // Estado revisión de reporte
  const [reporteRevision, setReporteRevision] = useState<ReporteOriginadorDTO | null>(null);
  const [revEstado, setRevEstado] = useState<EstadoRevisionReporteOriginadorCodigo>("APROBADO");
  const [revObservacion, setRevObservacion] = useState("");

  const p = vista.proyecto;
  const esPrestamo = esOperacionPrestamo(p.tipo);
  const alertasActivas = vista.alertas.filter((a) => a.estado === "ACTIVA");
  const hayAlertaDanger = alertasActivas.some((a) => a.severidad === "DANGER");

  const idxActual = proyectosFondo.findIndex((item) => item.id === p.id);
  const anterior =
    proyectosFondo.length > 1 && idxActual >= 0
      ? proyectosFondo[(idxActual - 1 + proyectosFondo.length) % proyectosFondo.length]
      : null;
  const siguiente =
    proyectosFondo.length > 1 && idxActual >= 0
      ? proyectosFondo[(idxActual + 1) % proyectosFondo.length]
      : null;

  function limpiarAvisos() {
    setMensajeOk(null);
    setMensajeError(null);
  }

  function aplicarNuevaVista(nueva: VistaProyectoSupervisionDTO, exito: string) {
    setVista(nueva);
    onVistaActualizada(nueva);
    setMensajeOk(exito);
    setMensajeError(null);
    const sigNum = nueva.cuotas.reduce((max, c) => (c.numero > max ? c.numero : max), 0) + 1;
    setCuotaNumero(String(sigNum));
  }

  function abrirPagoCuota(cuota: CuotaProyectoDTO) {
    limpiarAvisos();
    setCuotaPagoActiva(cuota);
    setPagoFecha(hoyIso());
    setPagoMonto(cuota.total);
    setPagoReferencia("");
  }

  function cargarGarantiaParaEditar(g: GarantiaDTO) {
    limpiarAvisos();
    setGarantiaEditandoId(g.id);
    setGarTipo(g.tipo);
    setGarTitulo(g.titulo);
    setGarDetalle(g.detalle);
    setGarValorDeclarado(g.valorDeclarado ?? "");
    setGarTasacion(g.tasacionVigente ?? "");
    setGarFechaTasacion(fechaAInputIso(g.fechaTasacion));
    setGarVenceTasacion(fechaAInputIso(g.venceTasacionEn));
    setGarVencePoliza(fechaAInputIso(g.vencePolizaORenuevaEn));
    setGarEstado(g.estado);
    setGarComputaLtv(g.computaEnLtv);
  }

  function limpiarFormGarantia() {
    setGarantiaEditandoId(null);
    setGarTipo("HIPOTECA");
    setGarTitulo("");
    setGarDetalle("");
    setGarValorDeclarado("");
    setGarTasacion("");
    setGarFechaTasacion("");
    setGarVenceTasacion("");
    setGarVencePoliza("");
    setGarEstado("VIGENTE");
    setGarComputaLtv(true);
  }

  function abrirRevisionReporte(rep: ReporteOriginadorDTO) {
    limpiarAvisos();
    setReporteRevision(rep);
    setRevEstado(rep.estadoRevision === "APROBADO" ? "OBSERVADO" : "APROBADO");
    setRevObservacion(rep.observacionRevision ?? "");
  }

  async function manejarCrearComentario(event: FormEvent) {
    event.preventDefault();
    limpiarAvisos();
    setGuardando(true);
    try {
      const res = await fetch(`${apiBasePath}/proyectos/${encodeURIComponent(p.id)}/comentarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mes: comMes,
          texto: comTexto,
          avanceObraPct: esPrestamo ? undefined : comAvance || null,
          unidadesVendidasPct: esPrestamo ? undefined : comVentas || null,
          cobranzaVentasPct: esPrestamo ? undefined : comCobranza || null,
          esHechoRelevantePublicable: comEsHecho,
          tituloHechoRelevante: comEsHecho ? comTituloHecho || null : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo guardar el comentario."));
        return;
      }
      setComTexto("");
      setComEsHecho(false);
      setComTituloHecho("");
      aplicarNuevaVista(
        data.vista,
        comEsHecho
          ? "Comentario registrado y hecho relevante marcado como publicable."
          : "Comentario mensual registrado en la bitácora del proyecto.",
      );
    } catch {
      setMensajeError("Error de conexión al guardar el comentario.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarCrearCuota(event: FormEvent) {
    event.preventDefault();
    limpiarAvisos();
    setGuardando(true);
    try {
      const res = await fetch(`${apiBasePath}/proyectos/${encodeURIComponent(p.id)}/cuotas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numero: cuotaNumero,
          fechaVencimiento: cuotaVence,
          capital: cuotaCapital,
          interes: cuotaInteres,
          moneda: p.moneda,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo agregar la cuota."));
        return;
      }
      setCuotaCapital("0.00");
      setCuotaInteres("0.00");
      aplicarNuevaVista(data.vista, "Cuota agregada al cronograma de pagos.");
    } catch {
      setMensajeError("Error de conexión al agregar la cuota.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarRegistrarPago(event: FormEvent) {
    event.preventDefault();
    if (!cuotaPagoActiva) return;
    limpiarAvisos();
    setGuardando(true);
    try {
      const res = await fetch(
        `${apiBasePath}/cuotas/${encodeURIComponent(cuotaPagoActiva.id)}/pago`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pagadoEn: pagoFecha,
            montoPagado: pagoMonto,
            referenciaPago: pagoReferencia || null,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo registrar el pago recibido."));
        return;
      }
      const numPagado = cuotaPagoActiva.numero;
      setCuotaPagoActiva(null);
      aplicarNuevaVista(data.vista, `Pago recibido registrado para la cuota ${numPagado}.`);
    } catch {
      setMensajeError("Error de conexión al registrar el pago.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarGuardarGarantia(event: FormEvent) {
    event.preventDefault();
    limpiarAvisos();
    setGuardando(true);
    const editando = Boolean(garantiaEditandoId);
    const url = editando
      ? `${apiBasePath}/garantias/${encodeURIComponent(garantiaEditandoId!)}`
      : `${apiBasePath}/proyectos/${encodeURIComponent(p.id)}/garantias`;
    try {
      const res = await fetch(url, {
        method: editando ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: garTipo,
          titulo: garTitulo,
          detalle: garDetalle,
          moneda: p.moneda,
          valorDeclarado: garValorDeclarado || null,
          tasacionVigente: garTasacion || null,
          fechaTasacion: garFechaTasacion || null,
          venceTasacionEn: garVenceTasacion || null,
          vencePolizaORenuevaEn: garVencePoliza || null,
          estado: garEstado,
          computaEnLtv: garComputaLtv,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo guardar la garantía."));
        return;
      }
      limpiarFormGarantia();
      aplicarNuevaVista(
        data.vista,
        editando
          ? "Garantía y tasación actualizadas. LTV recalculado."
          : "Garantía registrada. LTV actualizado.",
      );
    } catch {
      setMensajeError("Error de conexión al guardar la garantía.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarSubirReporte(event: FormEvent) {
    event.preventDefault();
    limpiarAvisos();
    setGuardando(true);
    try {
      const formData = new FormData();
      formData.set("periodo", repPeriodo);
      formData.set("nombre", repNombre);
      if (repRemitente.trim()) {
        formData.set("subidoPorNombre", repRemitente.trim());
      }
      if (repEstadoInicial) {
        formData.set("estadoRevision", repEstadoInicial);
      }
      if (repArchivo) {
        formData.set("archivo", repArchivo);
      }

      const res = await fetch(`${apiBasePath}/proyectos/${encodeURIComponent(p.id)}/reportes`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo registrar el reporte."));
        return;
      }
      setRepNombre("");
      setRepArchivo(null);
      setRepEstadoInicial("");
      setRepInputKey((prev) => prev + 1);
      aplicarNuevaVista(
        data.vista,
        repArchivo
          ? "Reporte registrado como documento interno (no visible para inversionistas)."
          : "Registro de reporte guardado en el proyecto.",
      );
    } catch {
      setMensajeError("Error de conexión al registrar el reporte.");
    } finally {
      setGuardando(false);
    }
  }

  async function manejarRevisarReporte(event: FormEvent) {
    event.preventDefault();
    if (!reporteRevision) return;
    limpiarAvisos();
    setGuardando(true);
    try {
      const res = await fetch(`${apiBasePath}/reportes/${encodeURIComponent(reporteRevision.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estadoRevision: revEstado,
          observacionRevision: revObservacion || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensajeError(extraerMensajeError(data, "No se pudo actualizar la revisión."));
        return;
      }
      setReporteRevision(null);
      aplicarNuevaVista(data.vista, "Revisión del reporte actualizada.");
    } catch {
      setMensajeError("Error de conexión al revisar el reporte.");
    } finally {
      setGuardando(false);
    }
  }

  const ltvNum = p.ltvPct !== null ? Number(p.ltvPct) : 0;
  const ltvFillClase =
    p.ltvEstado === "TOPE"
      ? "lb-sp-ltv-fill lb-sp-ltv-fill--danger"
      : p.ltvEstado === "ALERTA"
        ? "lb-sp-ltv-fill lb-sp-ltv-fill--warning"
        : "lb-sp-ltv-fill";
  const ltvValueClase =
    p.ltvEstado === "TOPE"
      ? "lb-sp-ltv-value lb-sp-ltv-value--danger"
      : p.ltvEstado === "ALERTA"
        ? "lb-sp-ltv-value lb-sp-ltv-value--warning"
        : "lb-sp-ltv-value";

  const contenidoSeguimiento = (
    <div className="lb-sp-stack">
      <div className="lb-sp-kpi-grid">
        {esPrestamo ? (
          <>
            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">Cuotas pagadas</span>
              <span className="lb-sp-kpi-value">
                {p.cuotasPagadas} de {p.cuotasTotal}
              </span>
              <div className="lb-sp-progress-track">
                <div
                  className="lb-sp-progress-fill"
                  style={{
                    width:
                      p.cuotasTotal > 0
                        ? `${Math.min(100, (p.cuotasPagadas / p.cuotasTotal) * 100)}%`
                        : "0%",
                  }}
                />
              </div>
              <span className="lb-sp-kpi-sub">
                {p.cuotasAtrasadas > 0
                  ? `${p.cuotasAtrasadas} ${p.cuotasAtrasadas === 1 ? "cuota atrasada" : "cuotas atrasadas"}`
                  : "Al día"}
              </span>
            </div>

            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">Saldo de capital</span>
              <span
                className="lb-sp-kpi-value"
                title={formatearMonedaSupervision(p.saldoCapital, p.moneda)}
              >
                {formatearMonedaCompactaSupervision(p.saldoCapital, p.moneda)}
              </span>
              <span className="lb-sp-kpi-sub">
                Desembolsado {formatearMonedaCompactaSupervision(p.montoDesembolsado, p.moneda)}
              </span>
            </div>

            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">LTV</span>
              <span
                className={
                  p.ltvEstado === "TOPE"
                    ? "lb-sp-kpi-value lb-sp-kpi-value--danger"
                    : p.ltvEstado === "ALERTA"
                      ? "lb-sp-kpi-value lb-sp-kpi-value--warning"
                      : "lb-sp-kpi-value"
                }
              >
                {p.ltvPct !== null ? formatearPorcentajeSupervision(p.ltvPct) : "—"}
              </span>
              <div className="lb-sp-progress-track">
                <div
                  className={
                    p.ltvEstado === "TOPE"
                      ? "lb-sp-progress-fill lb-sp-progress-fill--danger"
                      : p.ltvEstado === "ALERTA"
                        ? "lb-sp-progress-fill lb-sp-progress-fill--warning"
                        : "lb-sp-progress-fill"
                  }
                  style={{ width: barraAnchoPct(p.ltvPct) }}
                />
              </div>
              <span className="lb-sp-kpi-sub">
                Alerta en {formatearPorcentajeSupervision(vista.configuracionLtv.ltvAlertaPct)}
              </span>
            </div>

            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">Días de atraso</span>
              <span
                className={
                  p.maxDiasAtraso > 0
                    ? "lb-sp-kpi-value lb-sp-kpi-value--danger"
                    : "lb-sp-kpi-value"
                }
              >
                {p.maxDiasAtraso}
              </span>
              <span className="lb-sp-kpi-sub">
                {p.maxDiasAtraso > 0 ? "Gestión de cobranza activa" : "Sin atrasos vigentes"}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">Avance de obra</span>
              <span className="lb-sp-kpi-value">
                {p.avanceObraPct !== null ? formatearPorcentajeSupervision(p.avanceObraPct) : "—"}
              </span>
              <div className="lb-sp-progress-track">
                <div
                  className="lb-sp-progress-fill"
                  style={{ width: barraAnchoPct(p.avanceObraPct) }}
                />
              </div>
              <span className="lb-sp-kpi-sub">Último reporte registrado</span>
            </div>

            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">Unidades vendidas</span>
              <span className="lb-sp-kpi-value">
                {p.unidadesVendidasPct !== null
                  ? formatearPorcentajeSupervision(p.unidadesVendidasPct)
                  : "—"}
              </span>
              <div className="lb-sp-progress-track">
                <div
                  className="lb-sp-progress-fill"
                  style={{ width: barraAnchoPct(p.unidadesVendidasPct) }}
                />
              </div>
              <span className="lb-sp-kpi-sub">Preventa y ventas firmadas</span>
            </div>

            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">Cobranza de ventas</span>
              <span className="lb-sp-kpi-value">
                {p.cobranzaVentasPct !== null
                  ? formatearPorcentajeSupervision(p.cobranzaVentasPct)
                  : "—"}
              </span>
              <div className="lb-sp-progress-track">
                <div
                  className="lb-sp-progress-fill"
                  style={{ width: barraAnchoPct(p.cobranzaVentasPct) }}
                />
              </div>
              <span className="lb-sp-kpi-sub">Flujo recaudado en el fideicomiso</span>
            </div>

            <div className="lb-sp-kpi-card">
              <span className="lb-sp-kpi-label">LTV</span>
              <span
                className={
                  p.ltvEstado === "TOPE"
                    ? "lb-sp-kpi-value lb-sp-kpi-value--danger"
                    : p.ltvEstado === "ALERTA"
                      ? "lb-sp-kpi-value lb-sp-kpi-value--warning"
                      : "lb-sp-kpi-value"
                }
              >
                {p.ltvPct !== null ? formatearPorcentajeSupervision(p.ltvPct) : "—"}
              </span>
              <div className="lb-sp-progress-track">
                <div
                  className={
                    p.ltvEstado === "TOPE"
                      ? "lb-sp-progress-fill lb-sp-progress-fill--danger"
                      : p.ltvEstado === "ALERTA"
                        ? "lb-sp-progress-fill lb-sp-progress-fill--warning"
                        : "lb-sp-progress-fill"
                  }
                  style={{ width: barraAnchoPct(p.ltvPct) }}
                />
              </div>
              <span className="lb-sp-kpi-sub">
                Alerta en {formatearPorcentajeSupervision(vista.configuracionLtv.ltvAlertaPct)}
              </span>
            </div>
          </>
        )}
      </div>

      {vista.puedeOperar ? (
        <form className="lb-sp-form" onSubmit={manejarCrearComentario}>
          <h3 className="lb-sp-card-title">Registrar comentario mensual de supervisión</h3>
          <div className="lb-sp-form-grid">
            <label className="lb-sp-field">
              <span className="lb-sp-label">Mes de seguimiento</span>
              <input
                type="month"
                className="lb-sp-input"
                value={comMes}
                onChange={(e) => setComMes(e.target.value)}
                required
              />
            </label>
            {!esPrestamo ? (
              <label className="lb-sp-field">
                <span className="lb-sp-label">Avance de obra (%)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  className="lb-sp-input"
                  value={comAvance}
                  onChange={(e) => setComAvance(e.target.value)}
                  placeholder="Opcional"
                />
              </label>
            ) : null}
            {!esPrestamo ? (
              <>
                <label className="lb-sp-field">
                  <span className="lb-sp-label">Unidades vendidas (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className="lb-sp-input"
                    value={comVentas}
                    onChange={(e) => setComVentas(e.target.value)}
                    placeholder="Opcional"
                  />
                </label>
                <label className="lb-sp-field">
                  <span className="lb-sp-label">Cobranza de ventas (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className="lb-sp-input"
                    value={comCobranza}
                    onChange={(e) => setComCobranza(e.target.value)}
                    placeholder="Opcional"
                  />
                </label>
              </>
            ) : null}
            <label className="lb-sp-field lb-sp-span-2">
              <span className="lb-sp-label">Comentario de supervisión</span>
              <textarea
                className="lb-sp-textarea"
                value={comTexto}
                onChange={(e) => setComTexto(e.target.value)}
                placeholder="Describe el estado del proyecto, avances, cobranzas u observaciones del mes."
                required
                minLength={5}
              />
            </label>
          </div>

          <label className="lb-sp-checkbox-row">
            <input
              type="checkbox"
              checked={comEsHecho}
              onChange={(e) => setComEsHecho(e.target.checked)}
            />
            <span>
              Marcar como hecho relevante publicable
              <span className="lb-sp-cell-sub">
                Queda marcado para publicación. El envío por correo a partícipes se realiza desde
                comunicaciones.
              </span>
            </span>
          </label>

          {comEsHecho ? (
            <label className="lb-sp-field">
              <span className="lb-sp-label">Título del hecho relevante (opcional)</span>
              <input
                type="text"
                className="lb-sp-input"
                value={comTituloHecho}
                onChange={(e) => setComTituloHecho(e.target.value)}
                placeholder="Ejemplo: Actualización de cronograma de cobranza"
                maxLength={160}
              />
            </label>
          ) : null}

          <div className="lb-sp-actions">
            <LbButton type="submit" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar comentario"}
            </LbButton>
          </div>
        </form>
      ) : null}

      <div className="lb-sp-card">
        <h3 className="lb-sp-card-title">Historial de comentarios mensuales</h3>
        {vista.comentarios.length === 0 ? (
          <p className="lb-sp-card-sub">Aún no se han registrado comentarios de supervisión.</p>
        ) : (
          <div className="lb-sp-comment-list">
            {vista.comentarios.map((com) => (
              <article key={com.id} className="lb-sp-comment-item">
                <div className="lb-sp-row-between">
                  <strong>{formatearPeriodoSupervision(com.mes)}</strong>
                  <div className="lb-sp-actions">
                    {com.esHechoRelevantePublicable ? (
                      <LbBadge variant="warning">Hecho relevante publicable</LbBadge>
                    ) : null}
                    <span className="lb-sp-card-sub">
                      {com.autorNombre} · {formatearFechaHoraLima(com.createdAt)}
                    </span>
                  </div>
                </div>
                {com.tituloHechoRelevante ? (
                  <strong className="lb-sp-cell-sub">{com.tituloHechoRelevante}</strong>
                ) : null}
                <p className="lb-sp-comment-text">{com.texto}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const contenidoCronograma = (
    <div className="lb-sp-stack">
      <div className="lb-sp-card lb-sp-card--flush">
        <div className="lb-sp-card-header">
          <div>
            <h3 className="lb-sp-card-title">Cronograma de pagos</h3>
            <p className="lb-sp-card-sub">
              Moneda del proyecto: {p.moneda}. Los días de atraso se calculan dinámicamente al día
              de hoy.
            </p>
          </div>
          <LbBadge variant={p.cuotasAtrasadas > 0 ? "danger" : "success"}>
            {p.cuotasPagadas} de {p.cuotasTotal} pagadas
          </LbBadge>
        </div>

        {vista.cuotas.length === 0 ? (
          <p className="lb-sp-empty">Aún no hay cuotas registradas en el cronograma.</p>
        ) : (
          <table className="lb-sp-table">
            <thead>
              <tr>
                <th>N°</th>
                <th>Vencimiento</th>
                <th>Capital</th>
                <th>Interés</th>
                <th>Total</th>
                <th>Estado</th>
                {vista.puedeOperar ? <th>Acción</th> : null}
              </tr>
            </thead>
            <tbody>
              {vista.cuotas.map((c) => (
                <tr key={c.id}>
                  <td data-label="N°" className="lb-sp-cell-strong lb-sp-td-primary">
                    Cuota {c.numero}
                  </td>
                  <td data-label="Vencimiento" className="lb-sp-cell-num lb-sp-td-stack">
                    {formatearFechaUiSupervision(c.fechaVencimiento)}
                    {c.pagadoEn ? (
                      <span className="lb-sp-cell-sub">
                        Pagado {formatearFechaUiSupervision(c.pagadoEn)}
                      </span>
                    ) : null}
                  </td>
                  <td data-label="Capital" className="lb-sp-cell-num">
                    {formatearMonedaSupervision(c.capital, c.moneda)}
                  </td>
                  <td data-label="Interés" className="lb-sp-cell-num">
                    {formatearMonedaSupervision(c.interes, c.moneda)}
                  </td>
                  <td data-label="Total" className="lb-sp-cell-num lb-sp-cell-strong">
                    {formatearMonedaSupervision(c.total, c.moneda)}
                  </td>
                  <td data-label="Estado" className="lb-sp-td-stack">
                    <LbBadge variant={varianteEstadoCuota(c.estadoEfectivo)}>
                      {ETIQUETA_ESTADO_CUOTA[c.estadoEfectivo]}
                    </LbBadge>
                    {c.diasAtraso > 0 ? (
                      <span
                        className={
                          c.estadoEfectivo === "PAGADA"
                            ? "lb-sp-cell-sub"
                            : "lb-sp-cell-sub lb-sp-cell-danger"
                        }
                      >
                        {c.diasAtraso} {c.diasAtraso === 1 ? "día" : "días"} de atraso
                      </span>
                    ) : null}
                  </td>
                  {vista.puedeOperar ? (
                    <td data-label="Acción">
                      {c.estadoEfectivo === "PAGADA" ? (
                        <span className="lb-sp-card-sub">
                          {c.referenciaPago ? `Ref. ${c.referenciaPago}` : "Registrado"}
                        </span>
                      ) : (
                        <LbButton size="sm" variant="secondary" onClick={() => abrirPagoCuota(c)}>
                          Registrar pago recibido
                        </LbButton>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {cuotaPagoActiva && vista.puedeOperar ? (
        <form className="lb-sp-form" onSubmit={manejarRegistrarPago}>
          <div className="lb-sp-row-between">
            <h3 className="lb-sp-card-title">
              Registrar pago recibido · Cuota {cuotaPagoActiva.numero}
            </h3>
            <LbButton size="sm" variant="ghost" onClick={() => setCuotaPagoActiva(null)}>
              Cancelar
            </LbButton>
          </div>
          <div className="lb-sp-form-grid lb-sp-form-grid--three">
            <label className="lb-sp-field">
              <span className="lb-sp-label">Fecha de pago</span>
              <input
                type="date"
                className="lb-sp-input"
                value={pagoFecha}
                onChange={(e) => setPagoFecha(e.target.value)}
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Monto recibido ({cuotaPagoActiva.moneda})</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="lb-sp-input"
                value={pagoMonto}
                onChange={(e) => setPagoMonto(e.target.value)}
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Referencia bancaria (opcional)</span>
              <input
                type="text"
                className="lb-sp-input"
                value={pagoReferencia}
                onChange={(e) => setPagoReferencia(e.target.value)}
                placeholder="OP-001234"
              />
            </label>
          </div>
          <div className="lb-sp-actions">
            <LbButton type="submit" disabled={guardando}>
              {guardando ? "Registrando..." : "Confirmar pago recibido"}
            </LbButton>
          </div>
        </form>
      ) : null}

      {vista.puedeOperar ? (
        <form className="lb-sp-form" onSubmit={manejarCrearCuota}>
          <h3 className="lb-sp-card-title">Agregar cuota al cronograma</h3>
          <div className="lb-sp-form-grid">
            <label className="lb-sp-field">
              <span className="lb-sp-label">Número de cuota</span>
              <input
                type="number"
                min="1"
                max="600"
                className="lb-sp-input"
                value={cuotaNumero}
                onChange={(e) => setCuotaNumero(e.target.value)}
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Fecha de vencimiento</span>
              <input
                type="date"
                className="lb-sp-input"
                value={cuotaVence}
                onChange={(e) => setCuotaVence(e.target.value)}
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Capital ({p.moneda})</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="lb-sp-input"
                value={cuotaCapital}
                onChange={(e) => setCuotaCapital(e.target.value)}
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Interés ({p.moneda})</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="lb-sp-input"
                value={cuotaInteres}
                onChange={(e) => setCuotaInteres(e.target.value)}
                required
              />
            </label>
          </div>
          <div className="lb-sp-actions">
            <LbButton type="submit" disabled={guardando}>
              {guardando ? "Agregando..." : "Agregar cuota"}
            </LbButton>
          </div>
        </form>
      ) : null}
    </div>
  );

  const contenidoGarantias = (
    <div className="lb-sp-stack">
      <div className="lb-sp-card">
        <div className="lb-sp-row-between">
          <strong>LTV = saldo ÷ tasación vigente</strong>
          <span className="lb-sp-card-sub">
            Alerta {formatearPorcentajeSupervision(vista.configuracionLtv.ltvAlertaPct)} · tope{" "}
            {formatearPorcentajeSupervision(vista.configuracionLtv.ltvTopePct)}
          </span>
        </div>

        <div className="lb-sp-ltv-wrap">
          <div
            className="lb-sp-ltv-track"
            role="meter"
            aria-label="Relación saldo sobre tasación vigente"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={p.ltvPct !== null ? Math.min(100, ltvNum) : 0}
          >
            <div className={ltvFillClase} style={{ width: barraAnchoPct(p.ltvPct) }} />
            <span
              className="lb-sp-ltv-marker"
              style={{ left: barraAnchoPct(vista.configuracionLtv.ltvAlertaPct) }}
              title={`Umbral de alerta: ${formatearPorcentajeSupervision(vista.configuracionLtv.ltvAlertaPct)}`}
            />
            <span
              className="lb-sp-ltv-marker"
              style={{ left: barraAnchoPct(vista.configuracionLtv.ltvTopePct) }}
              title={`Tope: ${formatearPorcentajeSupervision(vista.configuracionLtv.ltvTopePct)}`}
            />
          </div>
          <span className={ltvValueClase}>
            {p.ltvPct !== null ? formatearPorcentajeSupervision(p.ltvPct) : "Sin tasación"}
          </span>
        </div>

        <div className="lb-sp-row-between">
          <span className="lb-sp-card-sub">
            Saldo {formatearMonedaSupervision(p.saldoCapital, p.moneda)} · tasación vigente{" "}
            {formatearMonedaSupervision(p.tasacionVigente, p.moneda)}
            {vista.tasacionFechaReciente
              ? ` (actualizada ${formatearFechaUiSupervision(vista.tasacionFechaReciente)})`
              : ""}
          </span>
          <LbBadge
            variant={
              p.ltvEstado === "TOPE"
                ? "danger"
                : p.ltvEstado === "ALERTA"
                  ? "warning"
                  : p.ltvEstado === "NORMAL"
                    ? "success"
                    : "neutral"
            }
          >
            {ETIQUETA_ESTADO_LTV[p.ltvEstado]}
          </LbBadge>
        </div>
      </div>

      <div className="lb-sp-card lb-sp-card--flush">
        <div className="lb-sp-card-header">
          <h3 className="lb-sp-card-title">Garantías del proyecto</h3>
        </div>
        {vista.garantias.length === 0 ? (
          <p className="lb-sp-empty">Aún no se han registrado garantías para este proyecto.</p>
        ) : (
          <table className="lb-sp-table">
            <thead>
              <tr>
                <th>Garantía</th>
                <th>Tasación vigente</th>
                <th>Estado</th>
                <th>Vence o renueva</th>
                {vista.puedeOperar ? <th>Acción</th> : null}
              </tr>
            </thead>
            <tbody>
              {vista.garantias.map((g) => {
                const vencimientoTexto = [
                  g.venceTasacionEn
                    ? `Tasación ${formatearFechaUiSupervision(g.venceTasacionEn)}`
                    : null,
                  g.vencePolizaORenuevaEn
                    ? `Póliza ${formatearFechaUiSupervision(g.vencePolizaORenuevaEn)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <tr key={g.id}>
                    <td data-label="Garantía" className="lb-sp-td-primary">
                      <strong>{g.titulo}</strong>
                      <span className="lb-sp-cell-sub">
                        {ETIQUETA_TIPO_GARANTIA[g.tipo]}
                        {g.computaEnLtv ? " · Computa en LTV" : ""}
                      </span>
                      <span className="lb-sp-cell-sub">{g.detalle}</span>
                    </td>
                    <td data-label="Tasación" className="lb-sp-cell-num lb-sp-td-stack">
                      {g.tasacionVigente
                        ? formatearMonedaSupervision(g.tasacionVigente, g.moneda ?? p.moneda)
                        : "—"}
                      {g.fechaTasacion ? (
                        <span className="lb-sp-cell-sub">
                          {formatearFechaUiSupervision(g.fechaTasacion)}
                        </span>
                      ) : null}
                    </td>
                    <td data-label="Estado">
                      <LbBadge variant={varianteEstadoGarantia(g.estado)}>
                        {ETIQUETA_ESTADO_GARANTIA[g.estado]}
                      </LbBadge>
                    </td>
                    <td data-label="Vence o renueva" className="lb-sp-td-stack">
                      {vencimientoTexto || "—"}
                      {g.diasParaVencerPoliza !== null && g.diasParaVencerPoliza <= 30 ? (
                        <span
                          className={
                            g.diasParaVencerPoliza <= 0
                              ? "lb-sp-cell-sub lb-sp-cell-danger"
                              : "lb-sp-cell-sub lb-sp-cell-warning"
                          }
                        >
                          {g.diasParaVencerPoliza < 0
                            ? `Póliza vencida hace ${Math.abs(g.diasParaVencerPoliza)} días`
                            : `Póliza vence en ${g.diasParaVencerPoliza} días`}
                        </span>
                      ) : null}
                      {g.diasParaVencerTasacion !== null && g.diasParaVencerTasacion <= 30 ? (
                        <span
                          className={
                            g.diasParaVencerTasacion <= 0
                              ? "lb-sp-cell-sub lb-sp-cell-danger"
                              : "lb-sp-cell-sub lb-sp-cell-warning"
                          }
                        >
                          {g.diasParaVencerTasacion < 0
                            ? `Tasación vencida hace ${Math.abs(g.diasParaVencerTasacion)} días`
                            : `Tasación vence en ${g.diasParaVencerTasacion} días`}
                        </span>
                      ) : null}
                    </td>
                    {vista.puedeOperar ? (
                      <td data-label="Acción">
                        <LbButton
                          size="sm"
                          variant="secondary"
                          onClick={() => cargarGarantiaParaEditar(g)}
                        >
                          Editar
                        </LbButton>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {vista.puedeOperar ? (
        <form className="lb-sp-form" onSubmit={manejarGuardarGarantia}>
          <div className="lb-sp-row-between">
            <h3 className="lb-sp-card-title">
              {garantiaEditandoId ? "Editar garantía y tasación" : "Agregar garantía"}
            </h3>
            {garantiaEditandoId ? (
              <LbButton size="sm" variant="ghost" onClick={limpiarFormGarantia}>
                Cancelar edición
              </LbButton>
            ) : null}
          </div>

          <div className="lb-sp-form-grid">
            <label className="lb-sp-field">
              <span className="lb-sp-label">Tipo de garantía</span>
              <select
                className="lb-sp-select"
                value={garTipo}
                onChange={(e) => setGarTipo(e.target.value as TipoGarantiaProyectoCodigo)}
              >
                {TIPOS_GARANTIA_PROYECTO.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {ETIQUETA_TIPO_GARANTIA[tipo]}
                  </option>
                ))}
              </select>
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Estado</span>
              <select
                className="lb-sp-select"
                value={garEstado}
                onChange={(e) => setGarEstado(e.target.value as EstadoGarantiaProyectoCodigo)}
              >
                {ESTADOS_GARANTIA_PROYECTO.map((st) => (
                  <option key={st} value={st}>
                    {ETIQUETA_ESTADO_GARANTIA[st]}
                  </option>
                ))}
              </select>
            </label>
            <label className="lb-sp-field lb-sp-span-2">
              <span className="lb-sp-label">Título</span>
              <input
                type="text"
                className="lb-sp-input"
                value={garTitulo}
                onChange={(e) => setGarTitulo(e.target.value)}
                placeholder="Hipoteca 1er rango sobre inmueble"
                required
              />
            </label>
            <label className="lb-sp-field lb-sp-span-2">
              <span className="lb-sp-label">Detalle</span>
              <input
                type="text"
                className="lb-sp-input"
                value={garDetalle}
                onChange={(e) => setGarDetalle(e.target.value)}
                placeholder="Partida registral, ubicación o cobertura endosada"
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Valor declarado ({p.moneda}, opcional)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="lb-sp-input"
                value={garValorDeclarado}
                onChange={(e) => setGarValorDeclarado(e.target.value)}
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Tasación vigente ({p.moneda}, opcional)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="lb-sp-input"
                value={garTasacion}
                onChange={(e) => setGarTasacion(e.target.value)}
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Fecha de tasación (opcional)</span>
              <input
                type="date"
                className="lb-sp-input"
                value={garFechaTasacion}
                onChange={(e) => setGarFechaTasacion(e.target.value)}
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Vence tasación (opcional)</span>
              <input
                type="date"
                className="lb-sp-input"
                value={garVenceTasacion}
                onChange={(e) => setGarVenceTasacion(e.target.value)}
              />
            </label>
            <label className="lb-sp-field lb-sp-span-2">
              <span className="lb-sp-label">Vence o renueva póliza (opcional)</span>
              <input
                type="date"
                className="lb-sp-input"
                value={garVencePoliza}
                onChange={(e) => setGarVencePoliza(e.target.value)}
              />
            </label>
          </div>

          <label className="lb-sp-checkbox-row">
            <input
              type="checkbox"
              checked={garComputaLtv}
              onChange={(e) => setGarComputaLtv(e.target.checked)}
            />
            <span>Computar esta tasación en el cálculo del LTV</span>
          </label>

          <div className="lb-sp-actions">
            <LbButton type="submit" disabled={guardando}>
              {guardando
                ? "Guardando..."
                : garantiaEditandoId
                  ? "Guardar cambios de garantía"
                  : "Registrar garantía"}
            </LbButton>
          </div>
        </form>
      ) : null}
    </div>
  );

  const contenidoReportes = (
    <div className="lb-sp-stack">
      <div className="lb-sp-card lb-sp-card--flush">
        <div className="lb-sp-card-header">
          <div>
            <h3 className="lb-sp-card-title">Reportes del originador</h3>
            <p className="lb-sp-card-sub">
              Los archivos adjuntos se almacenan como documentos internos y no son visibles para
              inversionistas.
            </p>
          </div>
        </div>

        {vista.reportes.length === 0 ? (
          <p className="lb-sp-empty">Aún no se han registrado reportes del originador.</p>
        ) : (
          <table className="lb-sp-table">
            <thead>
              <tr>
                <th>Periodo</th>
                <th>Documento</th>
                <th>Revisión</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {vista.reportes.map((r) => (
                <tr key={r.id}>
                  <td data-label="Periodo" className="lb-sp-cell-strong lb-sp-td-primary">
                    {formatearPeriodoSupervision(r.periodo)}
                  </td>
                  <td data-label="Documento" className="lb-sp-td-stack">
                    <strong>{r.nombre}</strong>
                    <span className="lb-sp-cell-sub">
                      {r.subidoPorNombre ? `Subido por ${r.subidoPorNombre}` : "Sin remitente"}
                      {r.documentoNombreArchivo ? ` · ${r.documentoNombreArchivo}` : ""}
                    </span>
                    {r.observacionRevision ? (
                      <span className="lb-sp-cell-sub">Obs.: {r.observacionRevision}</span>
                    ) : null}
                  </td>
                  <td data-label="Revisión" className="lb-sp-td-stack">
                    <LbBadge variant={varianteEstadoReporte(r.estadoRevision)}>
                      {ETIQUETA_REVISION_REPORTE[r.estadoRevision]}
                    </LbBadge>
                    {r.revisadoPorCorreo ? (
                      <span className="lb-sp-cell-sub">{r.revisadoPorCorreo}</span>
                    ) : null}
                  </td>
                  <td data-label="Acciones">
                    <div className="lb-sp-actions">
                      {r.documentoId ? (
                        <a
                          href={`${apiBasePath}/documentos/${encodeURIComponent(r.documentoId)}/descargar`}
                          className="lb-sp-link"
                        >
                          Descargar
                        </a>
                      ) : null}
                      {vista.puedeOperar ? (
                        <LbButton
                          size="sm"
                          variant="secondary"
                          onClick={() => abrirRevisionReporte(r)}
                        >
                          Revisar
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

      {reporteRevision && vista.puedeOperar ? (
        <form className="lb-sp-form" onSubmit={manejarRevisarReporte}>
          <div className="lb-sp-row-between">
            <h3 className="lb-sp-card-title">
              Revisar reporte · {reporteRevision.nombre} (
              {formatearPeriodoSupervision(reporteRevision.periodo)})
            </h3>
            <LbButton size="sm" variant="ghost" onClick={() => setReporteRevision(null)}>
              Cancelar
            </LbButton>
          </div>
          <div className="lb-sp-form-grid">
            <label className="lb-sp-field">
              <span className="lb-sp-label">Estado de revisión</span>
              <select
                className="lb-sp-select"
                value={revEstado}
                onChange={(e) =>
                  setRevEstado(e.target.value as EstadoRevisionReporteOriginadorCodigo)
                }
              >
                {ESTADOS_REVISION_REPORTE.map((st) => (
                  <option key={st} value={st}>
                    {ETIQUETA_REVISION_REPORTE[st]}
                  </option>
                ))}
              </select>
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">
                Observación {revEstado === "OBSERVADO" ? "(obligatoria)" : "(opcional)"}
              </span>
              <input
                type="text"
                className="lb-sp-input"
                value={revObservacion}
                onChange={(e) => setRevObservacion(e.target.value)}
                required={revEstado === "OBSERVADO"}
              />
            </label>
          </div>
          <div className="lb-sp-actions">
            <LbButton type="submit" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar revisión"}
            </LbButton>
          </div>
        </form>
      ) : null}

      {vista.puedeOperar ? (
        <form className="lb-sp-form" onSubmit={manejarSubirReporte}>
          <h3 className="lb-sp-card-title">Subir o registrar reporte del originador</h3>
          <div className="lb-sp-form-grid">
            <label className="lb-sp-field">
              <span className="lb-sp-label">Periodo</span>
              <input
                type="month"
                className="lb-sp-input"
                value={repPeriodo}
                onChange={(e) => setRepPeriodo(e.target.value)}
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Estado inicial (opcional)</span>
              <select
                className="lb-sp-select"
                value={repEstadoInicial}
                onChange={(e) =>
                  setRepEstadoInicial(e.target.value as EstadoRevisionReporteOriginadorCodigo | "")
                }
              >
                <option value="">Automático (Por revisar / Faltante)</option>
                {ESTADOS_REVISION_REPORTE.map((st) => (
                  <option key={st} value={st}>
                    {ETIQUETA_REVISION_REPORTE[st]}
                  </option>
                ))}
              </select>
            </label>
            <label className="lb-sp-field lb-sp-span-2">
              <span className="lb-sp-label">Nombre del reporte</span>
              <input
                type="text"
                className="lb-sp-input"
                value={repNombre}
                onChange={(e) => setRepNombre(e.target.value)}
                placeholder="Informe de avance de obra o estados financieros mensuales"
                required
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Remitente (opcional)</span>
              <input
                type="text"
                className="lb-sp-input"
                value={repRemitente}
                onChange={(e) => setRepRemitente(e.target.value)}
              />
            </label>
            <label className="lb-sp-field">
              <span className="lb-sp-label">Archivo (opcional, máx. 20 MB)</span>
              <input
                key={repInputKey}
                type="file"
                className="lb-sp-input"
                accept={ACEPTAR_ARCHIVOS_INPUT}
                onChange={(e) => setRepArchivo(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
          <div className="lb-sp-actions">
            <LbButton type="submit" disabled={guardando}>
              {guardando ? "Registrando..." : "Registrar reporte"}
            </LbButton>
          </div>
        </form>
      ) : null}
    </div>
  );

  const contenidoBitacora = (
    <div className="lb-sp-card lb-sp-card--flush">
      <div className="lb-sp-card-header">
        <h3 className="lb-sp-card-title">Bitácora de auditoría del proyecto</h3>
      </div>
      {vista.bitacora.length === 0 ? (
        <p className="lb-sp-empty">Aún no hay eventos registrados en la bitácora.</p>
      ) : (
        <div className="lb-sp-log-list">
          {vista.bitacora.map((item) => (
            <div key={item.id} className="lb-sp-log-item">
              <span className="lb-sp-card-sub">{formatearFechaHoraLima(item.createdAt)}</span>
              <span className="lb-sp-cell-strong">{item.actorEmail ?? "Sistema"}</span>
              <span>{etiquetaAccionBitacoraSupervision(item.action)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="lb-sp-stack">
      <div className="lb-sp-row-between">
        <div className="lb-sp-breadcrumb">
          <Link href={`${rutaBase}?fondo=${encodeURIComponent(p.fondoId)}`} className="lb-sp-link">
            {vista.fondoNombre}
          </Link>
          <span aria-hidden="true">›</span>
          <span>{p.nombre}</span>
        </div>

        <div className="lb-sp-pager">
          {anterior ? (
            <Link
              href={`${rutaBase}?fondo=${encodeURIComponent(p.fondoId)}&operacion=${encodeURIComponent(anterior.id)}`}
              className="lb-sp-pager-link"
            >
              ‹ Anterior
            </Link>
          ) : null}
          {proyectosFondo.length > 0 && idxActual >= 0 ? (
            <span>
              {idxActual + 1} de {proyectosFondo.length}
            </span>
          ) : null}
          {siguiente ? (
            <Link
              href={`${rutaBase}?fondo=${encodeURIComponent(p.fondoId)}&operacion=${encodeURIComponent(siguiente.id)}`}
              className="lb-sp-pager-link"
            >
              Siguiente ›
            </Link>
          ) : null}
        </div>
      </div>

      <section className="lb-sp-project-hero">
        <div className="lb-sp-stack">
          <h2 className="lb-sp-project-title">{p.nombre}</h2>
          <p className="lb-sp-card-sub">
            {p.originadorNombre ?? "Originador por confirmar"} ·{" "}
            {ETIQUETA_TIPO_PROYECTO[p.tipo] ?? p.tipo}
            {vista.desembolsoFecha
              ? ` · desembolsado ${formatearFechaUiSupervision(vista.desembolsoFecha)}`
              : ""}
          </p>
        </div>

        <div className="lb-sp-project-balance-block">
          <span
            className="lb-sp-project-balance"
            title={formatearMonedaSupervision(p.saldoCapital, p.moneda)}
          >
            {formatearMonedaCompactaSupervision(p.saldoCapital, p.moneda)}
          </span>
          <span className="lb-sp-card-sub">
            Saldo · responsable {p.responsableNombre ?? "Por asignar"}
          </span>
        </div>
      </section>

      {alertasActivas.length > 0 ? (
        <div
          className={
            hayAlertaDanger
              ? "lb-sp-alert-banner"
              : "lb-sp-alert-banner lb-sp-alert-banner--warning"
          }
          role="status"
        >
          <span>
            {alertasActivas.length === 1
              ? "Alerta activa de supervisión:"
              : `${alertasActivas.length} alertas activas de supervisión:`}
          </span>
          {alertasActivas.slice(0, 3).map((a) => (
            <span key={a.claveUnica}>· {a.mensaje}</span>
          ))}
        </div>
      ) : null}

      {mensajeOk ? <LbAlert variant="success">{mensajeOk}</LbAlert> : null}
      {mensajeError ? <LbAlert variant="danger">{mensajeError}</LbAlert> : null}

      <LbTabs
        ariaLabel="Secciones de la ficha del proyecto"
        defaultTabId={validarTab(tabInicial)}
        items={[
          { id: "seguimiento", label: "Seguimiento", content: contenidoSeguimiento },
          { id: "cronograma", label: "Cronograma de pagos", content: contenidoCronograma },
          { id: "garantias", label: "Garantías y LTV", content: contenidoGarantias },
          { id: "reportes", label: "Reportes del originador", content: contenidoReportes },
          { id: "bitacora", label: "Bitácora", content: contenidoBitacora },
        ]}
      />
    </div>
  );
}
