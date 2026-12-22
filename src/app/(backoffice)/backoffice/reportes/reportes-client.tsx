"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  LbAlert,
  LbBadge,
  LbButton,
  LbField,
  LbSectionHeader,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
} from "@/components/ui";
import type { MonedaCodigo } from "@/lib/reportes/types";
import type {
  FondoResumenReporteDTO,
  MemoriaPublicadaDTO,
  VistaReportesFondoDTO,
} from "@/server/reportes/types";
import "./reportes.css";

interface ReportesClientProps {
  fondos: FondoResumenReporteDTO[];
  vistaInicial: VistaReportesFondoDTO;
}

function simboloMoneda(moneda: MonedaCodigo): string {
  return moneda === "PEN" ? "S/" : "US$";
}

function agregarComas(entero: string): string {
  const negativo = entero.startsWith("-");
  const digitos = negativo ? entero.slice(1) : entero;
  const fmt = digitos.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negativo ? `-${fmt}` : fmt;
}

function formatearNumero(valor: string | null, decimales = 2): string {
  if (valor === null || valor === "") {
    return "—";
  }
  const n = Number(valor);
  if (!Number.isFinite(n)) {
    return valor;
  }
  const fixed = n.toFixed(decimales);
  const [entero = "0", frac] = fixed.split(".");
  return decimales > 0 && frac !== undefined
    ? `${agregarComas(entero)}.${frac}`
    : agregarComas(entero);
}

function formatearMoneda(valor: string | null, moneda: MonedaCodigo, decimales = 2): string {
  if (valor === null || valor === "") {
    return "—";
  }
  const n = Number(valor);
  if (!Number.isFinite(n)) {
    return valor;
  }
  const negativo = n < 0;
  const fixed = Math.abs(n).toFixed(decimales);
  const [entero = "0", frac] = fixed.split(".");
  const numeroFmt =
    decimales > 0 && frac !== undefined ? `${agregarComas(entero)}.${frac}` : agregarComas(entero);
  const prefijo = simboloMoneda(moneda);
  return negativo ? `-${prefijo} ${numeroFmt}` : `${prefijo} ${numeroFmt}`;
}

