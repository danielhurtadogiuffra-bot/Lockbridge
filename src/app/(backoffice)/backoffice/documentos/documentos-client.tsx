"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ACEPTAR_ARCHIVOS_INPUT,
  ETIQUETA_TIPO_DOCUMENTO,
  TIPOS_DOCUMENTO,
  type TipoDocumentoCodigo,
} from "@/server/documentos/types-client";

export interface FondoOpcionCliente {
  id: string;
  codigo: string;
  nombre: string;
}

export interface DocumentoClienteDTO {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  tipo: TipoDocumentoCodigo;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  version: number;
  esActual: boolean;
  hashSha256: string;
  visibleParaInversionistas: boolean;
  subidoPorCorreo: string;
  createdAt: string;
  fondo?: FondoOpcionCliente;
}

interface GrupoDocumento {
  clave: string;
  fondoId: string;
  codigoDocumento: string;
  actual: DocumentoClienteDTO;
  versiones: DocumentoClienteDTO[];
}

interface Props {
  fondos: FondoOpcionCliente[];
  documentosIniciales: DocumentoClienteDTO[];
  fondoFiltroInicial: string;
}

function claseEtiquetaTipo(tipo: TipoDocumentoCodigo): string {
  switch (tipo) {
    case "REGLAMENTO":
      return "lb-docs-tag lb-docs-tag--reglamento";
    case "CONTRATO":
      return "lb-docs-tag lb-docs-tag--contrato";
    case "REPORTE":
      return "lb-docs-tag lb-docs-tag--reporte";
    case "SESION_SEGUIMIENTO":
      return "lb-docs-tag lb-docs-tag--sesion";
    case "OTRO":
      return "lb-docs-tag lb-docs-tag--otro";
  }
}

