"use client";

import { useState } from "react";
import { LbAlert, LbBadge, LbButton, type LbBadgeVariant } from "@/components/ui";
import {
  ETIQUETA_ESTADO_SOLICITUD,
  ETIQUETA_PROVEEDOR_FIRMA,
  ETIQUETA_TIPO_DOCUMENTO_SUSCRIPCION,
  calcularCuotasEmitidas,
  formatearCuotasSuscripcion,
  formatearFechaCortaSuscripcion,
  formatearMontoSuscripcion,
  type EstadoSolicitudSuscripcion,
} from "@/lib/suscripcion";
import type {
  BandejaSuscripcionesBackofficeDTO,
  SolicitudSuscripcionDTO,
} from "@/server/suscripcion/types";

type FiltroEstado = "PENDIENTE_APORTE" | "CONFIRMADA" | "PENDIENTE_FIRMA" | "OBSERVADA" | "TODAS";

const PESTANAS: readonly { clave: FiltroEstado; etiqueta: string }[] = [
  { clave: "PENDIENTE_APORTE", etiqueta: "Pendiente de aporte" },
  { clave: "CONFIRMADA", etiqueta: "Confirmadas" },
  { clave: "PENDIENTE_FIRMA", etiqueta: "Pendiente de firma" },
  { clave: "OBSERVADA", etiqueta: "Observadas" },
  { clave: "TODAS", etiqueta: "Todas" },
];

function fechaHoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function varianteEstado(estado: EstadoSolicitudSuscripcion): LbBadgeVariant {
  switch (estado) {
    case "CONFIRMADA":
      return "success";
    case "PENDIENTE_APORTE":
      return "info";
    case "PENDIENTE_FIRMA":
    case "BORRADOR_DOCUMENTOS":
      return "warning";
    case "OBSERVADA":
    case "ANULADA":
      return "danger";
  }
}

function conteoPestana(
  conteos: Record<EstadoSolicitudSuscripcion, number>,
  clave: FiltroEstado,
): number {
  if (clave === "TODAS") {
    return (
      conteos.BORRADOR_DOCUMENTOS +
      conteos.PENDIENTE_FIRMA +
      conteos.PENDIENTE_APORTE +
      conteos.CONFIRMADA +
      conteos.OBSERVADA +
      conteos.ANULADA
    );
  }
  return conteos[clave];
}

function calcularVistaPreviaCuotas(monto: string, valorCuota: string): string | null {
  try {
    const limpio = valorCuota.trim().replaceAll(",", "");
    if (!limpio) {
      return null;
    }
    const cuotas = calcularCuotasEmitidas(monto, limpio);
    return formatearCuotasSuscripcion(cuotas, 4);
  } catch {
    return null;
  }
}

interface TarjetaSolicitudProps {
  solicitud: SolicitudSuscripcionDTO;
  ocupado: boolean;
  onConfirmar: (
    solicitudId: string,
    datos: { fechaAporte: string; valorCuotaUsado: string; observacion: string },
  ) => Promise<void>;
  onCambiarEstado: (
    solicitudId: string,
    accion: "observar" | "anular",
    observacion: string,
  ) => Promise<void>;
}

