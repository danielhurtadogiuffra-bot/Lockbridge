"use client";

import { useMemo, useState } from "react";
import {
  DESCRIPCION_GRUPO_DOCUMENTO,
  ETIQUETA_TIPO_DOCUMENTO,
  TIPOS_DOCUMENTO,
  type TipoDocumentoCodigo,
} from "@/server/documentos/types-client";

export interface FondoInversionistaDTO {
  id: string;
  codigo: string;
  nombre: string;
}

export interface DocumentoInversionistaDTO {
  id: string;
  fondoId: string;
  codigoDocumento: string;
  tipo: TipoDocumentoCodigo;
  nombre: string;
  nombreArchivo: string;
  version: number;
  createdAt: string;
  fondo?: FondoInversionistaDTO;
}

interface Props {
  fondos: FondoInversionistaDTO[];
  documentos: DocumentoInversionistaDTO[];
}

const COMITE_REFERENCIA = [
  { nombre: "Presidente del comité", rol: "Socio de Lockbridge Capital" },
  { nombre: "Director de inversiones", rol: "Lockbridge Capital" },
  {
    nombre: "Miembro independiente",
    rol: "Especialista en financiamiento inmobiliario",
  },
];

function claseTagTipo(tipo: TipoDocumentoCodigo): string {
  switch (tipo) {
    case "REGLAMENTO":
      return "lb-inv-docs-tag lb-inv-docs-tag--reglamento";
    case "CONTRATO":
      return "lb-inv-docs-tag lb-inv-docs-tag--contrato";
    case "REPORTE":
      return "lb-inv-docs-tag lb-inv-docs-tag--reporte";
    case "SESION_SEGUIMIENTO":
      return "lb-inv-docs-tag lb-inv-docs-tag--sesion";
    case "OTRO":
      return "lb-inv-docs-tag lb-inv-docs-tag--otro";
  }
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

export function DocumentosInversionistaClient({ fondos, documentos }: Props) {
  const [fondoSeleccionadoId, setFondoSeleccionadoId] = useState<string>("TODOS");

  const fondoActivo = useMemo(
    () => fondos.find((fondo) => fondo.id === fondoSeleccionadoId) ?? null,
    [fondos, fondoSeleccionadoId],
  );

  const grupos = useMemo(() => {
    const filtrados =
      fondoSeleccionadoId === "TODOS"
        ? documentos
        : documentos.filter((doc) => doc.fondoId === fondoSeleccionadoId);

    return TIPOS_DOCUMENTO.map((tipo) => ({
      tipo,
      titulo: ETIQUETA_TIPO_DOCUMENTO[tipo],
      subtitulo: fondoActivo !== null ? fondoActivo.nombre : DESCRIPCION_GRUPO_DOCUMENTO[tipo],
      items: filtrados.filter((doc) => doc.tipo === tipo),
    })).filter((grupo) => grupo.items.length > 0);
  }, [documentos, fondoActivo, fondoSeleccionadoId]);

  return (
    <div className="lb-inv-docs-stack">
      {fondos.length > 0 ? (
        <div className="lb-inv-docs-chips" role="tablist" aria-label="Filtrar por fondo suscrito">
          <button
            type="button"
            role="tab"
            aria-selected={fondoSeleccionadoId === "TODOS"}
            className={
              fondoSeleccionadoId === "TODOS"
                ? "lb-inv-docs-chip lb-inv-docs-chip--active"
                : "lb-inv-docs-chip"
            }
            onClick={() => setFondoSeleccionadoId("TODOS")}
          >
            Todos mis fondos
          </button>
          {fondos.map((fondo) => {
            const activo = fondoSeleccionadoId === fondo.id;
            return (
              <button
                key={fondo.id}
                type="button"
                role="tab"
                aria-selected={activo}
                className={
                  activo ? "lb-inv-docs-chip lb-inv-docs-chip--active" : "lb-inv-docs-chip"
                }
                onClick={() => setFondoSeleccionadoId(fondo.id)}
              >
                {fondo.nombre}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="lb-inv-docs-layout">
        <div className="lb-inv-docs-groups">
          {fondos.length === 0 ? (
            <div className="lb-inv-docs-empty">
              Aún no registras suscripciones activas. Cuando ingreses a un fondo, sus documentos
              publicados aparecerán aquí.
            </div>
          ) : grupos.length === 0 ? (
            <div className="lb-inv-docs-empty">
              No hay documentos publicados disponibles para el fondo seleccionado.
            </div>
          ) : (
            grupos.map((grupo) => (
              <section key={grupo.tipo} className="lb-inv-docs-card" aria-label={grupo.titulo}>
                <div className="lb-inv-docs-card-head">
                  <strong className="lb-inv-docs-card-title">{grupo.titulo}</strong>
                  <span className="lb-inv-docs-card-sub">{grupo.subtitulo}</span>
                </div>
                {grupo.items.map((doc) => (
                  <div key={doc.id} className="lb-inv-docs-row">
                    <span className={claseTagTipo(doc.tipo)}>
                      {ETIQUETA_TIPO_DOCUMENTO[doc.tipo]}
                    </span>
                    <span className="lb-inv-docs-name">
                      {doc.nombre}
                      {fondoSeleccionadoId === "TODOS" && doc.fondo ? (
                        <span className="lb-inv-docs-fund-hint">
                          {doc.fondo.nombre} · v{doc.version}
                        </span>
                      ) : (
                        <span className="lb-inv-docs-fund-hint">v{doc.version}</span>
                      )}
                    </span>
                    <span className="lb-inv-docs-date">{formatearFecha(doc.createdAt)}</span>
                    <a
                      href={`/inversionista/documentos/${doc.id}/descargar`}
                      className="lb-inv-docs-download"
                    >
                      Descargar
                    </a>
                  </div>
                ))}
              </section>
            ))
          )}
        </div>

        <aside className="lb-inv-docs-sidebar" aria-label="Información del fondo">
          <div className="lb-inv-docs-side-card">
            <strong className="lb-inv-docs-side-title">Comité de inversiones</strong>
            <span className="lb-inv-docs-side-muted">
              Aprueba cada operación del fondo con la presentación a comité.
            </span>
            {COMITE_REFERENCIA.map((miembro) => (
              <div key={miembro.nombre} className="lb-inv-docs-side-item">
                <strong>{miembro.nombre}</strong>
                <br />
                <span className="lb-inv-docs-side-muted">{miembro.rol}</span>
              </div>
            ))}
          </div>

          <div className="lb-inv-docs-side-card">
            <strong className="lb-inv-docs-side-title">Datos del fondo</strong>
            <span className="lb-inv-docs-side-line">Custodio de garantías: fiduciaria</span>
            <span className="lb-inv-docs-side-line">Auditor externo: firma auditora</span>
            <span className="lb-inv-docs-side-line">Valor nominal de cuota: 1.00</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