function formatearTamano(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatearFecha(iso: string): string {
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

function resumirHash(hash: string): string {
  if (hash.length <= 14) {
    return hash;
  }
  return `${hash.slice(0, 10)}…${hash.slice(-4)}`;
}

async function leerErrorRespuesta(respuesta: Response): Promise<string> {
  try {
    const json = (await respuesta.json()) as { error?: string };
    if (typeof json.error === "string" && json.error.trim()) {
      return json.error;
    }
  } catch {
    // Usar mensaje genérico si la respuesta no es JSON.
  }
  return "No se pudo completar la operación. Verifica tus datos e intenta nuevamente.";
}

export function DocumentosClient({ fondos, documentosIniciales, fondoFiltroInicial }: Props) {
  const router = useRouter();
  const [documentos, setDocumentos] = useState<DocumentoClienteDTO[]>(documentosIniciales);
  const [fondoFiltro, setFondoFiltro] = useState<string>(fondoFiltroInicial);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [fondoSubida, setFondoSubida] = useState<string>(fondoFiltroInicial || fondos[0]?.id || "");
  const [tipoSubida, setTipoSubida] = useState<TipoDocumentoCodigo>("REGLAMENTO");
  const [nombreSubida, setNombreSubida] = useState<string>("");
  const [codigoSubida, setCodigoSubida] = useState<string>("");
  const [visibleSubida, setVisibleSubida] = useState<boolean>(false);
  const [archivoSubida, setArchivoSubida] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState<boolean>(false);

  const [documentoReemplazoId, setDocumentoReemplazoId] = useState<string | null>(null);
  const [archivoReemplazo, setArchivoReemplazo] = useState<File | null>(null);
  const [nombreReemplazo, setNombreReemplazo] = useState<string>("");
  const [reemplazando, setReemplazando] = useState<boolean>(false);
  const [cambiandoVisibilidadId, setCambiandoVisibilidadId] = useState<string | null>(null);

  const grupos = useMemo<GrupoDocumento[]>(() => {
    const filtrados = fondoFiltro
      ? documentos.filter((doc) => doc.fondoId === fondoFiltro)
      : documentos;

    const mapa = new Map<string, DocumentoClienteDTO[]>();
    for (const doc of filtrados) {
      const clave = `${doc.fondoId}::${doc.codigoDocumento}`;
      const lista = mapa.get(clave);
      if (lista) {
        lista.push(doc);
      } else {
        mapa.set(clave, [doc]);
      }
    }

    const resultado: GrupoDocumento[] = [];
    for (const [clave, versiones] of mapa.entries()) {
      const ordenadas = [...versiones].sort((a, b) => b.version - a.version);
      const actual = ordenadas.find((v) => v.esActual) ?? ordenadas[0];
      if (!actual) {
        continue;
      }
      resultado.push({
        clave,
        fondoId: actual.fondoId,
        codigoDocumento: actual.codigoDocumento,
        actual,
        versiones: ordenadas,
      });
    }

    return resultado.sort((a, b) => {
      const fondoA = a.actual.fondo?.codigo ?? a.fondoId;
      const fondoB = b.actual.fondo?.codigo ?? b.fondoId;
      if (fondoA !== fondoB) {
        return fondoA.localeCompare(fondoB);
      }
      return a.actual.nombre.localeCompare(b.actual.nombre);
    });
  }, [documentos, fondoFiltro]);

  async function manejarSubida(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeError(null);
    setMensajeExito(null);

    if (!fondoSubida) {
      setMensajeError("Selecciona un fondo antes de subir el documento.");
      return;
    }

    if (!archivoSubida) {
      setMensajeError("Adjunta un archivo permitido (PDF, XLSX, CSV, TXT, PNG o JPG).");
      return;
    }

    setSubiendo(true);
    try {
      const formData = new FormData();
      formData.set("fondoId", fondoSubida);
      formData.set("tipo", tipoSubida);
      formData.set("nombre", nombreSubida.trim());
      if (codigoSubida.trim()) {
        formData.set("codigoDocumento", codigoSubida.trim());
      }
      formData.set("visibleParaInversionistas", String(visibleSubida));
      formData.set("archivo", archivoSubida);

      const respuesta = await fetch("/backoffice/documentos/subir", {
        method: "POST",
        body: formData,
      });

      if (!respuesta.ok) {
        setMensajeError(await leerErrorRespuesta(respuesta));
        return;
      }

      const payload = (await respuesta.json()) as { documento: DocumentoClienteDTO };
      setDocumentos((prev) => [payload.documento, ...prev]);
      setNombreSubida("");
      setCodigoSubida("");
      setVisibleSubida(false);
      setArchivoSubida(null);
      const formulario = evento.currentTarget;
      formulario.reset();
      setMensajeExito(
        `Se subió "${payload.documento.nombre}" (versión ${payload.documento.version}) y se registró en auditoría.`,
      );
      router.refresh();
    } catch {
      setMensajeError("No se pudo conectar con el servidor para subir el archivo.");
    } finally {
      setSubiendo(false);
    }
  }

  async function manejarReemplazo(evento: React.FormEvent<HTMLFormElement>, grupo: GrupoDocumento) {
    evento.preventDefault();
    setMensajeError(null);
    setMensajeExito(null);

    if (!archivoReemplazo) {
      setMensajeError("Selecciona el archivo de la nueva versión.");
      return;
    }

    setReemplazando(true);
    try {
      const formData = new FormData();
      formData.set("archivo", archivoReemplazo);
      if (nombreReemplazo.trim()) {
        formData.set("nombre", nombreReemplazo.trim());
      }

      const respuesta = await fetch(`/backoffice/documentos/${grupo.actual.id}/reemplazar`, {
        method: "POST",
        body: formData,
      });

      if (!respuesta.ok) {
        setMensajeError(await leerErrorRespuesta(respuesta));
        return;
      }

      const payload = (await respuesta.json()) as { documento: DocumentoClienteDTO };
      setDocumentos((prev) => [
        payload.documento,
        ...prev.map((doc) =>
          doc.fondoId === grupo.fondoId && doc.codigoDocumento === grupo.codigoDocumento
            ? { ...doc, esActual: false }
            : doc,
        ),
      ]);
      setDocumentoReemplazoId(null);
      setArchivoReemplazo(null);
      setNombreReemplazo("");
      setMensajeExito(
        `Se publicó la versión ${payload.documento.version} de "${payload.documento.nombre}". Las versiones anteriores se conservan intactas.`,
      );
      router.refresh();
    } catch {
      setMensajeError("No se pudo conectar con el servidor para reemplazar el documento.");
    } finally {
      setReemplazando(false);
    }
  }

  async function alternarVisibilidad(doc: DocumentoClienteDTO) {
    setMensajeError(null);
    setMensajeExito(null);
    setCambiandoVisibilidadId(doc.id);

    try {
      const nuevoValor = !doc.visibleParaInversionistas;
      const respuesta = await fetch(`/backoffice/documentos/${doc.id}/visibilidad`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ visible: nuevoValor }),
      });

      if (!respuesta.ok) {
        setMensajeError(await leerErrorRespuesta(respuesta));
        return;
      }

      const payload = (await respuesta.json()) as { documento: DocumentoClienteDTO };
      setDocumentos((prev) => prev.map((item) => (item.id === doc.id ? payload.documento : item)));
      setMensajeExito(
        nuevoValor
          ? `"${doc.nombre}" (v${doc.version}) ahora es visible para inversionistas con suscripción al fondo.`
          : `"${doc.nombre}" (v${doc.version}) quedó oculto para inversionistas.`,
      );
      router.refresh();
    } catch {
      setMensajeError("No se pudo actualizar la visibilidad del documento.");
    } finally {
      setCambiandoVisibilidadId(null);
    }
  }

  return (
    <div className="lb-docs-grid">
      {mensajeError ? (
        <div role="alert" className="lb-docs-alert lb-docs-alert--error">
          {mensajeError}
        </div>
      ) : null}

      {mensajeExito ? (
        <div role="status" className="lb-docs-alert lb-docs-alert--success">
          {mensajeExito}
        </div>
      ) : null}

      <section className="lb-docs-panel" aria-labelledby="titulo-subir-documento">
        <div className="lb-docs-panel-head">
          <h2 id="titulo-subir-documento" className="lb-docs-panel-title">
            Subir nuevo documento
          </h2>
          <span className="lb-docs-panel-meta">PDF, XLSX, CSV, TXT, PNG o JPG · máximo 20 MB</span>
        </div>

        <form onSubmit={manejarSubida} className="lb-docs-grid">
          <div className="lb-docs-form-grid">
            <label className="lb-docs-field">
              Fondo
              <select
                className="lb-docs-select"
                value={fondoSubida}
                onChange={(e) => setFondoSubida(e.target.value)}
                required
              >
                {fondos.length === 0 ? <option value="">Sin fondos asignados</option> : null}
                {fondos.map((fondo) => (
                  <option key={fondo.id} value={fondo.id}>
                    {fondo.codigo} · {fondo.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="lb-docs-field">
              Tipo de documento
              <select
                className="lb-docs-select"
                value={tipoSubida}
                onChange={(e) => setTipoSubida(e.target.value as TipoDocumentoCodigo)}
                required
              >
                {TIPOS_DOCUMENTO.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {ETIQUETA_TIPO_DOCUMENTO[tipo]}
                  </option>
                ))}
              </select>
            </label>

            <label className="lb-docs-field">
              Nombre visible
              <input
                type="text"
                className="lb-docs-input"
                value={nombreSubida}
                onChange={(e) => setNombreSubida(e.target.value)}
                placeholder="Ej. Reglamento vigente"
                minLength={2}
                maxLength={160}
                required
              />
            </label>

            <label className="lb-docs-field">
              Código de documento (opcional)
              <input
                type="text"
                className="lb-docs-input"
                value={codigoSubida}
                onChange={(e) => setCodigoSubida(e.target.value)}
                placeholder="Ej. reglamento-participacion"
                maxLength={80}
              />
              <span className="lb-docs-hint">
                Si lo dejas vacío se genera automáticamente para agrupar versiones.
              </span>
            </label>

            <label className="lb-docs-field">
              Archivo
              <input
                type="file"
                className="lb-docs-file-input"
                accept={ACEPTAR_ARCHIVOS_INPUT}
                onChange={(e) => setArchivoSubida(e.target.files?.[0] ?? null)}
                required
              />
            </label>
          </div>

          <div className="lb-docs-form-footer">
            <label className="lb-docs-checkbox-row">
              <input
                type="checkbox"
                className="lb-docs-checkbox"
                checked={visibleSubida}
                onChange={(e) => setVisibleSubida(e.target.checked)}
              />
              Visible para inversionistas suscritos a este fondo
            </label>

            <button
              type="submit"
              className="lb-docs-btn"
              disabled={subiendo || fondos.length === 0}
            >
              {subiendo ? "Subiendo documento..." : "Subir documento"}
            </button>
          </div>
        </form>
      </section>

      <section className="lb-docs-panel" aria-labelledby="titulo-listado-documentos">
        <div className="lb-docs-filter-bar">
          <div className="lb-docs-filter-field">
            <label className="lb-docs-field">
              Filtrar por fondo
              <select
                className="lb-docs-select"
                value={fondoFiltro}
                onChange={(e) => setFondoFiltro(e.target.value)}
              >
                <option value="">Todos los fondos permitidos</option>
                {fondos.map((fondo) => (
                  <option key={fondo.id} value={fondo.id}>
                    {fondo.codigo} · {fondo.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <span className="lb-docs-panel-meta">
            {grupos.length} documento{grupos.length === 1 ? "" : "s"} con historial conservado
          </span>
        </div>

        {grupos.length === 0 ? (
          <div className="lb-docs-empty">
            No hay documentos registrados para el filtro seleccionado.
          </div>
        ) : (
          <div className="lb-docs-group-list">
            {grupos.map((grupo) => {
              const abiertoReemplazo = documentoReemplazoId === grupo.actual.id;
              return (
                <article key={grupo.clave} className="lb-docs-card">
                  <div className="lb-docs-card-head">
                    <div className="lb-docs-card-title-wrap">
                      <div className="lb-docs-badges">
                        <span className={claseEtiquetaTipo(grupo.actual.tipo)}>
                          {ETIQUETA_TIPO_DOCUMENTO[grupo.actual.tipo]}
                        </span>
                        <span className="lb-docs-tag lb-docs-tag--version">
                          v{grupo.actual.version} vigente
                        </span>
                        <span
                          className={
                            grupo.actual.visibleParaInversionistas
                              ? "lb-docs-tag lb-docs-tag--visible"
                              : "lb-docs-tag lb-docs-tag--oculto"
                          }
                        >
                          {grupo.actual.visibleParaInversionistas
                            ? "Visible para inversionistas"
                            : "Uso interno"}
                        </span>
                      </div>
                      <h3 className="lb-docs-card-title">{grupo.actual.nombre}</h3>
                      <span className="lb-docs-card-sub">
                        {grupo.actual.fondo
                          ? `${grupo.actual.fondo.codigo} · ${grupo.actual.fondo.nombre}`
                          : grupo.actual.fondoId}{" "}
                        · código <span className="lb-docs-mono">{grupo.codigoDocumento}</span>
                      </span>
                    </div>

                    <div className="lb-docs-card-actions">
                      <button
                        type="button"
                        className="lb-docs-btn lb-docs-btn--secondary lb-docs-btn--sm"
                        disabled={cambiandoVisibilidadId === grupo.actual.id}
                        onClick={() => alternarVisibilidad(grupo.actual)}
                      >
                        {cambiandoVisibilidadId === grupo.actual.id
                          ? "Actualizando..."
                          : grupo.actual.visibleParaInversionistas
                            ? "Ocultar a inversionistas"
                            : "Publicar a inversionistas"}
                      </button>

                      <button
                        type="button"
                        className="lb-docs-btn lb-docs-btn--sm"
                        onClick={() => {
                          if (abiertoReemplazo) {
                            setDocumentoReemplazoId(null);
                            setArchivoReemplazo(null);
                            setNombreReemplazo("");
                          } else {
                            setDocumentoReemplazoId(grupo.actual.id);
                            setArchivoReemplazo(null);
                            setNombreReemplazo(grupo.actual.nombre);
                          }
                        }}
                      >
                        {abiertoReemplazo ? "Cancelar reemplazo" : "Reemplazar versión"}
                      </button>
                    </div>
                  </div>

                  {abiertoReemplazo ? (
                    <form
                      onSubmit={(e) => manejarReemplazo(e, grupo)}
                      className="lb-docs-replace-box"
                    >
                      <span className="lb-docs-hint">
                        Al reemplazar se creará la versión {grupo.actual.version + 1} como vigente.
                        Las versiones anteriores permanecerán guardadas e inmutables en disco y en
                        el historial.
                      </span>
                      <div className="lb-docs-form-grid">
                        <label className="lb-docs-field">
                          Nombre visible
                          <input
                            type="text"
                            className="lb-docs-input"
                            value={nombreReemplazo}
                            onChange={(e) => setNombreReemplazo(e.target.value)}
                            minLength={2}
                            maxLength={160}
                            required
                          />
                        </label>
                        <label className="lb-docs-field">
                          Nuevo archivo
                          <input
                            type="file"
                            className="lb-docs-file-input"
                            accept={ACEPTAR_ARCHIVOS_INPUT}
                            onChange={(e) => setArchivoReemplazo(e.target.files?.[0] ?? null)}
                            required
                          />
                        </label>
                      </div>
                      <div className="lb-docs-form-footer">
                        <span className="lb-docs-hint">
                          Se mantiene la verificación de integridad SHA-256 en cada descarga.
                        </span>
                        <button
                          type="submit"
                          className="lb-docs-btn lb-docs-btn--sm"
                          disabled={reemplazando}
                        >
                          {reemplazando ? "Publicando..." : "Publicar nueva versión"}
                        </button>
                      </div>
                    </form>
                  ) : null}

                  <div className="lb-docs-table-wrap">
                    <table className="lb-docs-table">
                      <thead>
                        <tr>
                          <th>Versión</th>
                          <th>Archivo</th>
                          <th>Tamaño</th>
                          <th>SHA-256</th>
                          <th>Subido por</th>
                          <th>Fecha</th>
                          <th>Visibilidad</th>
                          <th>Descarga</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grupo.versiones.map((ver) => (
                          <tr key={ver.id}>
                            <td>
                              {ver.esActual ? `v${ver.version} (vigente)` : `v${ver.version}`}
                            </td>
                            <td>{ver.nombreArchivo}</td>
                            <td>{formatearTamano(ver.tamanoBytes)}</td>
                            <td>
                              <span className="lb-docs-mono" title={ver.hashSha256}>
                                {resumirHash(ver.hashSha256)}
                              </span>
                            </td>
                            <td>{ver.subidoPorCorreo}</td>
                            <td>{formatearFecha(ver.createdAt)}</td>
                            <td>
                              <button
                                type="button"
                                className="lb-docs-btn lb-docs-btn--secondary lb-docs-btn--sm"
                                disabled={cambiandoVisibilidadId === ver.id}
                                onClick={() => alternarVisibilidad(ver)}
                              >
                                {ver.visibleParaInversionistas ? "Visible" : "Oculto"}
                              </button>
                            </td>
                            <td>
                              <a
                                href={`/backoffice/documentos/${ver.id}/descargar`}
                                className="lb-docs-link-download"
                              >
                                Descargar
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
