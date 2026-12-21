"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { OneSheetView } from "@/components/onesheet";
import {
  etiquetaEstadoReporte,
  formatearFechaDocumento,
  formatearMesCorto,
  type BarraOneSheetEditable,
  type DatosOneSheetVista,
  type EstadoReporteMensualCodigo,
  type FondoOneSheetVista,
  type IndicadorAvanceEditable,
  type IndicadoresAutomaticosVista,
  type IndicadoresOneSheetEditables,
} from "@/lib/onesheet";

export interface ReporteListaItem {
  id: string;
  fondoId: string;
  fondoNombre: string;
  fondoCodigo: string;
  mes: string;
  estado: EstadoReporteMensualCodigo;
  publicadoEn: string | null;
}

export interface OneSheetEditorClientProps {
  fondos: FondoOneSheetVista[];
  reportes: ReporteListaItem[];
  fondoSeleccionado: FondoOneSheetVista;
  mesSeleccionado: string;
  automaticos: IndicadoresAutomaticosVista;
  reporteInicial: {
    id: string;
    estado: EstadoReporteMensualCodigo;
    resumenEjecutivo: string;
    editables: IndicadoresOneSheetEditables;
    publicadoEn: string | null;
    publicadoPorCorreo: string | null;
  } | null;
  resumenPorDefecto: string;
  editablesPorDefecto: IndicadoresOneSheetEditables;
}