function TarjetaSolicitudBackoffice({
  solicitud,
  ocupado,
  onConfirmar,
  onCambiarEstado,
}: TarjetaSolicitudProps) {
  const [fechaAporte, setFechaAporte] = useState<string>(fechaHoyIso());
  const [valorCuota, setValorCuota] = useState<string>(
    solicitud.ultimoValorCuotaFondo ?? "1.00000000",
  );
  const [obsConfirmacion, setObsConfirmacion] = useState<string>("");
  const [panelAccion, setPanelAccion] = useState<"observar" | "anular" | null>(null);
  const [motivoAccion, setMotivoAccion] = useState<string>("");

  const previewCuotas = calcularVistaPreviaCuotas(solicitud.monto, valorCuota);
  const puedeObservar =
    solicitud.estado === "PENDIENTE_FIRMA" || solicitud.estado === "PENDIENTE_APORTE";
  const puedeAnular = solicitud.estado !== "CONFIRMADA" && solicitud.estado !== "ANULADA";

  return (
    <article className="lb-bos-card">
      <div className="lb-bos-card-head">
        <div className="lb-bos-card-title-block">
          <div className="lb-bos-card-title-row">
            <h2 className="lb-bos-card-title">{solicitud.firmanteNombre}</h2>
            <LbBadge variant={varianteEstado(solicitud.estado)}>
              {ETIQUETA_ESTADO_SOLICITUD[solicitud.estado]}
            </LbBadge>
          </div>
          <span className="lb-bos-card-sub">
            {solicitud.firmanteDocumentoEnmascarado} · {solicitud.firmanteCorreo} ·{" "}
            {solicitud.fondoNombre} ({solicitud.fondoCodigo})
          </span>
        </div>

        <div className="lb-bos-card-amount">
          <span className="lb-bos-amount-value">
            {formatearMontoSuscripcion(solicitud.monto, solicitud.moneda)}
          </span>
          <span className="lb-bos-ref">Ref. {solicitud.codigoReferenciaAporte}</span>
        </div>
      </div>

      <div className="lb-bos-meta-grid">
        <div className="lb-bos-meta-item">
          <span className="lb-bos-meta-label">Cuenta destino del fondo ({solicitud.moneda})</span>
          <span className="lb-bos-meta-value">
            {solicitud.cuentaDestino
              ? solicitud.cuentaDestino.numeroEnmascarado
                  .toLowerCase()
                  .startsWith(solicitud.cuentaDestino.banco.toLowerCase())
                ? solicitud.cuentaDestino.numeroEnmascarado
                : `${solicitud.cuentaDestino.banco} · ${solicitud.cuentaDestino.numeroEnmascarado}`
              : "Sin cuenta configurada"}
          </span>
        </div>
        <div className="lb-bos-meta-item">
          <span className="lb-bos-meta-label">Fecha de solicitud</span>
          <span className="lb-bos-meta-value">
            {formatearFechaCortaSuscripcion(solicitud.createdAtIso)}
          </span>
        </div>
        <div className="lb-bos-meta-item">
          <span className="lb-bos-meta-label">Firma electrónica</span>
          <span className="lb-bos-meta-value">
            {solicitud.firmadoEnIso
              ? `${formatearFechaCortaSuscripcion(solicitud.firmadoEnIso)} · ${solicitud.documentosFirmados.length} docs`
              : "Pendiente de firma"}
          </span>
        </div>
        <div className="lb-bos-meta-item">
          <span className="lb-bos-meta-label">Último valor cuota</span>
          <span className="lb-bos-meta-value">
            {solicitud.ultimoValorCuotaFondo
              ? `${solicitud.moneda} ${solicitud.ultimoValorCuotaFondo}`
              : "Sin historial (base 1.00000000)"}
          </span>
        </div>
      </div>

      {solicitud.documentosFirmados.length > 0 ? (
        <div className="lb-bos-docs-row">
          <p className="lb-bos-docs-title">
            Documentos firmados ·{" "}
            {ETIQUETA_PROVEEDOR_FIRMA[solicitud.documentosFirmados[0]!.proveedor]}
          </p>
          <div className="lb-bos-docs-list">
            {solicitud.documentosFirmados.map((doc) => (
              <a
                key={doc.id}
                href={`/backoffice/suscripciones/api/documentos/${encodeURIComponent(doc.id)}`}
                className="lb-bos-doc-link"
              >
                {ETIQUETA_TIPO_DOCUMENTO_SUSCRIPCION[doc.tipo]} (PDF)
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {solicitud.estado === "PENDIENTE_APORTE" ? (
        <div className="lb-bos-confirm-box">
          <p className="lb-bos-confirm-title">Confirmar aporte recibido</p>
          <div className="lb-bos-confirm-grid">
            <label className="lb-bos-field" htmlFor={`fecha-${solicitud.id}`}>
              Fecha de aporte en banco
              <input
                id={`fecha-${solicitud.id}`}
                type="date"
                className="lb-bos-input"
                value={fechaAporte}
                onChange={(e) => setFechaAporte(e.target.value)}
                required
              />
            </label>

            <label className="lb-bos-field" htmlFor={`vc-${solicitud.id}`}>
              Valor cuota a usar ({solicitud.moneda})
              <input
                id={`vc-${solicitud.id}`}
                type="text"
                inputMode="decimal"
                className="lb-bos-input"
                value={valorCuota}
                onChange={(e) => setValorCuota(e.target.value)}
                required
              />
            </label>

            <label className="lb-bos-field" htmlFor={`obs-${solicitud.id}`}>
              Observación interna (opcional)
              <input
                id={`obs-${solicitud.id}`}
                type="text"
                className="lb-bos-input"
                placeholder="Ej. Abono verificado en extracto"
                value={obsConfirmacion}
                onChange={(e) => setObsConfirmacion(e.target.value)}
              />
            </label>
          </div>

          <div className="lb-bos-secondary-actions">
            <span className="lb-bos-preview-cuotas">
              {previewCuotas
                ? `Cuotas de participación a emitir: ${previewCuotas}`
                : "Ingresa un valor cuota positivo para calcular las cuotas a emitir."}
            </span>

            <LbButton
              variant="primary"
              size="sm"
              disabled={ocupado || !previewCuotas || !fechaAporte}
              onClick={() =>
                onConfirmar(solicitud.id, {
                  fechaAporte,
                  valorCuotaUsado: valorCuota,
                  observacion: obsConfirmacion,
                })
              }
            >
              {ocupado ? "Confirmando..." : "Confirmar aporte recibido"}
            </LbButton>
          </div>
        </div>
      ) : null}

      {solicitud.estado === "CONFIRMADA" ? (
        <LbAlert variant="success" title="Aporte confirmado y cuotas emitidas">
          Confirmado el{" "}
          {solicitud.confirmadoEnIso
            ? formatearFechaCortaSuscripcion(solicitud.confirmadoEnIso)
            : "—"}{" "}
          por {solicitud.confirmadoPorCorreo ?? "backoffice"}. Suscripción:{" "}
          <strong>{solicitud.suscripcionCreadaId ?? "—"}</strong> · Aporte:{" "}
          <strong>{solicitud.aporteCreadoId ?? "—"}</strong>.
        </LbAlert>
      ) : null}

      {solicitud.observacionBackoffice && solicitud.estado !== "CONFIRMADA" ? (
        <LbAlert variant="warning" title="Observación registrada">
          {solicitud.observacionBackoffice}
        </LbAlert>
      ) : null}

      {puedeObservar || puedeAnular ? (
        <div className="lb-bos-secondary-actions">
          <div className="lb-bos-btn-group">
            {puedeObservar ? (
              <LbButton
                variant="secondary"
                size="sm"
                disabled={ocupado}
                onClick={() => {
                  setPanelAccion(panelAccion === "observar" ? null : "observar");
                  setMotivoAccion("");
                }}
              >
                Observar solicitud
              </LbButton>
            ) : null}
            {puedeAnular ? (
              <LbButton
                variant="ghost"
                size="sm"
                disabled={ocupado}
                onClick={() => {
                  setPanelAccion(panelAccion === "anular" ? null : "anular");
                  setMotivoAccion("");
                }}
              >
                Anular solicitud
              </LbButton>
            ) : null}
          </div>
        </div>
      ) : null}

      {panelAccion ? (
        <div className="lb-bos-obs-box">
          <label className="lb-bos-field" htmlFor={`motivo-${solicitud.id}`}>
            {panelAccion === "observar"
              ? "Motivo de observación (visible para el inversionista)"
              : "Motivo de anulación"}
            <textarea
              id={`motivo-${solicitud.id}`}
              className="lb-bos-textarea"
              value={motivoAccion}
              onChange={(e) => setMotivoAccion(e.target.value)}
              placeholder="Describe brevemente el motivo (mínimo 5 caracteres)."
            />
          </label>
          <div className="lb-bos-btn-group">
            <LbButton
              variant="primary"
              size="sm"
              disabled={ocupado || motivoAccion.trim().length < 5}
              onClick={async () => {
                await onCambiarEstado(solicitud.id, panelAccion, motivoAccion);
                setPanelAccion(null);
                setMotivoAccion("");
              }}
            >
              {panelAccion === "observar" ? "Guardar observación" : "Confirmar anulación"}
            </LbButton>
            <LbButton variant="secondary" size="sm" onClick={() => setPanelAccion(null)}>
              Cancelar
            </LbButton>
          </div>
        </div>
      ) : null}
    </article>
  );
}

interface SuscripcionesBackofficeClientProps {
  bandejaInicial: BandejaSuscripcionesBackofficeDTO;
}

export function SuscripcionesBackofficeClient({
  bandejaInicial,
}: SuscripcionesBackofficeClientProps) {
  const [bandeja, setBandeja] = useState<BandejaSuscripcionesBackofficeDTO>(bandejaInicial);
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>("PENDIENTE_APORTE");
  const [fondoFiltro, setFondoFiltro] = useState<string>("");
  const [cargando, setCargando] = useState<boolean>(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  async function cargarBandeja(estado: FiltroEstado, fondoId: string) {
    setCargando(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ estado });
      if (fondoId) {
        qs.set("fondoId", fondoId);
      }
      const resp = await fetch(`/backoffice/suscripciones/api?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        datos?: BandejaSuscripcionesBackofficeDTO;
        error?: string;
      };
      if (!resp.ok || !json.ok || !json.datos) {
        setError(json.error ?? "No se pudo actualizar la bandeja de suscripciones.");
        return;
      }
      setBandeja(json.datos);
    } catch {
      setError("Error de conexión al consultar las solicitudes.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarConfirmar(
    solicitudId: string,
    datos: { fechaAporte: string; valorCuotaUsado: string; observacion: string },
  ) {
    setProcesandoId(solicitudId);
    setError(null);
    setMensajeOk(null);
    try {
      const resp = await fetch(
        `/backoffice/suscripciones/api/${encodeURIComponent(solicitudId)}/confirmar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(datos),
        },
      );
      const json = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !json.ok) {
        setError(json.error ?? "No se pudo confirmar el aporte.");
        return;
      }
      setMensajeOk(
        "Aporte confirmado. Se crearon la suscripción y el aporte en la cuenta del fondo.",
      );
      await cargarBandeja(estadoFiltro, fondoFiltro);
    } catch {
      setError("No se pudo conectar con el servidor para confirmar el aporte.");
    } finally {
      setProcesandoId(null);
    }
  }

  async function manejarCambiarEstado(
    solicitudId: string,
    accion: "observar" | "anular",
    observacion: string,
  ) {
    setProcesandoId(solicitudId);
    setError(null);
    setMensajeOk(null);
    try {
      const resp = await fetch(
        `/backoffice/suscripciones/api/${encodeURIComponent(solicitudId)}/${accion}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ observacion }),
        },
      );
      const json = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !json.ok) {
        setError(json.error ?? "No se pudo actualizar el estado de la solicitud.");
        return;
      }
      setMensajeOk(
        accion === "observar"
          ? "Solicitud marcada como observada."
          : "Solicitud anulada correctamente.",
      );
      await cargarBandeja(estadoFiltro, fondoFiltro);
    } catch {
      setError("No se pudo conectar con el servidor para actualizar la solicitud.");
    } finally {
      setProcesandoId(null);
    }
  }

  return (
    <div className="lb-bos-page">
      <header className="lb-bos-header">
        <div>
          <span className="lb-bos-eyebrow">Backoffice · Tesorería y registro</span>
          <h1 className="lb-bos-title">Suscripciones en línea</h1>
          <p className="lb-bos-lead">
            Revisa los documentos firmados por los inversionistas, verifica la transferencia en la
            cuenta bancaria del fondo y confirma el aporte para emitir las cuotas de participación.
          </p>
        </div>
      </header>

      <section className="lb-bos-kpis" aria-label="Resumen de solicitudes">
        <div className="lb-bos-kpi">
          <span className="lb-bos-kpi-label">Pendientes de aporte</span>
          <span className="lb-bos-kpi-value lb-bos-kpi-value--info">
            {bandeja.conteos.PENDIENTE_APORTE}
          </span>
        </div>
        <div className="lb-bos-kpi">
          <span className="lb-bos-kpi-label">Confirmadas</span>
          <span className="lb-bos-kpi-value lb-bos-kpi-value--success">
            {bandeja.conteos.CONFIRMADA}
          </span>
        </div>
        <div className="lb-bos-kpi">
          <span className="lb-bos-kpi-label">Pendientes de firma</span>
          <span className="lb-bos-kpi-value lb-bos-kpi-value--warning">
            {bandeja.conteos.PENDIENTE_FIRMA}
          </span>
        </div>
        <div className="lb-bos-kpi">
          <span className="lb-bos-kpi-label">Observadas</span>
          <span className="lb-bos-kpi-value lb-bos-kpi-value--danger">
            {bandeja.conteos.OBSERVADA}
          </span>
        </div>
      </section>

      <div className="lb-bos-toolbar">
        <div className="lb-bos-tabs" role="tablist" aria-label="Filtrar por estado">
          {PESTANAS.map((tab) => {
            const activa = estadoFiltro === tab.clave;
            return (
              <button
                key={tab.clave}
                type="button"
                role="tab"
                aria-selected={activa}
                className={activa ? "lb-bos-tab lb-bos-tab--active" : "lb-bos-tab"}
                onClick={() => {
                  setEstadoFiltro(tab.clave);
                  void cargarBandeja(tab.clave, fondoFiltro);
                }}
              >
                <span>{tab.etiqueta}</span>
                <span className="lb-bos-tab-count">
                  {conteoPestana(bandeja.conteos, tab.clave)}
                </span>
              </button>
            );
          })}
        </div>

        <label className="lb-bos-filter" htmlFor="filtro-fondo-suscripciones">
          Fondo
          <select
            id="filtro-fondo-suscripciones"
            className="lb-bos-select"
            value={fondoFiltro}
            onChange={(e) => {
              const nuevoFondo = e.target.value;
              setFondoFiltro(nuevoFondo);
              void cargarBandeja(estadoFiltro, nuevoFondo);
            }}
          >
            <option value="">Todos los fondos permitidos</option>
            {bandeja.fondos.map((fondo) => (
              <option key={fondo.id} value={fondo.id}>
                {fondo.nombre} ({fondo.moneda})
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <LbAlert variant="danger" title="No se pudo completar la acción">
          {error}
        </LbAlert>
      ) : null}

      {mensajeOk ? (
        <LbAlert variant="success" title="Operación registrada">
          {mensajeOk}
        </LbAlert>
      ) : null}

      {cargando ? (
        <div className="lb-bos-empty">Actualizando solicitudes...</div>
      ) : bandeja.solicitudes.length === 0 ? (
        <div className="lb-bos-empty">
          No hay solicitudes en esta vista con los filtros seleccionados.
        </div>
      ) : (
        <div className="lb-bos-list">
          {bandeja.solicitudes.map((solicitud) => (
            <TarjetaSolicitudBackoffice
              key={solicitud.id}
              solicitud={solicitud}
              ocupado={procesandoId === solicitud.id}
              onConfirmar={manejarConfirmar}
              onCambiarEstado={manejarCambiarEstado}
            />
          ))}
        </div>
      )}
    </div>
  );
}
