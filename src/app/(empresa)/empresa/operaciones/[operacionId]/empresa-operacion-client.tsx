"use client";

import Link from "next/link";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { LbAlert, LbBadge, type LbBadgeVariant, LbButton, LbField } from "@/components/ui";
import type {
  BloqueSolicitudEmpresa,
  DetalleOperacionEmpresaDTO,
  EstadoItemSolicitudEmpresa,
  EstadoReporteEmpresa,
  EtapaOperacionEmpresa,
  ItemSolicitudEmpresaDTO,
  MonedaEmpresa,
  ReporteMensualEmpresaDTO,
  TipoOperacionEmpresa,
} from "@/server/empresa/types";

const ACEPTAR_ARCHIVOS_EMPRESA = ".pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg";

const ETIQUETA_TIPO: Record<TipoOperacionEmpresa, string> = {
  PRESTAMO: "Préstamo",
  TITULIZACION_VARIABLE_CASCADA: "Titulización variable (cascada)",
  TITULIZACION_VARIABLE_PURA: "Titulización variable (pura)",
  TITULIZACION_FIJA: "Titulización fija",
};

const ETIQUETA_ETAPA: Record<EtapaOperacionEmpresa, string> = {
  PROSPECTO: "Inicio",
  INFORMACION: "Carga de información",
  EVALUACION: "En revisión",
  COMITE: "En revisión",
  FORMALIZACION: "Formalización",
  DESEMBOLSADO: "Vigente",
};

const ETIQUETA_BLOQUE: Record<BloqueSolicitudEmpresa, string> = {
  EMPRESA: "Empresa",
  PLAFT: "PLAFT",
  PROYECTO: "Proyecto",
};

const ETIQUETA_ESTADO_ITEM: Record<EstadoItemSolicitudEmpresa, string> = {
  PENDIENTE: "Pendiente",
  ENTREGADO: "Entregado",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
};

const ETIQUETA_ESTADO_REPORTE: Record<EstadoReporteEmpresa, string> = {
  FALTANTE: "Faltante",
  POR_REVISAR: "Por revisar",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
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

function varianteItem(estado: EstadoItemSolicitudEmpresa): LbBadgeVariant {
  switch (estado) {
    case "APROBADO":
      return "success";
    case "ENTREGADO":
      return "info";
    case "OBSERVADO":
      return "danger";
    case "PENDIENTE":
      return "neutral";
  }
}

function varianteReporte(estado: EstadoReporteEmpresa): LbBadgeVariant {
  switch (estado) {
    case "APROBADO":
      return "success";
    case "POR_REVISAR":
      return "info";
    case "OBSERVADO":
      return "danger";
    case "FALTANTE":
      return "warning";
  }
}

function formatearMonto(montoTexto: string, moneda: MonedaEmpresa): string {
  const numero = Number(montoTexto);
  const simbolo = moneda === "PEN" ? "S/" : "US$";
  if (!Number.isFinite(numero)) {
    return `${simbolo} ${montoTexto}`;
  }
  const formateado = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numero);
  return `${simbolo} ${formateado}`;
}

function formatearFecha(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "—";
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

function formatearPeriodo(periodo: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(periodo.trim());
  if (!match) {
    return periodo;
  }
  const anio = Number(match[1]);
  const mes = Number(match[2]);
  const fecha = new Date(Date.UTC(anio, mes - 1, 15));
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  })
    .format(fecha)
    .replace(/\./g, "");
}

