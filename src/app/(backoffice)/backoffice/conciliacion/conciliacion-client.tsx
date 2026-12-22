"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import { LbAlert, LbBadge, LbButton } from "@/components/ui";
import {
  CATEGORIAS_GASTO_BANCARIO,
  ETIQUETA_CONFIANZA_CONCILIACION,
  ETIQUETA_ESTADO_CONCILIACION,
  ETIQUETA_TIPO_VINCULO,
  formatearFechaCortaConciliacion,
  formatearFechaHoraLimaCorta,
  formatearMontoConciliacion,
  type CategoriaGastoBancario,
  type EstadoConciliacionMovimiento,
  type MovimientoConciliacionDTO,
  type NivelConfianzaConciliacion,
  type OpcionCandidatoDTO,
  type PanelConciliacionDTO,
  type ResultadoCargaExtractoDTO,
  type TipoVinculoConciliacion,
} from "@/lib/conciliacion";

interface ConciliacionClientProps {
  panelInicial: PanelConciliacionDTO;
}

type FiltroEstado = "TODOS" | EstadoConciliacionMovimiento;

function varianteBadgeEstado(
  estado: EstadoConciliacionMovimiento,
): "success" | "warning" | "neutral" {
  if (estado === "CONCILIADO") return "success";
  if (estado === "PENDIENTE") return "warning";
  return "neutral";
}

function varianteBadgeConfianza(
  confianza: NivelConfianzaConciliacion,
): "success" | "info" | "neutral" {
  if (confianza === "ALTA") return "success";
  if (confianza === "MEDIA") return "info";
  return "neutral";
}

function esMontoPositivo(montoStr: string): boolean {
  return !montoStr.trim().startsWith("-");
}

function etiquetaResumenCuentas(panel: PanelConciliacionDTO): string {
  const fondo = panel.fondos.find((f) => f.id === panel.fondoSeleccionadoId);
  const cuenta = panel.cuentas.find((c) => c.id === panel.cuentaSeleccionadaId);
  if (cuenta) {
    return `${cuenta.banco} ${cuenta.moneda} · ${cuenta.numeroEnmascarado}`;
  }
  if (fondo) {
    return `Cuentas ${fondo.nombre}`;
  }
  return "Cuentas bancarias PEN y USD · todos los fondos";
}