export function OneSheetEditorClient({
  fondos,
  reportes,
  fondoSeleccionado,
  mesSeleccionado,
  automaticos,
  reporteInicial,
  resumenPorDefecto,
  editablesPorDefecto,
}: OneSheetEditorClientProps) {
  const router = useRouter();
  const [reporteId, setReporteId] = useState<string | null>(reporteInicial?.id ?? null);
  const [estado, setEstado] = useState<EstadoReporteMensualCodigo | null>(
    reporteInicial?.estado ?? null,
  );
  const [publicadoEn, setPublicadoEn] = useState<string | null>(
    reporteInicial?.publicadoEn ?? null,
  );
  const [publicadoPorCorreo, setPublicadoPorCorreo] = useState<string | null>(
    reporteInicial?.publicadoPorCorreo ?? null,
  );

  const [resumenEjecutivo, setResumenEjecutivo] = useState<string>(
    reporteInicial?.resumenEjecutivo ?? resumenPorDefecto,
  );
  const [editables, setEditables] = useState<IndicadoresOneSheetEditables>(
    reporteInicial?.editables ?? editablesPorDefecto,
  );
  const [ltvAplica, setLtvAplica] = useState<boolean>(
    (reporteInicial?.editables ?? editablesPorDefecto).ltvPorcentaje !== null,
  );
  const [ltvTexto, setLtvTexto] = useState<string>(
    (reporteInicial?.editables ?? editablesPorDefecto).ltvPorcentaje !== null
      ? String((reporteInicial?.editables ?? editablesPorDefecto).ltvPorcentaje)
      : "",
  );
  const [cambiosSinGuardar, setCambiosSinGuardar] = useState<boolean>(reporteInicial === null);
  const [guardando, setGuardando] = useState<boolean>(false);
  const [publicando, setPublicando] = useState<boolean>(false);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [mesInput, setMesInput] = useState<string>(mesSeleccionado);

  const marcarCambio = () => {
    setCambiosSinGuardar(true);
    setMensajeOk(null);
    setMensajeError(null);
  };

  const irAFondoYMes = (nuevoFondoId: string, nuevoMes: string) => {
    if (!nuevoFondoId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(nuevoMes)) {
      setMensajeError("Ingresa un mes válido en formato AAAA-MM (por ejemplo 2026-11).");
      return;
    }
    const query = new URLSearchParams({ fondoId: nuevoFondoId, mes: nuevoMes });
    router.push(`/backoffice/one-sheet?${query.toString()}`);
  };

  const editablesParaVista = useMemo<IndicadoresOneSheetEditables>(() => {
    let ltvPorcentaje: number | null = null;
    if (ltvAplica) {
      const parsed = Number(ltvTexto);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
        ltvPorcentaje = Math.round(parsed * 100) / 100;
      }
    }
    return {
      ...editables,
      ltvPorcentaje,
    };
  }, [editables, ltvAplica, ltvTexto]);

  const vistaPrevia = useMemo<DatosOneSheetVista>(
    () => ({
      reporteId: reporteId ?? "vista-previa",
      mes: mesSeleccionado,
      estado: estado ?? "BORRADOR",
      resumenEjecutivo,
      publicadoEn,
      publicadoPorCorreo,
      fondo: fondoSeleccionado,
      editables: editablesParaVista,
      automaticos,
      miInversion: null,
    }),
    [
      automaticos,
      editablesParaVista,
      estado,
      fondoSeleccionado,
      mesSeleccionado,
      publicadoEn,
      publicadoPorCorreo,
      reporteId,
      resumenEjecutivo,
    ],
  );

  const actualizarBarra = (idx: number, campo: keyof BarraOneSheetEditable, valor: string) => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      barras: prev.barras.map((barra, i) => {
        if (i !== idx) {
          return barra;
        }
        if (campo === "mes") {
          return { ...barra, mes: valor };
        }
        const parsed = valor === "" ? 0 : Number(valor);
        return { ...barra, [campo]: Number.isFinite(parsed) ? parsed : 0 };
      }),
    }));
  };

  const agregarBarra = () => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      barras: [...prev.barras, { mes: "Nuevo", mensual: 0, acumulado: 0 }],
    }));
  };

  const eliminarBarra = (idx: number) => {
    if (editables.barras.length <= 1) {
      return;
    }
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      barras: prev.barras.filter((_, i) => i !== idx),
    }));
  };

  const actualizarColumna = (idx: number, valor: string) => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      columnasTabla: prev.columnasTabla.map((col, i) => (i === idx ? valor : col)),
    }));
  };

  const agregarColumna = () => {
    if (editables.columnasTabla.length >= 12) {
      return;
    }
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      columnasTabla: [...prev.columnasTabla, "Columna"],
      filasEjecucion: prev.filasEjecucion.map((fila) => [...fila, ""]),
    }));
  };

  const eliminarColumna = (idx: number) => {
    if (editables.columnasTabla.length <= 1) {
      return;
    }
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      columnasTabla: prev.columnasTabla.filter((_, i) => i !== idx),
      filasEjecucion: prev.filasEjecucion.map((fila) => fila.filter((_, i) => i !== idx)),
    }));
  };

  const actualizarCelda = (filaIdx: number, colIdx: number, valor: string) => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      filasEjecucion: prev.filasEjecucion.map((fila, r) =>
        r === filaIdx ? fila.map((celda, c) => (c === colIdx ? valor : celda)) : fila,
      ),
    }));
  };

  const agregarFila = () => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      filasEjecucion: [...prev.filasEjecucion, prev.columnasTabla.map(() => "")],
    }));
  };

  const eliminarFila = (filaIdx: number) => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      filasEjecucion: prev.filasEjecucion.filter((_, r) => r !== filaIdx),
    }));
  };

  const actualizarGauge = (idx: number, campo: keyof IndicadorAvanceEditable, valor: string) => {
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      indicadoresAvance: prev.indicadoresAvance.map((gauge, i) => {
        if (i !== idx) {
          return gauge;
        }
        if (campo === "porcentaje") {
          const parsed = valor === "" ? 0 : Number(valor);
          return { ...gauge, porcentaje: Number.isFinite(parsed) ? parsed : 0 };
        }
        return { ...gauge, [campo]: valor };
      }),
    }));
  };

  const agregarGauge = () => {
    if (editables.indicadoresAvance.length >= 8) {
      return;
    }
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      indicadoresAvance: [
        ...prev.indicadoresAvance,
        { etiqueta: "Indicador", porcentaje: 0, subtitulo: "avance" },
      ],
    }));
  };

  const eliminarGauge = (idx: number) => {
    if (editables.indicadoresAvance.length <= 1) {
      return;
    }
    marcarCambio();
    setEditables((prev) => ({
      ...prev,
      indicadoresAvance: prev.indicadoresAvance.filter((_, i) => i !== idx),
    }));
  };

  const guardarBorrador = async () => {
    setMensajeError(null);
    setMensajeOk(null);

    let ltvPorcentaje: number | null = null;
    if (ltvAplica) {
      const parsed = Number(ltvTexto);
      if (ltvTexto.trim() === "" || !Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        setMensajeError("Ingresa un LTV entre 0 y 100, o marca que no aplica.");
        return;
      }
      ltvPorcentaje = Math.round(parsed * 100) / 100;
    }

    setGuardando(true);
    try {
      const respuesta = await fetch("/backoffice/one-sheet/guardar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoId: fondoSeleccionado.id,
          mes: mesSeleccionado,
          resumenEjecutivo,
          indicadoresJson: {
            ...editables,
            ltvPorcentaje,
          },
        }),
      });

      const data = (await respuesta.json()) as {
        ok?: boolean;
        error?: string;
        reporte?: {
          id: string;
          estado: EstadoReporteMensualCodigo;
          publicadoEn: string | null;
          publicadoPorCorreo: string | null;
        };
      };

      if (!respuesta.ok || !data.ok || !data.reporte) {
        setMensajeError(data.error ?? "No se pudo guardar el borrador del One Sheet.");
        return;
      }

      setReporteId(data.reporte.id);
      setEstado(data.reporte.estado);
      setPublicadoEn(data.reporte.publicadoEn);
      setPublicadoPorCorreo(data.reporte.publicadoPorCorreo);
      setCambiosSinGuardar(false);
      setMensajeOk("Borrador guardado correctamente. Puedes revisar la vista previa y publicarlo.");
      router.refresh();
    } catch {
      setMensajeError("Ocurrió un problema de conexión al guardar el borrador.");
    } finally {
      setGuardando(false);
    }
  };

  const publicarReporte = async () => {
    if (!reporteId) {
      setMensajeError("Primero guarda el borrador antes de publicar.");
      return;
    }

    setMensajeError(null);
    setMensajeOk(null);
    setPublicando(true);
    try {
      const respuesta = await fetch("/backoffice/one-sheet/publicar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reporteId }),
      });

      const data = (await respuesta.json()) as {
        ok?: boolean;
        error?: string;
        reporte?: {
          id: string;
          estado: EstadoReporteMensualCodigo;
          publicadoEn: string | null;
          publicadoPorCorreo: string | null;
        };
      };

      if (!respuesta.ok || !data.ok || !data.reporte) {
        setMensajeError(data.error ?? "No se pudo publicar el One Sheet.");
        return;
      }

      setEstado(data.reporte.estado);
      setPublicadoEn(data.reporte.publicadoEn);
      setPublicadoPorCorreo(data.reporte.publicadoPorCorreo);
      setCambiosSinGuardar(false);
      setMensajeOk("One Sheet publicado. Ya está disponible para los partícipes de este fondo.");
      router.refresh();
    } catch {
      setMensajeError("Ocurrió un problema de conexión al publicar el One Sheet.");
    } finally {
      setPublicando(false);
    }
  };

  return (
    <div className="lb-os-page">
      <header className="lb-os-topbar lb-os-no-print">
        <div className="lb-os-topbar-left">
          <Link href="/" className="lb-os-brand-link">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={154}
              height={34}
              priority
              className="lb-os-brand-logo"
            />
          </Link>
          <span className="lb-os-topbar-title">Backoffice · One Sheet mensual</span>
        </div>
        <Link href="/backoffice" className="lb-os-topbar-link">
          Volver a Backoffice
        </Link>
      </header>

      <main className="lb-os-container lb-os-container--wide">
        <div className="lb-os-page-head lb-os-no-print">
          <div className="lb-os-page-heading">
            <span className="lb-os-eyebrow">Reportes mensuales</span>
            <h1 className="lb-os-page-title">Generación y publicación de One Sheet</h1>
            <p className="lb-os-page-desc">
              Los indicadores financieros y la composición por operación se calculan desde la base
              de datos. Edita únicamente el texto ejecutivo, las tablas de ejecución y los avances
              del periodo.
            </p>
          </div>
          <div>
            {estado === "PUBLICADO" ? (
              <span className="lb-os-badge lb-os-badge--publicado">
                {etiquetaEstadoReporte("PUBLICADO")}
                {publicadoEn ? ` · ${formatearFechaDocumento(publicadoEn)}` : ""}
              </span>
            ) : estado === "BORRADOR" ? (
              <span className="lb-os-badge lb-os-badge--borrador">
                {etiquetaEstadoReporte("BORRADOR")}
              </span>
            ) : (
              <span className="lb-os-badge lb-os-badge--nuevo">Sin guardar</span>
            )}
          </div>
        </div>

        <section className="lb-os-editor-panel lb-os-no-print" aria-label="Selector de fondo y mes">
          <div className="lb-os-selector-grid">
            <label className="lb-os-field">
              Fondo
              <select
                className="lb-os-select"
                value={fondoSeleccionado.id}
                onChange={(e) => irAFondoYMes(e.target.value, mesInput)}
              >
                {fondos.map((fondo) => (
                  <option key={fondo.id} value={fondo.id}>
                    {fondo.codigo} · {fondo.nombre} ({fondo.moneda})
                  </option>
                ))}
              </select>
            </label>

            <label className="lb-os-field">
              Mes del reporte (AAAA-MM)
              <input
                type="month"
                className="lb-os-input"
                value={mesInput}
                onChange={(e) => setMesInput(e.target.value)}
              />
            </label>

            <div>
              <button
                type="button"
                className="lb-os-btn lb-os-btn--secondary"
                onClick={() => irAFondoYMes(fondoSeleccionado.id, mesInput)}
              >
                Cargar periodo
              </button>
            </div>
          </div>

          {reportes.length > 0 ? (
            <div className="lb-os-editor-section">
              <span className="lb-os-field">Reportes guardados</span>
              <div className="lb-os-chip-row">
                {reportes.map((rep) => {
                  const activo =
                    rep.fondoId === fondoSeleccionado.id && rep.mes === mesSeleccionado;
                  return (
                    <Link
                      key={rep.id}
                      href={`/backoffice/one-sheet?fondoId=${encodeURIComponent(rep.fondoId)}&mes=${encodeURIComponent(rep.mes)}`}
                      className={`lb-os-chip${activo ? " lb-os-chip--active" : ""}`}
                    >
                      <span>
                        {rep.fondoCodigo} · {formatearMesCorto(rep.mes)}
                      </span>
                      <span
                        className={`lb-os-badge ${rep.estado === "PUBLICADO" ? "lb-os-badge--publicado" : "lb-os-badge--borrador"}`}
                      >
                        {etiquetaEstadoReporte(rep.estado)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        <section className="lb-os-editor-panel lb-os-no-print" aria-label="Editor de contenido">
          {mensajeError ? (
            <div className="lb-os-alert lb-os-alert--error" role="alert">
              {mensajeError}
            </div>
          ) : null}
          {mensajeOk ? (
            <div className="lb-os-alert lb-os-alert--success" role="status">
              {mensajeOk}
            </div>
          ) : null}
          <div className="lb-os-alert lb-os-alert--info">
            Los datos automáticos (patrimonio total, cuotas vigentes, valor cuota del mes, variación
            mensual, número de partícipes, abonos pagados y programados del mes y composición por
            operación) se obtienen en vivo de Prisma y no se editan manualmente.
          </div>

          <label className="lb-os-field">
            Resumen ejecutivo
            <textarea
              className="lb-os-textarea"
              value={resumenEjecutivo}
              maxLength={2000}
              onChange={(e) => {
                marcarCambio();
                setResumenEjecutivo(e.target.value);
              }}
            />
          </label>

          <div className="lb-os-editor-section">
            <div className="lb-os-editor-section-head">
              <h2 className="lb-os-editor-section-title">
                Gráfico de barras (mensual y acumulado)
              </h2>
              <button
                type="button"
                className="lb-os-btn lb-os-btn--secondary lb-os-btn--small"
                onClick={agregarBarra}
              >
                Agregar mes
              </button>
            </div>
            <label className="lb-os-field">
              Título del gráfico
              <input
                type="text"
                className="lb-os-input"
                value={editables.tituloGrafico}
                onChange={(e) => {
                  marcarCambio();
                  setEditables((prev) => ({ ...prev, tituloGrafico: e.target.value }));
                }}
              />
            </label>
            <div className="lb-os-editor-rows">
              {editables.barras.map((barra, idx) => (
                <div key={`barra-ed-${idx}`} className="lb-os-editor-row-3">
                  <input
                    type="text"
                    className="lb-os-input"
                    aria-label={`Etiqueta mes barra ${idx + 1}`}
                    placeholder="Mes"
                    value={barra.mes}
                    onChange={(e) => actualizarBarra(idx, "mes", e.target.value)}
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="lb-os-input"
                    aria-label={`Valor mensual barra ${idx + 1}`}
                    placeholder="Mensual"
                    value={barra.mensual}
                    onChange={(e) => actualizarBarra(idx, "mensual", e.target.value)}
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="lb-os-input"
                    aria-label={`Valor acumulado barra ${idx + 1}`}
                    placeholder="Acumulado"
                    value={barra.acumulado}
                    onChange={(e) => actualizarBarra(idx, "acumulado", e.target.value)}
                  />
                  <button
                    type="button"
                    className="lb-os-btn lb-os-btn--danger lb-os-btn--small"
                    disabled={editables.barras.length <= 1}
                    onClick={() => eliminarBarra(idx)}
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lb-os-editor-section">
            <div className="lb-os-editor-section-head">
              <h2 className="lb-os-editor-section-title">Tabla de ejecución</h2>
              <div className="lb-os-actions-group">
                <button
                  type="button"
                  className="lb-os-btn lb-os-btn--secondary lb-os-btn--small"
                  onClick={agregarColumna}
                >
                  Agregar columna
                </button>
                <button
                  type="button"
                  className="lb-os-btn lb-os-btn--secondary lb-os-btn--small"
                  onClick={agregarFila}
                >
                  Agregar fila
                </button>
              </div>
            </div>
            <label className="lb-os-field">
              Título de la tabla
              <input
                type="text"
                className="lb-os-input"
                value={editables.tituloTabla}
                onChange={(e) => {
                  marcarCambio();
                  setEditables((prev) => ({ ...prev, tituloTabla: e.target.value }));
                }}
              />
            </label>
            <div className="lb-os-table-editor-wrap">
              <table className="lb-os-table-editor">
                <thead>
                  <tr>
                    {editables.columnasTabla.map((col, cIdx) => (
                      <th key={`col-ed-${cIdx}`}>
                        <div className="lb-os-inline-row">
                          <input
                            type="text"
                            className="lb-os-input"
                            aria-label={`Nombre columna ${cIdx + 1}`}
                            value={col}
                            onChange={(e) => actualizarColumna(cIdx, e.target.value)}
                          />
                          {editables.columnasTabla.length > 1 ? (
                            <button
                              type="button"
                              className="lb-os-btn lb-os-btn--danger lb-os-btn--small"
                              onClick={() => eliminarColumna(cIdx)}
                              aria-label={`Quitar columna ${cIdx + 1}`}
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      </th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {editables.filasEjecucion.map((fila, rIdx) => (
                    <tr key={`fila-ed-${rIdx}`}>
                      {fila.map((celda, cIdx) => (
                        <td key={`celda-ed-${rIdx}-${cIdx}`}>
                          <input
                            type="text"
                            className="lb-os-input"
                            aria-label={`Fila ${rIdx + 1}, columna ${cIdx + 1}`}
                            value={celda}
                            onChange={(e) => actualizarCelda(rIdx, cIdx, e.target.value)}
                          />
                        </td>
                      ))}
                      <td>
                        <button
                          type="button"
                          className="lb-os-btn lb-os-btn--danger lb-os-btn--small"
                          onClick={() => eliminarFila(rIdx)}
                        >
                          Quitar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lb-os-editor-section">
            <div className="lb-os-editor-section-head">
              <h2 className="lb-os-editor-section-title">Indicadores de avance</h2>
              <button
                type="button"
                className="lb-os-btn lb-os-btn--secondary lb-os-btn--small"
                onClick={agregarGauge}
              >
                Agregar indicador
              </button>
            </div>
            <label className="lb-os-field">
              Título de la sección de avance
              <input
                type="text"
                className="lb-os-input"
                value={editables.tituloAvance}
                onChange={(e) => {
                  marcarCambio();
                  setEditables((prev) => ({ ...prev, tituloAvance: e.target.value }));
                }}
              />
            </label>
            <div className="lb-os-editor-rows">
              {editables.indicadoresAvance.map((gauge, idx) => (
                <div key={`gauge-ed-${idx}`} className="lb-os-editor-row-gauge">
                  <input
                    type="text"
                    className="lb-os-input"
                    aria-label={`Etiqueta indicador ${idx + 1}`}
                    placeholder="Etiqueta"
                    value={gauge.etiqueta}
                    onChange={(e) => actualizarGauge(idx, "etiqueta", e.target.value)}
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    className="lb-os-input"
                    aria-label={`Porcentaje indicador ${idx + 1}`}
                    placeholder="%"
                    value={gauge.porcentaje}
                    onChange={(e) => actualizarGauge(idx, "porcentaje", e.target.value)}
                  />
                  <input
                    type="text"
                    className="lb-os-input"
                    aria-label={`Subtítulo indicador ${idx + 1}`}
                    placeholder="Subtítulo"
                    value={gauge.subtitulo}
                    onChange={(e) => actualizarGauge(idx, "subtitulo", e.target.value)}
                  />
                  <button
                    type="button"
                    className="lb-os-btn lb-os-btn--danger lb-os-btn--small"
                    disabled={editables.indicadoresAvance.length <= 1}
                    onClick={() => eliminarGauge(idx)}
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lb-os-editor-section">
            <div className="lb-os-selector-grid">
              <div className="lb-os-field">
                <span>LTV de garantías (%)</span>
                <div className="lb-os-inline-row">
                  <label className="lb-os-checkbox-label">
                    <input
                      type="checkbox"
                      checked={!ltvAplica}
                      onChange={(e) => {
                        marcarCambio();
                        setLtvAplica(!e.target.checked);
                      }}
                    />
                    No aplica
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    className="lb-os-input"
                    disabled={!ltvAplica}
                    value={ltvTexto}
                    placeholder="Por ejemplo 55"
                    onChange={(e) => {
                      marcarCambio();
                      setLtvTexto(e.target.value);
                    }}
                  />
                </div>
              </div>
            </div>

            <label className="lb-os-field">
              Nota al pie y fuente de datos
              <textarea
                className="lb-os-textarea"
                value={editables.notaPie}
                maxLength={500}
                onChange={(e) => {
                  marcarCambio();
                  setEditables((prev) => ({ ...prev, notaPie: e.target.value }));
                }}
              />
            </label>
          </div>

          <div className="lb-os-actions-bar">
            <div className="lb-os-actions-group">
              <button
                type="button"
                className="lb-os-btn"
                disabled={guardando || publicando}
                onClick={guardarBorrador}
              >
                {guardando ? "Guardando..." : "Guardar borrador"}
              </button>
              <button
                type="button"
                className="lb-os-btn lb-os-btn--gold"
                disabled={!reporteId || cambiosSinGuardar || guardando || publicando}
                onClick={publicarReporte}
              >
                {publicando ? "Publicando..." : "Publicar One Sheet"}
              </button>
            </div>
            <div className="lb-os-actions-group">
              {reporteId ? (
                <a
                  href={`/backoffice/one-sheet/${encodeURIComponent(reporteId)}/pdf`}
                  className="lb-os-btn lb-os-btn--secondary"
                >
                  Descargar PDF
                </a>
              ) : null}
            </div>
          </div>
          {cambiosSinGuardar ? (
            <span className="lb-os-section-meta">
              Guarda el borrador para habilitar la publicación de los cambios actuales.
            </span>
          ) : null}
          {estado === "PUBLICADO" && publicadoPorCorreo ? (
            <span className="lb-os-section-meta">
              Publicado por {publicadoPorCorreo}
              {publicadoEn ? ` el ${formatearFechaDocumento(publicadoEn)}` : ""}.
            </span>
          ) : null}
        </section>

        <section aria-label="Vista previa en vivo del One Sheet">
          <div className="lb-os-toolbar lb-os-no-print" style={{ marginBottom: "12px" }}>
            <span className="lb-os-eyebrow">Vista previa en vivo</span>
          </div>
          <OneSheetView datos={vistaPrevia} />
        </section>
      </main>
    </div>
  );
}