function formatearTamano(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface EmpresaOperacionClientProps {
  detalleInicial: DetalleOperacionEmpresaDTO;
  periodoInicial: string;
}

type FiltroBloque = "TODOS" | BloqueSolicitudEmpresa;

export function EmpresaOperacionClient({
  detalleInicial,
  periodoInicial,
}: EmpresaOperacionClientProps) {
  const { originador, operacion } = detalleInicial;
  const [items, setItems] = useState<ItemSolicitudEmpresaDTO[]>(detalleInicial.itemsSolicitud);
  const [reportes, setReportes] = useState<ReporteMensualEmpresaDTO[]>(
    detalleInicial.reportesMensuales,
  );
  const [filtroBloque, setFiltroBloque] = useState<FiltroBloque>("TODOS");
  const [subiendoItemId, setSubiendoItemId] = useState<string | null>(null);
  const [archivosPorItem, setArchivosPorItem] = useState<Record<string, File | null>>({});
  const [mensajeItem, setMensajeItem] = useState<string | null>(null);
  const [errorItem, setErrorItem] = useState<string | null>(null);

  const [periodo, setPeriodo] = useState(periodoInicial);
  const [nombreReporte, setNombreReporte] = useState("Reporte mensual de avance");
  const [archivoReporte, setArchivoReporte] = useState<File | null>(null);
  const [subiendoReporte, setSubiendoReporte] = useState(false);
  const [mensajeReporte, setMensajeReporte] = useState<string | null>(null);
  const [errorReporte, setErrorReporte] = useState<string | null>(null);
  const reporteFileInputRef = useRef<HTMLInputElement | null>(null);

  const itemsVisibles = useMemo(() => {
    if (filtroBloque === "TODOS") {
      return items;
    }
    return items.filter((item) => item.bloque === filtroBloque);
  }, [items, filtroBloque]);

  const resumenItems = useMemo(() => {
    const aprobados = items.filter((i) => i.estado === "APROBADO").length;
    const pendientes = items.filter((i) => i.estado === "PENDIENTE").length;
    const observados = items.filter((i) => i.estado === "OBSERVADO").length;
    return { total: items.length, aprobados, pendientes, observados };
  }, [items]);

  async function manejarSubidaItem(item: ItemSolicitudEmpresaDTO) {
    setMensajeItem(null);
    setErrorItem(null);

    const archivo = archivosPorItem[item.id];
    if (!archivo) {
      setErrorItem(`Selecciona un archivo para "${item.item}".`);
      return;
    }

    setSubiendoItemId(item.id);
    try {
      const formData = new FormData();
      formData.set("archivo", archivo);

      const respuesta = await fetch(`/empresa/api/items/${encodeURIComponent(item.id)}`, {
        method: "POST",
        body: formData,
      });

      const payload = (await respuesta.json()) as {
        item?: ItemSolicitudEmpresaDTO;
        error?: string;
      };
      if (!respuesta.ok || !payload.item) {
        setErrorItem(payload.error ?? "No se pudo subir el archivo. Intenta nuevamente.");
        return;
      }

      setItems((previos) =>
        previos.map((actual) => (actual.id === payload.item?.id ? payload.item : actual)),
      );
      setArchivosPorItem((previos) => ({ ...previos, [item.id]: null }));
      setMensajeItem(`Archivo cargado para "${item.item}". Quedó en revisión.`);
    } catch {
      setErrorItem("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setSubiendoItemId(null);
    }
  }

  async function manejarSubidaReporte(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeReporte(null);
    setErrorReporte(null);

    if (!archivoReporte) {
      setErrorReporte("Adjunta el archivo del reporte mensual para continuar.");
      return;
    }

    setSubiendoReporte(true);
    try {
      const formData = new FormData();
      formData.set("periodo", periodo);
      formData.set("nombre", nombreReporte);
      formData.set("archivo", archivoReporte);

      const respuesta = await fetch(
        `/empresa/api/operaciones/${encodeURIComponent(operacion.id)}/reportes`,
        {
          method: "POST",
          body: formData,
        },
      );

      const payload = (await respuesta.json()) as {
        reporte?: ReporteMensualEmpresaDTO;
        error?: string;
      };

      if (!respuesta.ok || !payload.reporte) {
        setErrorReporte(payload.error ?? "No se pudo enviar el reporte mensual.");
        return;
      }

      setReportes((previos) =>
        [payload.reporte!, ...previos].sort(
          (a, b) => b.periodo.localeCompare(a.periodo) || b.createdAt.localeCompare(a.createdAt),
        ),
      );
      setArchivoReporte(null);
      if (reporteFileInputRef.current) {
        reporteFileInputRef.current.value = "";
      }
      setMensajeReporte(
        `Reporte mensual de ${formatearPeriodo(payload.reporte.periodo)} enviado para revisión.`,
      );
    } catch {
      setErrorReporte("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setSubiendoReporte(false);
    }
  }

  return (
    <>
      <div>
        <Link href="/empresa" className="lb-emp-back-link">
          ← Volver a mis operaciones
        </Link>
      </div>

      <header className="lb-emp-header">
        <div className="lb-emp-header-text">
          <span className="lb-emp-eyebrow">{originador.razonSocial}</span>
          <h1 className="lb-emp-title">{operacion.nombre}</h1>
          <p className="lb-emp-subtitle">
            {ETIQUETA_TIPO[operacion.tipo]} · RUC {originador.ruc}
          </p>
        </div>
        <div className="lb-emp-meta-box">
          <span>Monto de la operación</span>
          <span className="lb-emp-meta-strong">
            {formatearMonto(operacion.monto, operacion.moneda)}
          </span>
          <LbBadge variant={varianteEtapa(operacion.etapa)}>
            {ETIQUETA_ETAPA[operacion.etapa]}
          </LbBadge>
        </div>
      </header>

      <section className="lb-emp-panel" aria-label="Resumen de la operación">
        <div className="lb-emp-op-summary-grid">
          <div className="lb-emp-op-fact">
            <span className="lb-emp-op-fact-label">Ítems aprobados</span>
            <span className="lb-emp-op-fact-value">
              {resumenItems.aprobados} de {resumenItems.total}
            </span>
          </div>
          <div className="lb-emp-op-fact">
            <span className="lb-emp-op-fact-label">Pendientes u observados</span>
            <span className="lb-emp-op-fact-value">
              {resumenItems.pendientes} pendientes · {resumenItems.observados} observados
            </span>
          </div>
          <div className="lb-emp-op-fact">
            <span className="lb-emp-op-fact-label">Última actualización</span>
            <span className="lb-emp-op-fact-value">{formatearFecha(operacion.updatedAt)}</span>
          </div>
        </div>
      </section>

      {!operacion.cargaHabilitada ? (
        <LbAlert variant="neutral" title="Carga de archivos en preparación">
          Esta operación aún no tiene habilitada la carga de archivos. Contacta a tu ejecutivo de
          Lockbridge para activar el envío de documentos.
        </LbAlert>
      ) : null}

      <section className="lb-emp-panel" aria-labelledby="titulo-solicitud-info">
        <div className="lb-emp-panel-head">
          <div>
            <h2 id="titulo-solicitud-info" className="lb-emp-panel-title">
              Solicitud de información
            </h2>
            <p className="lb-emp-panel-desc">
              Sube cada documento solicitado en formato PDF, XLSX, CSV, TXT, PNG o JPG (máximo 20
              MB).
            </p>
          </div>
          <div className="lb-emp-filters" role="group" aria-label="Filtrar por bloque">
            {(["TODOS", "EMPRESA", "PLAFT", "PROYECTO"] as const).map((bloque) => (
              <button
                key={bloque}
                type="button"
                aria-pressed={filtroBloque === bloque}
                onClick={() => setFiltroBloque(bloque)}
                className={
                  filtroBloque === bloque
                    ? "lb-emp-filter-btn lb-emp-filter-btn--active"
                    : "lb-emp-filter-btn"
                }
              >
                {bloque === "TODOS" ? "Todos" : ETIQUETA_BLOQUE[bloque]}
              </button>
            ))}
          </div>
        </div>

        {mensajeItem ? (
          <div style={{ padding: "var(--space-4) var(--space-5) 0" }}>
            <LbAlert variant="success">{mensajeItem}</LbAlert>
          </div>
        ) : null}
        {errorItem ? (
          <div style={{ padding: "var(--space-4) var(--space-5) 0" }}>
            <LbAlert variant="danger">{errorItem}</LbAlert>
          </div>
        ) : null}

        {itemsVisibles.length === 0 ? (
          <div className="lb-emp-empty">
            <strong>No hay ítems registrados en este filtro.</strong>
            <p>Selecciona otro bloque o consulta con tu ejecutivo de Lockbridge.</p>
          </div>
        ) : (
          <table className="lb-emp-table">
            <thead>
              <tr>
                <th>Bloque</th>
                <th>Ítem solicitado</th>
                <th>Estado</th>
                <th>Entregado</th>
                <th>Archivo</th>
              </tr>
            </thead>
            <tbody>
              {itemsVisibles.map((item) => {
                const archivoSeleccionado = archivosPorItem[item.id] ?? null;
                const puedeSubir = operacion.cargaHabilitada && item.estado !== "APROBADO";
                const estaSubiendo = subiendoItemId === item.id;

                return (
                  <tr key={item.id}>
                    <td data-label="Bloque">{ETIQUETA_BLOQUE[item.bloque]}</td>
                    <td data-label="Ítem solicitado">
                      <span className="lb-emp-cell-title">{item.item}</span>
                      <span className="lb-emp-cell-sub">
                        Solicitado el {formatearFecha(item.solicitadoEn)}
                      </span>
                      {item.observacion ? (
                        <span className="lb-emp-obs">Observación: {item.observacion}</span>
                      ) : null}
                    </td>
                    <td data-label="Estado">
                      <LbBadge variant={varianteItem(item.estado)}>
                        {ETIQUETA_ESTADO_ITEM[item.estado]}
                      </LbBadge>
                    </td>
                    <td data-label="Entregado">{formatearFecha(item.entregadoEn)}</td>
                    <td data-label="Archivo">
                      <div className="lb-emp-upload-controls">
                        {item.documento ? (
                          <div className="lb-emp-actions-inline">
                            <a
                              href={`/empresa/api/documentos/${encodeURIComponent(item.documento.id)}`}
                              className="lb-emp-link"
                            >
                              Descargar ({item.documento.nombreArchivo})
                            </a>
                            <span className="lb-emp-cell-sub">
                              {formatearTamano(item.documento.tamanoBytes)} · v
                              {item.documento.version}
                            </span>
                          </div>
                        ) : (
                          <span className="lb-emp-cell-sub">Sin archivo cargado</span>
                        )}

                        {puedeSubir ? (
                          <div className="lb-emp-actions-inline">
                            <input
                              key={`${item.id}-${item.documento?.version ?? 0}`}
                              type="file"
                              accept={ACEPTAR_ARCHIVOS_EMPRESA}
                              aria-label={`Seleccionar archivo para ${item.item}`}
                              className="lb-emp-file-input"
                              onChange={(evento) => {
                                const file = evento.target.files?.[0] ?? null;
                                setArchivosPorItem((previos) => ({
                                  ...previos,
                                  [item.id]: file,
                                }));
                              }}
                            />
                            <LbButton
                              type="button"
                              variant={item.estado === "OBSERVADO" ? "accent" : "primary"}
                              size="sm"
                              disabled={estaSubiendo || !archivoSeleccionado}
                              onClick={() => manejarSubidaItem(item)}
                            >
                              {estaSubiendo
                                ? "Subiendo..."
                                : item.documento
                                  ? "Reemplazar archivo"
                                  : "Subir archivo"}
                            </LbButton>
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="lb-emp-panel" aria-labelledby="titulo-reportes-mensuales">
        <div className="lb-emp-panel-head">
          <div>
            <h2 id="titulo-reportes-mensuales" className="lb-emp-panel-title">
              Reportes mensuales
            </h2>
            <p className="lb-emp-panel-desc">
              Envía el reporte mensual de avance de tu proyecto. El equipo de seguimiento revisará
              cada entrega y registrará observaciones si corresponde.
            </p>
          </div>
        </div>

        <form onSubmit={manejarSubidaReporte} className="lb-emp-report-form" noValidate>
          <LbField
            id="rep-periodo"
            label="Periodo"
            type="month"
            value={periodo}
            onChange={(evento) => setPeriodo(evento.target.value)}
            required
          />
          <LbField
            id="rep-nombre"
            label="Título del reporte"
            value={nombreReporte}
            onChange={(evento) => setNombreReporte(evento.target.value)}
            placeholder="Ej. Reporte mensual de avance"
            required
          />
          <LbField id="rep-archivo" label="Archivo" required>
            <input
              ref={reporteFileInputRef}
              id="rep-archivo"
              type="file"
              accept={ACEPTAR_ARCHIVOS_EMPRESA}
              className="lb-emp-file-input"
              style={{ maxWidth: "100%" }}
              disabled={!operacion.cargaHabilitada || subiendoReporte}
              onChange={(evento) => setArchivoReporte(evento.target.files?.[0] ?? null)}
              required
            />
          </LbField>

          <div className="lb-emp-report-actions">
            <p className="lb-emp-hint">
              Formatos admitidos: PDF, XLSX, CSV, TXT, PNG o JPG. Tamaño máximo: 20 MB.
            </p>
            <LbButton
              type="submit"
              variant="primary"
              disabled={!operacion.cargaHabilitada || subiendoReporte}
            >
              {subiendoReporte ? "Enviando reporte..." : "Enviar reporte mensual"}
            </LbButton>
          </div>
        </form>

        {mensajeReporte ? (
          <div style={{ padding: "var(--space-4) var(--space-5) 0" }}>
            <LbAlert variant="success">{mensajeReporte}</LbAlert>
          </div>
        ) : null}
        {errorReporte ? (
          <div style={{ padding: "var(--space-4) var(--space-5) 0" }}>
            <LbAlert variant="danger">{errorReporte}</LbAlert>
          </div>
        ) : null}

        {reportes.length === 0 ? (
          <div className="lb-emp-empty">
            <strong>Aún no has enviado reportes mensuales para esta operación.</strong>
            <p>Usa el formulario superior para registrar el reporte correspondiente al mes.</p>
          </div>
        ) : (
          <table className="lb-emp-table">
            <thead>
              <tr>
                <th>Periodo</th>
                <th>Reporte</th>
                <th>Estado de revisión</th>
                <th>Fecha de envío</th>
                <th className="lb-emp-num">Archivo</th>
              </tr>
            </thead>
            <tbody>
              {reportes.map((rep) => (
                <tr key={rep.id}>
                  <td data-label="Periodo" className="lb-emp-cell-title">
                    {formatearPeriodo(rep.periodo)}
                  </td>
                  <td data-label="Reporte">
                    <span className="lb-emp-cell-title">{rep.nombre}</span>
                    {rep.observacionRevision ? (
                      <span className="lb-emp-obs">Observación: {rep.observacionRevision}</span>
                    ) : null}
                  </td>
                  <td data-label="Estado de revisión">
                    <LbBadge variant={varianteReporte(rep.estadoRevision)}>
                      {ETIQUETA_ESTADO_REPORTE[rep.estadoRevision]}
                    </LbBadge>
                  </td>
                  <td data-label="Fecha de envío">{formatearFecha(rep.createdAt)}</td>
                  <td data-label="Archivo" className="lb-emp-num">
                    {rep.documento ? (
                      <a
                        href={`/empresa/api/documentos/${encodeURIComponent(rep.documento.id)}`}
                        className="lb-emp-link"
                      >
                        Descargar
                      </a>
                    ) : (
                      <span className="lb-emp-cell-sub">Sin archivo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