export function ConciliacionClient({ panelInicial }: ConciliacionClientProps) {
  const [panel, setPanel] = useState<PanelConciliacionDTO>(panelInicial);
  const [cargando, setCargando] = useState(false);
  const [accionEnCursoId, setAccionEnCursoId] = useState<string | null>(null);

  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  // Carga de extracto
  const [panelCargaAbierto, setPanelCargaAbierto] = useState(false);
  const [cuentaCargaId, setCuentaCargaId] = useState<string>(
    panelInicial.cuentaSeleccionadaId ?? panelInicial.cuentas[0]?.id ?? "",
  );
  const [archivoExtracto, setArchivoExtracto] = useState<File | null>(null);
  const [subiendoExtracto, setSubiendoExtracto] = useState(false);
  const [resultadoCarga, setResultadoCarga] = useState<ResultadoCargaExtractoDTO | null>(null);
  const [inputArchivoKey, setInputArchivoKey] = useState(0);

  // Modal corregir / clasificar
  const [movimientoModal, setMovimientoModal] = useState<MovimientoConciliacionDTO | null>(null);
  const [tipoSeleccionado, setTipoSeleccionado] =
    useState<TipoVinculoConciliacion>("SOLICITUD_SUSCRIPCION");
  const [entidadSeleccionadaId, setEntidadSeleccionadaId] = useState("");
  const [categoriaGasto, setCategoriaGasto] = useState<CategoriaGastoBancario>("ITF");
  const [notaModal, setNotaModal] = useState("");
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Modal detalle (Ver)
  const [movimientoDetalle, setMovimientoDetalle] = useState<MovimientoConciliacionDTO | null>(
    null,
  );

  useEffect(() => {
    function alPresionarEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMovimientoModal(null);
        setMovimientoDetalle(null);
      }
    }
    window.addEventListener("keydown", alPresionarEscape);
    return () => window.removeEventListener("keydown", alPresionarEscape);
  }, []);

  const cuentasDelFondo = useMemo(() => {
    if (!panel.fondoSeleccionadoId) {
      return panel.cuentas;
    }
    return panel.cuentas.filter((c) => c.fondoId === panel.fondoSeleccionadoId);
  }, [panel.cuentas, panel.fondoSeleccionadoId]);

  const candidatosMovimientoModal = useMemo<OpcionCandidatoDTO[]>(() => {
    if (!movimientoModal) return [];
    const todos = panel.candidatosPorFondo[movimientoModal.fondoId] ?? [];
    const positivo = esMontoPositivo(movimientoModal.monto);
    return todos.filter((c) => {
      if (c.moneda !== movimientoModal.moneda) return false;
      if (c.tipo !== tipoSeleccionado) return false;
      return positivo ? c.signoEsperado === "POSITIVO" : c.signoEsperado === "NEGATIVO";
    });
  }, [movimientoModal, panel.candidatosPorFondo, tipoSeleccionado]);

  async function refrescarPanel(opciones: {
    fondoId?: string | null;
    cuentaId?: string | null;
    estado?: FiltroEstado;
  }) {
    setCargando(true);
    setMensajeError(null);
    try {
      const params = new URLSearchParams();
      if (opciones.fondoId) params.set("fondoId", opciones.fondoId);
      if (opciones.cuentaId) params.set("cuentaId", opciones.cuentaId);
      if (opciones.estado) params.set("estado", opciones.estado);

      const resp = await fetch(`/backoffice/conciliacion/api?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        datos?: PanelConciliacionDTO;
        error?: string;
      };
      if (!resp.ok || !json.datos) {
        setMensajeError(json.error ?? "No se pudo actualizar la lista de movimientos.");
        return;
      }
      setPanel(json.datos);
      if (json.datos.cuentaSeleccionadaId) {
        setCuentaCargaId(json.datos.cuentaSeleccionadaId);
      } else if (json.datos.fondoSeleccionadoId) {
        const primeraCuentaFondo = json.datos.cuentas.find(
          (c) => c.fondoId === json.datos?.fondoSeleccionadoId,
        );
        if (primeraCuentaFondo) setCuentaCargaId(primeraCuentaFondo.id);
      }
    } catch {
      setMensajeError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  function seleccionarFondo(fondoId: string | null) {
    void refrescarPanel({
      fondoId,
      cuentaId: null,
      estado: panel.estadoFiltro,
    });
  }

  function seleccionarCuenta(cuentaId: string | null) {
    const cuenta = panel.cuentas.find((c) => c.id === cuentaId);
    void refrescarPanel({
      fondoId: cuenta ? cuenta.fondoId : panel.fondoSeleccionadoId,
      cuentaId,
      estado: panel.estadoFiltro,
    });
  }

  function seleccionarEstado(estado: FiltroEstado) {
    void refrescarPanel({
      fondoId: panel.fondoSeleccionadoId,
      cuentaId: panel.cuentaSeleccionadaId,
      estado,
    });
  }

  async function manejarCargaExtracto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensajeError(null);
    setMensajeOk(null);
    setResultadoCarga(null);

    if (!cuentaCargaId) {
      setMensajeError("Selecciona una cuenta bancaria antes de cargar el extracto.");
      return;
    }
    if (!archivoExtracto) {
      setMensajeError("Adjunta un archivo .csv o .xlsx exportado de Interbank.");
      return;
    }

    setSubiendoExtracto(true);
    try {
      const formData = new FormData();
      formData.append("cuentaId", cuentaCargaId);
      formData.append("archivo", archivoExtracto);

      const resp = await fetch("/backoffice/conciliacion/api/extracto", {
        method: "POST",
        body: formData,
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        datos?: ResultadoCargaExtractoDTO;
        error?: string;
      };
      if (!resp.ok || !json.datos) {
        setMensajeError(json.error ?? "No se pudo procesar el extracto bancario.");
        return;
      }

      setResultadoCarga(json.datos);
      setArchivoExtracto(null);
      setInputArchivoKey((k) => k + 1);
      setMensajeOk(
        `Extracto procesado: ${json.datos.insertados} insertados · ${json.datos.duplicadosOmitidos} duplicados omitidos.`,
      );
      await refrescarPanel({
        fondoId: json.datos.fondoId,
        cuentaId: json.datos.cuentaId,
        estado: panel.estadoFiltro,
      });
    } catch {
      setMensajeError("No se pudo cargar el extracto. Intenta nuevamente.");
    } finally {
      setSubiendoExtracto(false);
    }
  }

  async function confirmarSugerencia(mov: MovimientoConciliacionDTO) {
    if (!mov.sugerencia) return;
    setMensajeError(null);
    setMensajeOk(null);
    setResultadoCarga(null);
    setAccionEnCursoId(mov.id);
    try {
      if (mov.sugerencia.tipo === "GASTO_BANCARIO") {
        const resp = await fetch(
          `/backoffice/conciliacion/api/movimientos/${encodeURIComponent(mov.id)}/gasto`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              categoriaGasto: mov.sugerencia.categoriaGasto ?? "OTRO_GASTO_BANCARIO",
            }),
          },
        );
        const json = (await resp.json()) as { error?: string };
        if (!resp.ok) {
          setMensajeError(json.error ?? "No se pudo registrar el gasto bancario.");
          return;
        }
        setMensajeOk("Movimiento clasificado como gasto bancario y registrado en auditoría.");
      } else {
        const resp = await fetch(
          `/backoffice/conciliacion/api/movimientos/${encodeURIComponent(mov.id)}/conciliar`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tipoVinculo: mov.sugerencia.tipo,
              entidadId: mov.sugerencia.entidadId,
              esCorreccionManual: false,
            }),
          },
        );
        const json = (await resp.json()) as { error?: string };
        if (!resp.ok) {
          setMensajeError(json.error ?? "No se pudo confirmar la conciliación.");
          return;
        }
        setMensajeOk("Movimiento conciliado y registrado en auditoría.");
      }
      await refrescarPanel({
        fondoId: panel.fondoSeleccionadoId,
        cuentaId: panel.cuentaSeleccionadaId,
        estado: panel.estadoFiltro,
      });
    } catch {
      setMensajeError("Error de red al confirmar el movimiento.");
    } finally {
      setAccionEnCursoId(null);
    }
  }

  function abrirModalCorreccion(mov: MovimientoConciliacionDTO, preferirGasto = false) {
    const positivo = esMontoPositivo(mov.monto);
    let tipoInicial: TipoVinculoConciliacion;
    if (preferirGasto && !positivo) {
      tipoInicial = "GASTO_BANCARIO";
    } else if (mov.sugerencia) {
      tipoInicial = mov.sugerencia.tipo;
    } else {
      tipoInicial = positivo ? "SOLICITUD_SUSCRIPCION" : "ABONO";
    }

    setMovimientoModal(mov);
    setTipoSeleccionado(tipoInicial);
    setEntidadSeleccionadaId(
      mov.sugerencia && mov.sugerencia.tipo === tipoInicial && mov.sugerencia.entidadId
        ? mov.sugerencia.entidadId
        : "",
    );
    setCategoriaGasto(mov.sugerencia?.categoriaGasto ?? "ITF");
    setNotaModal("");
    setErrorModal(null);
  }

  async function guardarCorreccionModal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!movimientoModal) return;
    setErrorModal(null);
    setMensajeOk(null);
    setMensajeError(null);
    setResultadoCarga(null);
    setAccionEnCursoId(movimientoModal.id);

    try {
      if (tipoSeleccionado === "GASTO_BANCARIO") {
        const resp = await fetch(
          `/backoffice/conciliacion/api/movimientos/${encodeURIComponent(movimientoModal.id)}/gasto`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              categoriaGasto,
              nota: notaModal,
            }),
          },
        );
        const json = (await resp.json()) as { error?: string };
        if (!resp.ok) {
          setErrorModal(json.error ?? "No se pudo guardar el gasto bancario.");
          return;
        }
        setMensajeOk("Movimiento clasificado como gasto bancario y registrado en auditoría.");
      } else {
        if (!entidadSeleccionadaId) {
          setErrorModal("Selecciona el registro al que corresponde este movimiento.");
          return;
        }
        const resp = await fetch(
          `/backoffice/conciliacion/api/movimientos/${encodeURIComponent(movimientoModal.id)}/conciliar`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tipoVinculo: tipoSeleccionado,
              entidadId: entidadSeleccionadaId,
              esCorreccionManual: true,
              nota: notaModal,
            }),
          },
        );
        const json = (await resp.json()) as { error?: string };
        if (!resp.ok) {
          setErrorModal(json.error ?? "No se pudo conciliar el movimiento.");
          return;
        }
        setMensajeOk("Conciliación manual registrada en auditoría.");
      }

      setMovimientoModal(null);
      await refrescarPanel({
        fondoId: panel.fondoSeleccionadoId,
        cuentaId: panel.cuentaSeleccionadaId,
        estado: panel.estadoFiltro,
      });
    } catch {
      setErrorModal("No se pudo conectar con el servidor.");
    } finally {
      setAccionEnCursoId(null);
    }
  }

  function renderContenidoSugerencia(mov: MovimientoConciliacionDTO) {
    if (mov.estadoConciliacion !== "PENDIENTE" && mov.vinculoActual) {
      return (
        <div className="lb-rec-sug-cell">
          <span className="lb-rec-sug-title">{mov.vinculoActual.etiqueta}</span>
          {mov.vinculoActual.detalle ? (
            <span className="lb-rec-sug-motivo">{mov.vinculoActual.detalle}</span>
          ) : null}
          {mov.conciliadoPorCorreo ? (
            <span className="lb-rec-sug-motivo">Confirmado por {mov.conciliadoPorCorreo}</span>
          ) : null}
        </div>
      );
    }

    if (mov.sugerencia) {
      return (
        <div className="lb-rec-sug-cell">
          <div className="lb-rec-sug-title-row">
            <span className="lb-rec-sug-title">{mov.sugerencia.etiqueta}</span>
            <LbBadge variant={varianteBadgeConfianza(mov.sugerencia.confianza)}>
              {ETIQUETA_CONFIANZA_CONCILIACION[mov.sugerencia.confianza]}
            </LbBadge>
          </div>
          <span className="lb-rec-sug-motivo">{mov.sugerencia.motivo}</span>
        </div>
      );
    }

    if (mov.diferenciaDetectada) {
      return (
        <div className="lb-rec-diff-box" role="note">
          <strong>Diferencia para revisión manual:</strong> {mov.diferenciaDetectada.detalle}
        </div>
      );
    }

    return (
      <span className="lb-rec-sug-motivo">
        Sin coincidencia exacta automática. Revisa y asigna manualmente.
      </span>
    );
  }

  function renderAcciones(mov: MovimientoConciliacionDTO, modoTarjeta = false) {
    const ocupado = accionEnCursoId === mov.id;
    const positivo = esMontoPositivo(mov.monto);

    if (mov.estadoConciliacion !== "PENDIENTE") {
      return (
        <button
          type="button"
          className="lb-rec-action-btn"
          onClick={() => setMovimientoDetalle(mov)}
        >
          Ver
        </button>
      );
    }

    if (!panel.puedeAdministrarFondoActivo) {
      return <span className="lb-rec-sug-motivo">Solo lectura</span>;
    }

    return (
      <div className={modoTarjeta ? "lb-rec-card-actions" : "lb-rec-actions-stack"}>
        {mov.sugerencia ? (
          <button
            type="button"
            className="lb-rec-action-btn lb-rec-action-btn--primary"
            disabled={ocupado}
            onClick={() => void confirmarSugerencia(mov)}
          >
            {ocupado ? "Confirmando…" : "Confirmar"}
          </button>
        ) : null}
        <button
          type="button"
          className="lb-rec-action-btn"
          disabled={ocupado}
          onClick={() => abrirModalCorreccion(mov, false)}
        >
          Corregir
        </button>
        {!positivo && mov.sugerencia?.tipo !== "GASTO_BANCARIO" ? (
          <button
            type="button"
            className="lb-rec-action-btn"
            disabled={ocupado}
            onClick={() => abrirModalCorreccion(mov, true)}
          >
            Gasto bancario
          </button>
        ) : null}
      </div>
    );
  }

  const tiposPermitidosModal: TipoVinculoConciliacion[] = movimientoModal
    ? esMontoPositivo(movimientoModal.monto)
      ? ["SOLICITUD_SUSCRIPCION", "APORTE", "CUOTA_PROYECTO"]
      : ["ABONO", "GASTO_BANCARIO"]
    : [];

  return (
    <section className="lb-rec-page" aria-labelledby="conciliacion-titulo">
      <header className="lb-rec-header">
        <div className="lb-rec-header-copy">
          <span className="lb-rec-eyebrow">Backoffice · Tesorería</span>
          <h1 id="conciliacion-titulo" className="lb-rec-title">
            Conciliación bancaria
          </h1>
          <p className="lb-rec-lead">
            Carga los extractos de las cuentas de los fondos para revisar las coincidencias
            sugeridas. El sistema nunca confirma movimientos ni ajusta montos por su cuenta.
          </p>
        </div>
        {panel.puedeAdministrarFondoActivo && panel.cuentas.length > 0 ? (
          <LbButton
            variant="primary"
            onClick={() => {
              setPanelCargaAbierto((prev) => !prev);
              setMensajeError(null);
            }}
          >
            {panelCargaAbierto ? "Cerrar carga" : "Cargar extracto"}
          </LbButton>
        ) : null}
      </header>

      <div className="lb-rec-summary-bar" aria-label="Resumen de conciliación">
        <span className="lb-rec-meta-pill">{etiquetaResumenCuentas(panel)}</span>
        <span className="lb-rec-meta-pill lb-rec-meta-pill--muted">
          Extracto cargado {formatearFechaHoraLimaCorta(panel.resumen.ultimoExtractoCargadoEnIso)}
        </span>
        <span className="lb-rec-meta-progress">
          {panel.resumen.resueltos} de {panel.resumen.totalMovimientos} conciliados
        </span>
        <span className="lb-rec-meta-pending">{panel.resumen.pendientes} por confirmar</span>
      </div>

      {mensajeOk ? <LbAlert variant="success">{mensajeOk}</LbAlert> : null}
      {mensajeError ? <LbAlert variant="danger">{mensajeError}</LbAlert> : null}

      {resultadoCarga?.archivoYaCargado ? (
        <LbAlert variant="warning">
          Este archivo ({resultadoCarga.nombreArchivo}) ya había sido cargado antes en la misma
          cuenta. Se omitieron los movimientos duplicados ({resultadoCarga.duplicadosOmitidos}).
        </LbAlert>
      ) : null}

      {panelCargaAbierto ? (
        <form className="lb-rec-upload-card" onSubmit={(e) => void manejarCargaExtracto(e)}>
          <div className="lb-rec-upload-head">
            <div>
              <h2 className="lb-rec-upload-title">Cargar extracto Interbank</h2>
              <p className="lb-rec-upload-desc">
                Acepta archivos .csv o .xlsx en PEN o USD hasta 5 MB. Los movimientos ya registrados
                se omiten automáticamente.
              </p>
            </div>
            <button
              type="button"
              className="lb-rec-close-btn"
              onClick={() => setPanelCargaAbierto(false)}
              aria-label="Cerrar panel de carga de extracto"
            >
              Cerrar
            </button>
          </div>

          <div className="lb-rec-upload-grid">
            <div className="lb-rec-field">
              <label htmlFor="rec-cuenta-carga" className="lb-rec-label">
                Cuenta bancaria destino
              </label>
              <select
                id="rec-cuenta-carga"
                className="lb-rec-select"
                value={cuentaCargaId}
                onChange={(e) => setCuentaCargaId(e.target.value)}
                required
              >
                {panel.cuentas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fondoNombre} · {c.banco} {c.moneda} ({c.numeroEnmascarado})
                  </option>
                ))}
              </select>
              <span className="lb-rec-hint">
                Si el archivo declara moneda, debe coincidir con la cuenta elegida.
              </span>
            </div>

            <div className="lb-rec-field">
              <label htmlFor="rec-archivo-extracto" className="lb-rec-label">
                Archivo de extracto (.csv o .xlsx)
              </label>
              <input
                key={inputArchivoKey}
                id="rec-archivo-extracto"
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="lb-rec-file-input"
                onChange={(e) => setArchivoExtracto(e.target.files?.[0] ?? null)}
                required
              />
              <span className="lb-rec-hint">
                Columnas esperadas: Fecha, Descripción y Monto (o Cargo y Abono).
              </span>
            </div>
          </div>

          <div className="lb-rec-upload-actions">
            <LbButton
              variant="secondary"
              type="button"
              onClick={() => setPanelCargaAbierto(false)}
              disabled={subiendoExtracto}
            >
              Cancelar
            </LbButton>
            <LbButton variant="primary" type="submit" disabled={subiendoExtracto}>
              {subiendoExtracto ? "Procesando extracto…" : "Procesar extracto"}
            </LbButton>
          </div>
        </form>
      ) : null}

      <div className="lb-rec-filters" aria-label="Filtros por fondo y cuenta bancaria">
        <div className="lb-rec-filter-group">
          <span className="lb-rec-filter-label">Fondos</span>
          <div className="lb-rec-pills">
            <button
              type="button"
              className={
                panel.fondoSeleccionadoId === null
                  ? "lb-rec-pill lb-rec-pill--active"
                  : "lb-rec-pill"
              }
              onClick={() => seleccionarFondo(null)}
            >
              <span>Todos los fondos</span>
              <span
                className={
                  panel.fondos.reduce((acc, f) => acc + f.pendientes, 0) === 0
                    ? "lb-rec-pill-count lb-rec-pill-count--zero"
                    : "lb-rec-pill-count"
                }
              >
                {panel.fondos.reduce((acc, f) => acc + f.pendientes, 0)}
              </span>
            </button>
            {panel.fondos.map((fondo) => {
              const activo = panel.fondoSeleccionadoId === fondo.id;
              return (
                <button
                  key={fondo.id}
                  type="button"
                  className={activo ? "lb-rec-pill lb-rec-pill--active" : "lb-rec-pill"}
                  onClick={() => seleccionarFondo(fondo.id)}
                >
                  <span>
                    {fondo.nombre} ({fondo.moneda})
                  </span>
                  <span
                    className={
                      fondo.pendientes === 0
                        ? "lb-rec-pill-count lb-rec-pill-count--zero"
                        : "lb-rec-pill-count"
                    }
                    title={`${fondo.pendientes} pendientes`}
                  >
                    {fondo.pendientes}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lb-rec-filter-group">
          <span className="lb-rec-filter-label">Cuentas bancarias</span>
          <div className="lb-rec-pills">
            <button
              type="button"
              className={
                panel.cuentaSeleccionadaId === null
                  ? "lb-rec-pill lb-rec-pill--active"
                  : "lb-rec-pill"
              }
              onClick={() => seleccionarCuenta(null)}
            >
              <span>Todas las cuentas</span>
            </button>
            {cuentasDelFondo.map((cuenta) => {
              const activo = panel.cuentaSeleccionadaId === cuenta.id;
              return (
                <button
                  key={cuenta.id}
                  type="button"
                  className={activo ? "lb-rec-pill lb-rec-pill--active" : "lb-rec-pill"}
                  onClick={() => seleccionarCuenta(cuenta.id)}
                >
                  <span>
                    {cuenta.numeroEnmascarado} · {cuenta.moneda}
                  </span>
                  <span
                    className={
                      cuenta.pendientes === 0
                        ? "lb-rec-pill-count lb-rec-pill-count--zero"
                        : "lb-rec-pill-count"
                    }
                    title={`${cuenta.pendientes} pendientes en esta cuenta`}
                  >
                    {cuenta.pendientes}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <nav className="lb-rec-tabs" aria-label="Filtrar por estado de conciliación">
        {(
          [
            ["PENDIENTE", "Por confirmar"],
            ["TODOS", "Todos"],
            ["CONCILIADO", "Conciliados"],
            ["GASTO_BANCARIO", "Gastos bancarios"],
          ] as const
        ).map(([valor, etiqueta]) => {
          const activo = panel.estadoFiltro === valor;
          return (
            <button
              key={valor}
              type="button"
              className={activo ? "lb-rec-tab lb-rec-tab--active" : "lb-rec-tab"}
              aria-current={activo ? "true" : undefined}
              onClick={() => seleccionarEstado(valor)}
            >
              {etiqueta}
            </button>
          );
        })}
      </nav>

      {cargando ? (
        <div className="lb-rec-empty" role="status">
          Actualizando movimientos bancarios…
        </div>
      ) : panel.movimientos.length === 0 ? (
        <div className="lb-rec-empty">
          No hay movimientos para los filtros seleccionados. Puedes cargar un extracto Interbank o
          cambiar el estado visible.
        </div>
      ) : (
        <>
          <div className="lb-rec-table-card">
            <div className="lb-rec-table-wrap">
              <table className="lb-rec-table">
                <thead>
                  <tr>
                    <th className="lb-rec-col-fecha">Fecha</th>
                    <th>Descripción del banco</th>
                    <th className="lb-rec-col-monto">Monto</th>
                    <th>Sugerencia del sistema</th>
                    <th className="lb-rec-status-cell">Estado</th>
                    <th className="lb-rec-actions-cell">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {panel.movimientos.map((mov) => {
                    const positivo = esMontoPositivo(mov.monto);
                    return (
                      <tr key={mov.id}>
                        <td className="lb-rec-col-fecha">
                          {formatearFechaCortaConciliacion(mov.fechaIso)}
                        </td>
                        <td>
                          <div className="lb-rec-desc-cell">
                            <span className="lb-rec-desc-main">{mov.descripcion}</span>
                            <span className="lb-rec-desc-meta">
                              {mov.fondoNombre} · {mov.cuentaNumeroEnmascarado}
                              {mov.referenciaBanco ? ` · Op. ${mov.referenciaBanco}` : ""}
                            </span>
                          </div>
                        </td>
                        <td
                          className={`lb-rec-col-monto ${
                            positivo ? "lb-rec-amt--in" : "lb-rec-amt--out"
                          }`}
                        >
                          {formatearMontoConciliacion(mov.monto, mov.moneda, { conSigno: true })}
                        </td>
                        <td>{renderContenidoSugerencia(mov)}</td>
                        <td className="lb-rec-status-cell">
                          <LbBadge variant={varianteBadgeEstado(mov.estadoConciliacion)}>
                            {ETIQUETA_ESTADO_CONCILIACION[mov.estadoConciliacion]}
                          </LbBadge>
                        </td>
                        <td className="lb-rec-actions-cell">{renderAcciones(mov, false)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lb-rec-cards" aria-label="Movimientos bancarios">
            {panel.movimientos.map((mov) => {
              const positivo = esMontoPositivo(mov.monto);
              return (
                <article key={mov.id} className="lb-rec-card">
                  <div className="lb-rec-card-top">
                    <div>
                      <div className="lb-rec-card-date">
                        {formatearFechaCortaConciliacion(mov.fechaIso)}
                      </div>
                      <LbBadge variant={varianteBadgeEstado(mov.estadoConciliacion)}>
                        {ETIQUETA_ESTADO_CONCILIACION[mov.estadoConciliacion]}
                      </LbBadge>
                    </div>
                    <div
                      className={`lb-rec-card-amount ${
                        positivo ? "lb-rec-amt--in" : "lb-rec-amt--out"
                      }`}
                    >
                      {formatearMontoConciliacion(mov.monto, mov.moneda, { conSigno: true })}
                    </div>
                  </div>
                  <div className="lb-rec-card-desc">
                    <span className="lb-rec-desc-main">{mov.descripcion}</span>
                    <span className="lb-rec-desc-meta">
                      {mov.fondoNombre} · {mov.cuentaNumeroEnmascarado}
                      {mov.referenciaBanco ? ` · Op. ${mov.referenciaBanco}` : ""}
                    </span>
                  </div>
                  {renderContenidoSugerencia(mov)}
                  {renderAcciones(mov, true)}
                </article>
              );
            })}
          </div>
        </>
      )}

      {movimientoModal ? (
        <div
          className="lb-rec-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-conciliar-titulo"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMovimientoModal(null);
          }}
        >
          <form className="lb-rec-modal" onSubmit={(e) => void guardarCorreccionModal(e)}>
            <div className="lb-rec-modal-head">
              <div>
                <h2 id="modal-conciliar-titulo" className="lb-rec-modal-title">
                  Asignar movimiento manualmente
                </h2>
              </div>
              <button
                type="button"
                className="lb-rec-close-btn"
                onClick={() => setMovimientoModal(null)}
              >
                Cerrar
              </button>
            </div>

            <div className="lb-rec-modal-summary">
              <strong>
                {formatearMontoConciliacion(movimientoModal.monto, movimientoModal.moneda, {
                  conSigno: true,
                })}
              </strong>
              <span>
                {formatearFechaCortaConciliacion(movimientoModal.fechaIso)} ·{" "}
                {movimientoModal.descripcion}
              </span>
              <span className="lb-rec-desc-meta">
                {movimientoModal.fondoNombre} · {movimientoModal.cuentaNumeroEnmascarado}
              </span>
            </div>

            {errorModal ? <LbAlert variant="danger">{errorModal}</LbAlert> : null}

            <div className="lb-rec-field">
              <label htmlFor="modal-tipo-vinculo" className="lb-rec-label">
                Tipo de asignación
              </label>
              <select
                id="modal-tipo-vinculo"
                className="lb-rec-select"
                value={tipoSeleccionado}
                onChange={(e) => {
                  const nuevoTipo = e.target.value as TipoVinculoConciliacion;
                  setTipoSeleccionado(nuevoTipo);
                  setEntidadSeleccionadaId("");
                  setErrorModal(null);
                }}
              >
                {tiposPermitidosModal.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {ETIQUETA_TIPO_VINCULO[tipo]}
                  </option>
                ))}
              </select>
            </div>

            {tipoSeleccionado === "GASTO_BANCARIO" ? (
              <div className="lb-rec-field">
                <label htmlFor="modal-categoria-gasto" className="lb-rec-label">
                  Categoría de gasto bancario
                </label>
                <select
                  id="modal-categoria-gasto"
                  className="lb-rec-select"
                  value={categoriaGasto}
                  onChange={(e) => setCategoriaGasto(e.target.value as CategoriaGastoBancario)}
                >
                  {CATEGORIAS_GASTO_BANCARIO.map((cat) => (
                    <option key={cat.codigo} value={cat.codigo}>
                      {cat.etiqueta}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="lb-rec-field">
                <label htmlFor="modal-entidad-destino" className="lb-rec-label">
                  Registro del fondo ({ETIQUETA_TIPO_VINCULO[tipoSeleccionado]})
                </label>
                <select
                  id="modal-entidad-destino"
                  className="lb-rec-select"
                  value={entidadSeleccionadaId}
                  onChange={(e) => setEntidadSeleccionadaId(e.target.value)}
                  required
                >
                  <option value="">Selecciona un registro…</option>
                  {candidatosMovimientoModal.map((c) => (
                    <option key={c.entidadId} value={c.entidadId}>
                      {c.etiqueta} — {c.detalle}
                    </option>
                  ))}
                </select>
                {candidatosMovimientoModal.length === 0 ? (
                  <span className="lb-rec-hint">
                    No hay registros elegibles sin vincular de este tipo en la misma moneda.
                  </span>
                ) : (
                  <span className="lb-rec-hint">
                    Solo se aceptan coincidencias exactas de monto y moneda.{" "}
                    {tipoSeleccionado === "ABONO"
                      ? "Al vincular un abono no se modifica su estado."
                      : "Si el monto no coincide, queda como diferencia para revisión."}
                  </span>
                )}
              </div>
            )}

            <div className="lb-rec-field">
              <label htmlFor="modal-nota-conciliacion" className="lb-rec-label">
                Nota de respaldo (opcional)
              </label>
              <textarea
                id="modal-nota-conciliacion"
                className="lb-rec-textarea"
                value={notaModal}
                onChange={(e) => setNotaModal(e.target.value)}
                maxLength={500}
                placeholder="Detalle breve para el registro de auditoría."
              />
            </div>

            <div className="lb-rec-modal-actions">
              <LbButton variant="secondary" type="button" onClick={() => setMovimientoModal(null)}>
                Cancelar
              </LbButton>
              <LbButton
                variant="primary"
                type="submit"
                disabled={accionEnCursoId === movimientoModal.id}
              >
                {accionEnCursoId === movimientoModal.id ? "Guardando…" : "Guardar conciliación"}
              </LbButton>
            </div>
          </form>
        </div>
      ) : null}

      {movimientoDetalle ? (
        <div
          className="lb-rec-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-detalle-titulo"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMovimientoDetalle(null);
          }}
        >
          <div className="lb-rec-modal">
            <div className="lb-rec-modal-head">
              <div>
                <h2 id="modal-detalle-titulo" className="lb-rec-modal-title">
                  Detalle de conciliación
                </h2>
              </div>
              <button
                type="button"
                className="lb-rec-close-btn"
                onClick={() => setMovimientoDetalle(null)}
              >
                Cerrar
              </button>
            </div>

            <dl className="lb-rec-detail-dl">
              <dt>Estado</dt>
              <dd>
                <LbBadge variant={varianteBadgeEstado(movimientoDetalle.estadoConciliacion)}>
                  {ETIQUETA_ESTADO_CONCILIACION[movimientoDetalle.estadoConciliacion]}
                </LbBadge>
              </dd>
              <dt>Fondo y cuenta</dt>
              <dd>
                {movimientoDetalle.fondoNombre} · {movimientoDetalle.cuentaNumeroEnmascarado}
              </dd>
              <dt>Fecha del banco</dt>
              <dd>{formatearFechaCortaConciliacion(movimientoDetalle.fechaIso)}</dd>
              <dt>Descripción</dt>
              <dd>{movimientoDetalle.descripcion}</dd>
              {movimientoDetalle.referenciaBanco ? (
                <>
                  <dt>N.º de operación</dt>
                  <dd>{movimientoDetalle.referenciaBanco}</dd>
                </>
              ) : null}
              <dt>Monto</dt>
              <dd>
                {formatearMontoConciliacion(movimientoDetalle.monto, movimientoDetalle.moneda, {
                  conSigno: true,
                })}
              </dd>
              <dt>Asignación</dt>
              <dd>{movimientoDetalle.vinculoActual?.etiqueta ?? "—"}</dd>
              {movimientoDetalle.vinculoActual?.detalle ? (
                <>
                  <dt>Detalle</dt>
                  <dd>{movimientoDetalle.vinculoActual.detalle}</dd>
                </>
              ) : null}
              {movimientoDetalle.notaConciliacion ? (
                <>
                  <dt>Nota</dt>
                  <dd>{movimientoDetalle.notaConciliacion}</dd>
                </>
              ) : null}
              {movimientoDetalle.conciliadoPorCorreo ? (
                <>
                  <dt>Confirmado por</dt>
                  <dd>{movimientoDetalle.conciliadoPorCorreo}</dd>
                </>
              ) : null}
              {movimientoDetalle.conciliadoEnIso ? (
                <>
                  <dt>Fecha de registro</dt>
                  <dd>{formatearFechaHoraLimaCorta(movimientoDetalle.conciliadoEnIso)}</dd>
                </>
              ) : null}
            </dl>

            <div className="lb-rec-modal-actions">
              <LbButton variant="secondary" onClick={() => setMovimientoDetalle(null)}>
                Cerrar
              </LbButton>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