function formatearTamanoBytes(bytes: number): string {
  if (!bytes || bytes <= 0) {
    return "—";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  return `${kb.toFixed(1)} KB`;
}

function formatearFechaCorta(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
    .format(fecha)
    .replace(/\./g, "");
}

export function ReportesClient({ fondos, vistaInicial }: ReportesClientProps) {
  const router = useRouter();
  const [memorias, setMemorias] = useState<MemoriaPublicadaDTO[]>(vistaInicial.memoriasPublicadas);
  const [publicando, setPublicando] = useState(false);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  const {
    fondo,
    anio,
    aniosDisponibles,
    borradorMemoria,
    exportables,
    valoresCuota,
    puedePublicar,
  } = vistaInicial;

  function navegar(nuevoFondoId: string, nuevoAnio: number) {
    const params = new URLSearchParams({
      fondoId: nuevoFondoId,
      anio: String(nuevoAnio),
    });
    router.push(`/backoffice/reportes?${params.toString()}`);
  }

  async function manejarPublicarMemoria() {
    setPublicando(true);
    setMensajeOk(null);
    setMensajeError(null);

    try {
      const respuesta = await fetch("/backoffice/reportes/api/memoria/publicar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fondoId: fondo.id, anio }),
      });
      const payload = (await respuesta.json()) as {
        ok?: boolean;
        documento?: MemoriaPublicadaDTO;
        error?: string;
      };

      if (!respuesta.ok || !payload.ok || !payload.documento) {
        setMensajeError(
          payload.error ?? "No se pudo publicar la memoria anual en Documentos del fondo.",
        );
        return;
      }

      const nueva = payload.documento;
      setMemorias((previas) => [
        nueva,
        ...previas.map((m) =>
          m.codigoDocumento === nueva.codigoDocumento ? { ...m, esActual: false } : m,
        ),
      ]);
      setMensajeOk(
        `Memoria anual ${anio} publicada como versión v${nueva.version}. Ya está visible en Documentos para los partícipes de ${fondo.nombre}.`,
      );
      router.refresh();
    } catch {
      setMensajeError("Ocurrió un error de conexión al publicar la memoria anual.");
    } finally {
      setPublicando(false);
    }
  }

  const urlDescargaDocx = `/backoffice/reportes/api/memoria/docx?fondoId=${encodeURIComponent(fondo.id)}&anio=${anio}`;

  return (
    <div className="lb-bo-stack">
      <LbSectionHeader
        eyebrow="Backoffice · Reportes"
        title="Memoria anual y reportes"
        description="Borrador estructurado con fuentes verificables, exportables en Excel y seguimiento del valor cuota por fondo."
      />

      {/* Barra de selección de fondo y año */}
      <section className="lb-rep-toolbar" aria-label="Filtros de reportes">
        <div className="lb-rep-filters">
          <LbField label="Fondo" className="lb-rep-filter-fund">
            <select
              id="reportes-fondo-select"
              className="lb-field-control"
              value={fondo.id}
              onChange={(event) => navegar(event.target.value, anio)}
            >
              {fondos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre} ({item.codigo} · {item.moneda})
                </option>
              ))}
            </select>
          </LbField>

          <LbField label="Año" className="lb-rep-filter-year">
            <select
              id="reportes-anio-select"
              className="lb-field-control"
              value={String(anio)}
              onChange={(event) => navegar(fondo.id, Number.parseInt(event.target.value, 10))}
            >
              {aniosDisponibles.map((itemAnio) => (
                <option key={itemAnio} value={String(itemAnio)}>
                  {itemAnio}
                </option>
              ))}
            </select>
          </LbField>
        </div>

        <div className="lb-rep-toolbar-meta">
          <LbBadge variant="info">
            {fondo.codigo} · {fondo.moneda}
          </LbBadge>
          <LbBadge
            variant={
              borradorMemoria.seccionesCompletas === borradorMemoria.seccionesTotal
                ? "success"
                : "warning"
            }
          >
            {borradorMemoria.seccionesCompletas} de {borradorMemoria.seccionesTotal} secciones
            completas
          </LbBadge>
          <span className="lb-rep-meta-text">Corte: {borradorMemoria.fechaCorteEtiqueta}</span>
        </div>
      </section>

      {/* Indicadores clave */}
      <section className="lb-bo-kpi-grid" aria-label="Indicadores del ejercicio">
        <article className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Valor cuota de cierre</span>
          <span className="lb-bo-kpi-value">
            {borradorMemoria.valorCuotaCierre
              ? formatearNumero(borradorMemoria.valorCuotaCierre, 4)
              : "—"}
          </span>
          <span className="lb-bo-kpi-meta">
            Moneda {fondo.moneda} · corte {anio}
          </span>
        </article>

        <article className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Cuotas vigentes</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
            {formatearNumero(borradorMemoria.cuotasCierre, 2)}
          </span>
          <span className="lb-bo-kpi-meta">Total emitido al corte</span>
        </article>

        <article className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Partícipes con posición</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
            {borradorMemoria.cantidadParticipesActivos}
          </span>
          <span className="lb-bo-kpi-meta">Datos personales enmascarados</span>
        </article>

        <article className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Abonos pagados en {anio}</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
            {formatearMoneda(borradorMemoria.totalPagosPagadosAnio, fondo.moneda)}
          </span>
          <span className="lb-bo-kpi-meta">
            Programados: {formatearMoneda(borradorMemoria.totalPagosProgramadosAnio, fondo.moneda)}
          </span>
        </article>
      </section>

      {mensajeOk ? (
        <LbAlert variant="success" title="Publicación registrada">
          {mensajeOk}
        </LbAlert>
      ) : null}

      {mensajeError ? (
        <LbAlert variant="danger" title="No se pudo completar la acción">
          {mensajeError}
        </LbAlert>
      ) : null}

      {/* Bloque principal: Memoria anual + Valor cuota y memorias publicadas */}
      <div className="lb-rep-main-grid">
        <section className="lb-rep-card" aria-labelledby="titulo-memoria-anual">
          <div className="lb-rep-card-header">
            <div className="lb-rep-card-heading">
              <h2 id="titulo-memoria-anual" className="lb-rep-card-title">
                Memoria anual {anio}
              </h2>
              <p className="lb-rep-card-subtitle">
                Secciones y fuentes consolidadas para revisión del equipo antes de publicar a los
                partícipes de {fondo.nombre}.
              </p>
            </div>
            <LbBadge variant="neutral">
              {borradorMemoria.seccionesCompletas}/{borradorMemoria.seccionesTotal}
            </LbBadge>
          </div>

          <div className="lb-rep-sections-list">
            {borradorMemoria.secciones.map((seccion) => {
              const completa = seccion.estado === "COMPLETO";
              return (
                <article key={seccion.clave} className="lb-rep-section-item">
                  <div className="lb-rep-section-row">
                    <span className="lb-rep-section-num" aria-hidden="true">
                      {seccion.numero}
                    </span>
                    <div className="lb-rep-section-copy">
                      <span className="lb-rep-section-title">{seccion.titulo}</span>
                      <span className="lb-rep-section-source">Fuente: {seccion.fuente}</span>
                    </div>
                    <LbBadge variant={completa ? "success" : "warning"}>
                      {completa ? "Completo" : "Pendiente"}
                    </LbBadge>
                  </div>

                  <p className="lb-rep-section-summary">{seccion.resumen}</p>

                  <details className="lb-rep-details">
                    <summary className="lb-rep-summary">Ver vista previa</summary>
                    <div className="lb-rep-preview-body">
                      {seccion.parrafos.map((parrafo, idx) => (
                        <p key={idx} className="lb-rep-preview-text">
                          {parrafo}
                        </p>
                      ))}
                      {seccion.tabla && seccion.tabla.filas.length > 0 ? (
                        <div className="lb-rep-table-scroll">
                          <table className="lb-rep-mini-table">
                            <thead>
                              <tr>
                                {seccion.tabla.columnas.map((col) => (
                                  <th key={col} scope="col">
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {seccion.tabla.filas.slice(0, 6).map((fila, fIdx) => (
                                <tr key={fIdx}>
                                  {fila.map((celda, cIdx) => (
                                    <td key={cIdx}>{celda}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {seccion.tabla.filas.length > 6 ? (
                            <p className="lb-rep-preview-more">
                              Vista previa limitada a 6 de {seccion.tabla.filas.length} filas.
                              Descarga el borrador (.docx) para ver el detalle completo.
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </details>
                </article>
              );
            })}
          </div>

          <div className="lb-rep-actions-bar">
            <a href={urlDescargaDocx} className="lb-btn lb-btn--primary lb-rep-action-btn">
              Descargar borrador (.docx)
            </a>
            {puedePublicar ? (
              <LbButton
                variant="accent"
                className="lb-rep-action-btn"
                disabled={publicando}
                onClick={manejarPublicarMemoria}
              >
                {publicando ? "Publicando..." : "Publicar en Documentos del fondo"}
              </LbButton>
            ) : null}
          </div>

          <p className="lb-bo-footnote">
            {borradorMemoria.notaRentabilidad} La plataforma no recibe ni custodia dinero; los
            aportes y abonos se realizan mediante cuentas bancarias del fondo.
          </p>
        </section>

        <div className="lb-rep-side-stack">
          <LbTable
            title="Valor cuota del fondo"
            meta={`Ejercicio ${anio} · ${fondo.moneda}`}
            caption={`Evolución del valor cuota de ${fondo.nombre} en ${anio}`}
            footer="Patrimonio neto dividido entre número de cuotas. Se calcula al cierre de cada mes."
            containerClassName="lb-rep-vc-table"
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Cierre</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Valor cuota</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Var. mes</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Cuotas</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {valoresCuota.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={4} muted wrap>
                    No hay registros de valor cuota para {anio} en este fondo.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                valoresCuota.map((vc) => {
                  const varNum = vc.variacionPct !== null ? Number(vc.variacionPct) : null;
                  const claseVar =
                    varNum === null
                      ? ""
                      : varNum >= 0
                        ? "lb-bo-variation--positive"
                        : "lb-bo-variation--negative";
                  const textoVar =
                    varNum === null ? "—" : `${varNum > 0 ? "+" : ""}${varNum.toFixed(2)} %`;

                  return (
                    <LbTableRow key={vc.fechaIso}>
                      <LbTableCell>{vc.fechaUi}</LbTableCell>
                      <LbTableCell align="right" strong>
                        {formatearNumero(vc.valorCuota, 4)}
                      </LbTableCell>
                      <LbTableCell align="right" className={claseVar || undefined}>
                        {textoVar}
                      </LbTableCell>
                      <LbTableCell align="right">{formatearNumero(vc.numeroCuotas, 2)}</LbTableCell>
                    </LbTableRow>
                  );
                })
              )}
            </LbTableBody>
          </LbTable>

          <section className="lb-rep-card" aria-labelledby="titulo-memorias-publicadas">
            <div className="lb-rep-card-header">
              <div className="lb-rep-card-heading">
                <h2 id="titulo-memorias-publicadas" className="lb-rep-card-title">
                  Memorias publicadas ({anio})
                </h2>
                <p className="lb-rep-card-subtitle">
                  Versiones visibles en Documentos para los partícipes del fondo.
                </p>
              </div>
              <LbBadge variant="neutral">{memorias.length}</LbBadge>
            </div>

            {memorias.length === 0 ? (
              <p className="lb-rep-empty-note">
                Aún no se ha publicado una memoria anual para {anio}. Al publicarla, aparecerá
                automáticamente en Documentos de cada partícipe del fondo.
              </p>
            ) : (
              <div className="lb-rep-published-list">
                {memorias.map((doc) => (
                  <div key={doc.id} className="lb-rep-published-item">
                    <div className="lb-rep-published-copy">
                      <span className="lb-rep-published-name">{doc.nombre}</span>
                      <span className="lb-rep-published-meta">
                        v{doc.version} · {formatearFechaCorta(doc.createdAtIso)} ·{" "}
                        {formatearTamanoBytes(doc.tamanoBytes)}
                      </span>
                    </div>
                    <div className="lb-rep-published-actions">
                      <LbBadge variant={doc.esActual ? "success" : "neutral"}>
                        {doc.esActual ? "Actual" : "Anterior"}
                      </LbBadge>
                      <a
                        href={`/backoffice/documentos/${doc.id}/descargar`}
                        className="lb-btn lb-btn--secondary lb-btn--sm"
                      >
                        Descargar
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Reportes exportables XLSX */}
      <section className="lb-rep-card" aria-labelledby="titulo-exportables-xlsx">
        <div className="lb-rep-card-header">
          <div className="lb-rep-card-heading">
            <h2 id="titulo-exportables-xlsx" className="lb-rep-card-title">
              Reportes exportables (.xlsx)
            </h2>
            <p className="lb-rep-card-subtitle">
              Archivos generados al corte de {anio} con cálculos exactos en decimal, moneda
              explícita y protección contra inyección de fórmulas.
            </p>
          </div>
          <LbBadge variant="info">{fondo.moneda}</LbBadge>
        </div>

        <div className="lb-rep-export-grid">
          {exportables.map((item) => (
            <article key={item.tipo} className="lb-rep-export-card">
              <div className="lb-rep-export-top">
                <h3 className="lb-rep-export-title">{item.titulo}</h3>
                <LbBadge variant="neutral">
                  {item.cantidadFilas} {item.cantidadFilas === 1 ? "registro" : "registros"}
                </LbBadge>
              </div>
              <p className="lb-rep-export-desc">{item.descripcion}</p>
              <p className="lb-rep-export-note">{item.notaSeguridad}</p>
              <div className="lb-rep-export-action">
                <a
                  href={item.urlDescarga}
                  className="lb-btn lb-btn--secondary lb-btn--sm lb-rep-export-btn"
                >
                  Descargar (.xlsx)
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Formatos regulatorios SMV pendientes */}
      <section className="lb-rep-card" aria-labelledby="titulo-formatos-smv">
        <div className="lb-rep-card-header">
          <div className="lb-rep-card-heading">
            <h2 id="titulo-formatos-smv" className="lb-rep-card-title">
              Formatos regulatorios SMV
            </h2>
            <p className="lb-rep-card-subtitle">
              Estructura preparada para incorporar reportes regulatorios cuando se reciba opinión
              legal.
            </p>
          </div>
          <LbBadge variant="warning">Pendiente de opinión legal</LbBadge>
        </div>

        <div className="lb-rep-smv-list">
          {vistaInicial.formatosSmvPendientes.map((formato) => (
            <div key={formato.codigo} className="lb-rep-smv-item">
              <div className="lb-rep-smv-copy">
                <span className="lb-rep-smv-title">
                  {formato.codigo} · {formato.nombre}
                </span>
                <span className="lb-rep-smv-meta">
                  Periodicidad: {formato.periodicidad} · {formato.nota}
                </span>
              </div>
              <LbBadge variant="neutral">En espera</LbBadge>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
