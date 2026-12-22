"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  etiquetaAccionBitacora,
  formatearFechaCorta,
  formatearFechaHora,
  formatearMontoOriginacion,
  formatearTamanoArchivo,
  varianteBadgeEtapa,
  varianteBadgeItem,
} from "@/components/equipo";
import { LbAlert, LbBadge, LbButton, LbField, LbSectionHeader, LbTabs } from "@/components/ui";
import {
  BLOQUES_SOLICITUD,
  CATEGORIAS_EVALUACION,
  ETAPAS_OPERACION,
  ETIQUETA_BLOQUE_SOLICITUD,
  ETIQUETA_ESTADO_ITEM,
  ETIQUETA_ETAPA_OPERACION,
  ETIQUETA_TIPO_OPERACION_ORG,
  NOMBRE_SIN_FONDO,
  SIN_FONDO_ID,
  TIPOS_OPERACION_ORIGINACION,
  type EstadoItemSolicitudCodigo,
  type MonedaOriginacion,
  type TipoOperacionCodigo,
} from "@/lib/originacion";
import type {
  ArchivoEvaluacionDTO,
  FichaOperacionDTO,
  ItemSolicitudDTO,
  OriginadorDTO,
  UsuarioEquipoOptionDTO,
} from "@/server/originacion/types";
import { ComiteOperacionTab } from "../../comite/ComiteOperacionTab";
import { FormalizacionOperacionTab } from "../../formalizacion/FormalizacionOperacionTab";

interface FondoOption {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaOriginacion;
}

export interface OperacionFichaClientProps {
  fichaInicial: FichaOperacionDTO;
  tabInicial: string;
  fondosDisponibles: readonly FondoOption[];
  originadoresDisponibles: readonly OriginadorDTO[];
  equipoUsuarios: readonly UsuarioEquipoOptionDTO[];
}

export function OperacionFichaClient({
  fichaInicial,
  tabInicial,
  fondosDisponibles,
  originadoresDisponibles,
  equipoUsuarios,
}: OperacionFichaClientProps) {
  const router = useRouter();
  const [ficha, setFicha] = useState<FichaOperacionDTO>(fichaInicial);
  const [mensaje, setMensaje] = useState<{
    tipo: "success" | "danger" | "info";
    texto: string;
  } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const op = ficha.operacion;
  const puedeEditar = ficha.puedeEditar;
  const sinFondo = op.fondoId === null;
  const etapaActualIdx = ETAPAS_OPERACION.indexOf(op.etapa);
  const yaEnComiteOPosterior =
    op.etapa === "COMITE" || op.etapa === "FORMALIZACION" || op.etapa === "DESEMBOLSADO";

  // Estado formulario Resumen
  const [editandoResumen, setEditandoResumen] = useState(false);
  const [resFondoId, setResFondoId] = useState(op.fondoId ?? SIN_FONDO_ID);
  const [resNombre, setResNombre] = useState(op.nombre);
  const [resTipo, setResTipo] = useState<TipoOperacionCodigo>(op.tipo);
  const [resMonto, setResMonto] = useState(op.monto);
  const [resMoneda, setResMoneda] = useState<MonedaOriginacion>(op.moneda);
  const [resOriginadorId, setResOriginadorId] = useState(op.originador?.id ?? "");
  const [resResponsableId, setResResponsableId] = useState(op.responsable?.id ?? "");
  const [resPlazoMeses, setResPlazoMeses] = useState(op.plazoMeses ? String(op.plazoMeses) : "");
  const [resTasaAnual, setResTasaAnual] = useState(op.tasaAnual ?? "");
  const [resGarantia, setResGarantia] = useState(op.garantiaResumen ?? "");
  const [resProximaAccion, setResProximaAccion] = useState(op.proximaAccion ?? "");

  // Estado formulario Solicitud de información
  const [itemObservandoId, setItemObservandoId] = useState<string | null>(null);
  const [textoObservacion, setTextoObservacion] = useState("");
  const [subiendoItemId, setSubiendoItemId] = useState<string | null>(null);

  // Estado formulario Evaluación
  const [evTir, setEvTir] = useState(op.tirProyecto ?? "");
  const [evVan, setEvVan] = useState(op.vanProyecto ?? "");
  const [evLtv, setEvLtv] = useState(op.ltv ?? "");
  const [evCobertura, setEvCobertura] = useState(op.coberturaDeuda ?? "");
  const [evPreventa, setEvPreventa] = useState(op.preventaMinima ?? "");
  const [evRating, setEvRating] = useState(op.ratingInterno ?? "");
  const [evProximaAccion, setEvProximaAccion] = useState(op.proximaAccion ?? "");
  const [evCategoria, setEvCategoria] = useState<string>(CATEGORIAS_EVALUACION[0]);
  const [evArchivo, setEvArchivo] = useState<File | null>(null);
  const [subiendoEv, setSubiendoEv] = useState(false);

  async function guardarResumen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(`/equipo/api/operaciones/${encodeURIComponent(op.id)}/resumen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoId: resFondoId === SIN_FONDO_ID ? null : resFondoId,
          nombre: resNombre,
          tipo: resTipo,
          monto: resMonto,
          moneda: resMoneda,
          originadorId: resOriginadorId || null,
          responsableId: resResponsableId || null,
          plazoMeses: resPlazoMeses || null,
          tasaAnual: resTasaAnual || null,
          garantiaResumen: resGarantia || null,
          proximaAccion: resProximaAccion || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo actualizar el resumen." });
        return;
      }
      setFicha(data);
      setEditandoResumen(false);
      setMensaje({ tipo: "success", texto: "Resumen de la operación actualizado." });
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al guardar cambios." });
    } finally {
      setOcupado(false);
    }
  }

  async function subirArchivoItem(item: ItemSolicitudDTO, archivo: File | null) {
    if (!archivo) {
      setMensaje({ tipo: "danger", texto: "Selecciona un archivo antes de cargar." });
      return;
    }
    setMensaje(null);
    setSubiendoItemId(item.id);
    try {
      const fd = new FormData();
      fd.set("archivo", archivo);
      const res = await fetch(`/equipo/api/items/${encodeURIComponent(item.id)}/documento`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo subir el documento." });
        return;
      }
      setFicha((prev) => ({
        ...prev,
        operacion: {
          ...prev.operacion,
          etapa: prev.operacion.etapa === "PROSPECTO" ? "INFORMACION" : prev.operacion.etapa,
        },
        itemsSolicitud: prev.itemsSolicitud.map((actual) =>
          actual.id === item.id ? data : actual,
        ),
      }));
      setMensaje({ tipo: "success", texto: `Documento adjuntado para "${item.item}".` });
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al subir el archivo." });
    } finally {
      setSubiendoItemId(null);
    }
  }

  async function cambiarEstadoItem(
    item: ItemSolicitudDTO,
    estado: EstadoItemSolicitudCodigo,
    observacion?: string,
  ) {
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(`/equipo/api/items/${encodeURIComponent(item.id)}/estado`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado, observacion: observacion ?? null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo actualizar el ítem." });
        return;
      }
      setFicha((prev) => ({
        ...prev,
        itemsSolicitud: prev.itemsSolicitud.map((actual) =>
          actual.id === item.id ? data : actual,
        ),
      }));
      setItemObservandoId(null);
      setTextoObservacion("");
      setMensaje({
        tipo: "success",
        texto: `Estado de "${item.item}" actualizado a ${ETIQUETA_ESTADO_ITEM[estado]}.`,
      });
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al revisar el ítem." });
    } finally {
      setOcupado(false);
    }
  }

  async function guardarEvaluacion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(`/equipo/api/operaciones/${encodeURIComponent(op.id)}/evaluacion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tirProyecto: evTir || null,
          vanProyecto: evVan || null,
          ltv: evLtv || null,
          coberturaDeuda: evCobertura || null,
          preventaMinima: evPreventa || null,
          ratingInterno: evRating || null,
          proximaAccion: evProximaAccion || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo guardar la evaluación." });
        return;
      }
      setFicha(data);
      setMensaje({ tipo: "success", texto: "Métricas de evaluación guardadas." });
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al guardar la evaluación." });
    } finally {
      setOcupado(false);
    }
  }

  async function subirEvaluacionArchivo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evArchivo) {
      setMensaje({ tipo: "danger", texto: "Adjunta un archivo de evaluación." });
      return;
    }
    setMensaje(null);
    setSubiendoEv(true);
    try {
      const fd = new FormData();
      fd.set("categoria", evCategoria);
      fd.set("archivo", evArchivo);
      const res = await fetch(
        `/equipo/api/operaciones/${encodeURIComponent(op.id)}/evaluacion/archivos`,
        {
          method: "POST",
          body: fd,
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo adjuntar el archivo." });
        return;
      }
      const nuevo = data as ArchivoEvaluacionDTO;
      setFicha((prev) => ({
        ...prev,
        operacion: {
          ...prev.operacion,
          etapa:
            prev.operacion.etapa === "PROSPECTO" || prev.operacion.etapa === "INFORMACION"
              ? "EVALUACION"
              : prev.operacion.etapa,
        },
        archivosEvaluacion: [nuevo, ...prev.archivosEvaluacion],
      }));
      setEvArchivo(null);
      setMensaje({
        tipo: "success",
        texto: `Archivo "${nuevo.documento.nombreArchivo}" adjuntado.`,
      });
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al subir el archivo." });
    } finally {
      setSubiendoEv(false);
    }
  }

  async function enviarAComite() {
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/api/operaciones/${encodeURIComponent(op.id)}/enviar-comite`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo enviar a comité." });
        return;
      }
      setFicha(data);
      setMensaje({
        tipo: "success",
        texto: "Operación enviada a comité. Ya figura en etapa Comité.",
      });
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al enviar a comité." });
    } finally {
      setOcupado(false);
    }
  }

  const contenidoResumen = (
    <div className="lb-eq-card">
      <div className="lb-eq-card-head">
        <div>
          <h2 className="lb-eq-card-title">Datos principales</h2>
          <p className="lb-eq-card-sub">
            Información general de la operación, fondo destino y empresa originadora.
          </p>
        </div>
        {puedeEditar && !editandoResumen ? (
          <LbButton variant="secondary" size="sm" onClick={() => setEditandoResumen(true)}>
            Editar resumen
          </LbButton>
        ) : null}
      </div>

      {editandoResumen && puedeEditar ? (
        <form className="lb-eq-form-grid" onSubmit={guardarResumen}>
          <LbField
            id="res-nombre"
            label="Nombre"
            value={resNombre}
            onChange={(e) => setResNombre(e.target.value)}
            required
            className="lb-eq-span-2"
          />
          <LbField id="res-fondo" label="Fondo destino">
            <select
              id="res-fondo"
              className="lb-field-control"
              value={resFondoId}
              onChange={(e) => setResFondoId(e.target.value)}
            >
              {fondosDisponibles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nombre} ({f.moneda})
                </option>
              ))}
              <option value={SIN_FONDO_ID}>{NOMBRE_SIN_FONDO}</option>
            </select>
          </LbField>
          <LbField id="res-tipo" label="Tipo de operación">
            <select
              id="res-tipo"
              className="lb-field-control"
              value={resTipo}
              onChange={(e) => setResTipo(e.target.value as TipoOperacionCodigo)}
            >
              {TIPOS_OPERACION_ORIGINACION.map((t) => (
                <option key={t} value={t}>
                  {ETIQUETA_TIPO_OPERACION_ORG[t]}
                </option>
              ))}
            </select>
          </LbField>
          <LbField
            id="res-monto"
            label="Monto"
            value={resMonto}
            onChange={(e) => setResMonto(e.target.value)}
            required
          />
          <LbField id="res-moneda" label="Moneda">
            <select
              id="res-moneda"
              className="lb-field-control"
              value={resMoneda}
              onChange={(e) => setResMoneda(e.target.value as MonedaOriginacion)}
            >
              <option value="USD">Dólares (USD)</option>
              <option value="PEN">Soles (PEN)</option>
            </select>
          </LbField>
          <LbField id="res-originador" label="Originador">
            <select
              id="res-originador"
              className="lb-field-control"
              value={resOriginadorId}
              onChange={(e) => setResOriginadorId(e.target.value)}
            >
              <option value="">Sin originador vinculado</option>
              {originadoresDisponibles.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.razonSocial} · RUC {o.ruc}
                </option>
              ))}
            </select>
          </LbField>
          <LbField id="res-responsable" label="Responsable">
            <select
              id="res-responsable"
              className="lb-field-control"
              value={resResponsableId}
              onChange={(e) => setResResponsableId(e.target.value)}
            >
              <option value="">Sin asignar</option>
              {equipoUsuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} ({u.rol})
                </option>
              ))}
            </select>
          </LbField>
          <LbField
            id="res-plazo"
            label="Plazo (meses)"
            value={resPlazoMeses}
            onChange={(e) => setResPlazoMeses(e.target.value)}
          />
          <LbField
            id="res-tasa"
            label="Rentabilidad objetivo anual (%)"
            value={resTasaAnual}
            onChange={(e) => setResTasaAnual(e.target.value)}
          />
          <LbField
            id="res-garantia"
            label="Garantías"
            value={resGarantia}
            onChange={(e) => setResGarantia(e.target.value)}
            className="lb-eq-span-2"
          />
          <LbField
            id="res-proxima"
            label="Próxima acción"
            value={resProximaAccion}
            onChange={(e) => setResProximaAccion(e.target.value)}
            className="lb-eq-span-2"
          />
          <div className="lb-eq-form-actions lb-eq-span-2">
            <LbButton type="submit" variant="primary" disabled={ocupado}>
              Guardar cambios
            </LbButton>
            <LbButton variant="ghost" onClick={() => setEditandoResumen(false)}>
              Cancelar
            </LbButton>
          </div>
        </form>
      ) : (
        <dl className="lb-eq-dl">
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Fondo destino</dt>
            <dd className="lb-eq-dl-value">{op.fondoNombre}</dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Tipo de operación</dt>
            <dd className="lb-eq-dl-value">{ETIQUETA_TIPO_OPERACION_ORG[op.tipo]}</dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Monto solicitado</dt>
            <dd className="lb-eq-dl-value">{formatearMontoOriginacion(op.monto, op.moneda)}</dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Plazo y rentabilidad objetivo</dt>
            <dd className="lb-eq-dl-value">
              {op.plazoMeses ? `${op.plazoMeses} meses` : "Por definir"} ·{" "}
              {op.tasaAnual ? `${op.tasaAnual}% anual` : "Por definir"}
            </dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Originador</dt>
            <dd className="lb-eq-dl-value">
              {op.originador ? (
                <>
                  {op.originador.razonSocial} (RUC {op.originador.ruc})
                  <div className="lb-eq-muted">
                    {op.originador.contactoNombre} · {op.originador.contactoCorreo}
                    {op.originador.contactoTelefono ? ` · ${op.originador.contactoTelefono}` : ""}
                  </div>
                </>
              ) : (
                "Sin originador vinculado"
              )}
            </dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Responsable</dt>
            <dd className="lb-eq-dl-value">
              {op.responsable
                ? `${op.responsable.nombre} (${op.responsable.email})`
                : "Sin asignar"}
            </dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Garantías</dt>
            <dd className="lb-eq-dl-value">{op.garantiaResumen ?? "Por detallar"}</dd>
          </div>
          <div className="lb-eq-dl-item">
            <dt className="lb-eq-dl-label">Próxima acción</dt>
            <dd className="lb-eq-dl-value">{op.proximaAccion ?? "—"}</dd>
          </div>
        </dl>
      )}
    </div>
  );

  const contenidoSolicitud = (
    <div className="lb-eq-card">
      <div className="lb-eq-card-head">
        <div>
          <h2 className="lb-eq-card-title">Solicitud de información</h2>
          <p className="lb-eq-card-sub">
            Mismo checklist estándar para todos los tipos de operación (Préstamo y Titulización).
          </p>
        </div>
      </div>

      {sinFondo ? (
        <LbAlert variant="warning" title="Fondo destino pendiente">
          Asigna un fondo destino en la pestaña Resumen antes de adjuntar documentos.
        </LbAlert>
      ) : null}

      {BLOQUES_SOLICITUD.map((bloque) => {
        const itemsBloque = ficha.itemsSolicitud.filter((item) => item.bloque === bloque);
        const aprobados = itemsBloque.filter((i) => i.estado === "APROBADO").length;

        return (
          <section key={bloque} className="lb-eq-block">
            <div className="lb-eq-block-header">
              <h3 className="lb-eq-block-title">{ETIQUETA_BLOQUE_SOLICITUD[bloque]}</h3>
              <span className="lb-eq-muted">
                {aprobados} de {itemsBloque.length} aprobados
              </span>
            </div>

            {itemsBloque.map((item) => {
              const observando = itemObservandoId === item.id;
              return (
                <div key={item.id} className="lb-eq-item-row">
                  <div className="lb-eq-item-top">
                    <div className="lb-eq-item-info">
                      <span className="lb-eq-item-name">{item.item}</span>
                      <span className="lb-eq-item-meta">
                        Revisor: {item.revisor} · Solicitado:{" "}
                        {formatearFechaCorta(item.solicitadoEn)}
                        {item.entregadoEn
                          ? ` · Entregado: ${formatearFechaCorta(item.entregadoEn)}`
                          : ""}
                      </span>
                      {item.documento ? (
                        <span className="lb-eq-item-meta">
                          Adjunto:{" "}
                          <a
                            href={`/equipo/api/documentos/${encodeURIComponent(item.documento.id)}/descargar`}
                            className="lb-eq-inline-link"
                          >
                            {item.documento.nombreArchivo} (v{item.documento.version})
                          </a>{" "}
                          · {formatearTamanoArchivo(item.documento.tamanoBytes)}
                        </span>
                      ) : null}
                    </div>
                    <LbBadge variant={varianteBadgeItem(item.estado)}>
                      {ETIQUETA_ESTADO_ITEM[item.estado]}
                    </LbBadge>
                  </div>

                  {item.observacion ? (
                    <div className="lb-eq-item-obs">Observación: {item.observacion}</div>
                  ) : null}

                  {puedeEditar ? (
                    <div className="lb-eq-item-actions">
                      {!sinFondo ? (
                        <label
                          className="lb-btn lb-btn--secondary lb-btn--sm"
                          style={{ cursor: "pointer" }}
                        >
                          {subiendoItemId === item.id
                            ? "Subiendo..."
                            : item.documento
                              ? "Reemplazar archivo"
                              : "Subir archivo"}
                          <input
                            type="file"
                            hidden
                            accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.pptx,.ppt,.png,.jpg,.jpeg,.txt"
                            disabled={subiendoItemId === item.id}
                            onChange={(e) => {
                              const file = e.target.files?.[0] ?? null;
                              e.target.value = "";
                              void subirArchivoItem(item, file);
                            }}
                          />
                        </label>
                      ) : null}

                      {item.estado !== "APROBADO" ? (
                        <LbButton
                          variant="primary"
                          size="sm"
                          disabled={ocupado}
                          onClick={() => void cambiarEstadoItem(item, "APROBADO")}
                        >
                          Aprobar
                        </LbButton>
                      ) : null}

                      {item.estado !== "OBSERVADO" && !observando ? (
                        <LbButton
                          variant="secondary"
                          size="sm"
                          disabled={ocupado}
                          onClick={() => {
                            setItemObservandoId(item.id);
                            setTextoObservacion(item.observacion ?? "");
                          }}
                        >
                          Observar
                        </LbButton>
                      ) : null}

                      {item.estado !== "PENDIENTE" ? (
                        <LbButton
                          variant="ghost"
                          size="sm"
                          disabled={ocupado}
                          onClick={() => void cambiarEstadoItem(item, "PENDIENTE")}
                        >
                          Marcar pendiente
                        </LbButton>
                      ) : null}
                    </div>
                  ) : null}

                  {observando && puedeEditar ? (
                    <div className="lb-eq-upload-box">
                      <label
                        htmlFor={`obs-${item.id}`}
                        className="lb-field-label"
                        style={{ width: "100%" }}
                      >
                        Motivo de la observación
                      </label>
                      <textarea
                        id={`obs-${item.id}`}
                        className="lb-eq-textarea"
                        value={textoObservacion}
                        onChange={(e) => setTextoObservacion(e.target.value)}
                        placeholder="Describe el ajuste o documento faltante..."
                      />
                      <div className="lb-eq-form-actions">
                        <LbButton
                          variant="primary"
                          size="sm"
                          disabled={ocupado}
                          onClick={() =>
                            void cambiarEstadoItem(item, "OBSERVADO", textoObservacion)
                          }
                        >
                          Guardar observación
                        </LbButton>
                        <LbButton
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setItemObservandoId(null);
                            setTextoObservacion("");
                          }}
                        >
                          Cancelar
                        </LbButton>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );

  const contenidoEvaluacion = (
    <div className="lb-eq-card">
      <div className="lb-eq-card-head">
        <div>
          <h2 className="lb-eq-card-title">Evaluación y pase a comité</h2>
          <p className="lb-eq-card-sub">
            Todas las métricas son opcionales. Adjunta el respaldo interno y envía la operación a
            etapa Comité cuando esté lista.
          </p>
        </div>
        {puedeEditar && !yaEnComiteOPosterior ? (
          <LbButton
            variant="accent"
            disabled={ocupado || sinFondo}
            onClick={() => void enviarAComite()}
          >
            Enviar a comité
          </LbButton>
        ) : yaEnComiteOPosterior ? (
          <LbBadge variant="info">En {ETIQUETA_ETAPA_OPERACION[op.etapa]}</LbBadge>
        ) : null}
      </div>

      {sinFondo ? (
        <LbAlert variant="warning" title="Asigna un fondo antes de enviar a comité">
          Para adjuntar informes de evaluación y enviar la operación a comité, primero selecciona un
          fondo destino en la pestaña Resumen.
        </LbAlert>
      ) : null}

      <form className="lb-eq-form-grid lb-eq-form-grid--three" onSubmit={guardarEvaluacion}>
        <LbField
          id="ev-tir"
          label="TIR proyecto (%)"
          value={evTir}
          onChange={(e) => setEvTir(e.target.value)}
          placeholder="14.50"
          disabled={!puedeEditar}
        />
        <LbField
          id="ev-van"
          label={`VAN (${op.moneda})`}
          value={evVan}
          onChange={(e) => setEvVan(e.target.value)}
          placeholder="320000.00"
          disabled={!puedeEditar}
        />
        <LbField
          id="ev-ltv"
          label="LTV (%)"
          value={evLtv}
          onChange={(e) => setEvLtv(e.target.value)}
          placeholder="62.00"
          disabled={!puedeEditar}
        />
        <LbField
          id="ev-cobertura"
          label="Cobertura de deuda (x)"
          value={evCobertura}
          onChange={(e) => setEvCobertura(e.target.value)}
          placeholder="1.45"
          disabled={!puedeEditar}
        />
        <LbField
          id="ev-preventa"
          label="Preventa mínima (%)"
          value={evPreventa}
          onChange={(e) => setEvPreventa(e.target.value)}
          placeholder="40.00"
          disabled={!puedeEditar}
        />
        <LbField
          id="ev-rating"
          label="Rating interno"
          value={evRating}
          onChange={(e) => setEvRating(e.target.value)}
          placeholder="A-"
          disabled={!puedeEditar}
        />
        <LbField
          id="ev-proxima"
          label="Próxima acción"
          value={evProximaAccion}
          onChange={(e) => setEvProximaAccion(e.target.value)}
          disabled={!puedeEditar}
          className="lb-eq-span-2"
        />
        {puedeEditar ? (
          <div className="lb-eq-form-actions" style={{ alignSelf: "end" }}>
            <LbButton type="submit" variant="primary" disabled={ocupado}>
              Guardar métricas
            </LbButton>
          </div>
        ) : null}
      </form>

      <section className="lb-eq-block">
        <div className="lb-eq-block-header">
          <h3 className="lb-eq-block-title">Archivos de evaluación</h3>
          <span className="lb-eq-muted">
            {ficha.archivosEvaluacion.length}{" "}
            {ficha.archivosEvaluacion.length === 1 ? "archivo" : "archivos"}
          </span>
        </div>

        {puedeEditar && !sinFondo ? (
          <form className="lb-eq-upload-box" onSubmit={subirEvaluacionArchivo}>
            <LbField id="ev-cat" label="Categoría">
              <select
                id="ev-cat"
                className="lb-field-control"
                value={evCategoria}
                onChange={(e) => setEvCategoria(e.target.value)}
              >
                {CATEGORIAS_EVALUACION.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </LbField>
            <LbField id="ev-file" label="Archivo interno">
              <input
                id="ev-file"
                type="file"
                className="lb-eq-file-input"
                accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.pptx,.ppt,.png,.jpg,.jpeg,.txt"
                onChange={(e) => setEvArchivo(e.target.files?.[0] ?? null)}
              />
            </LbField>
            <LbButton type="submit" variant="secondary" disabled={subiendoEv}>
              {subiendoEv ? "Subiendo..." : "Adjuntar archivo"}
            </LbButton>
          </form>
        ) : null}

        {ficha.archivosEvaluacion.length === 0 ? (
          <p className="lb-eq-muted">Aún no se han adjuntado archivos de evaluación.</p>
        ) : (
          <div className="lb-eq-file-list">
            {ficha.archivosEvaluacion.map((archivo) => (
              <div key={archivo.id} className="lb-eq-file-row">
                <div className="lb-eq-file-info">
                  <span className="lb-eq-file-name">{archivo.documento.nombreArchivo}</span>
                  <span className="lb-eq-file-meta">
                    {archivo.categoria} · {formatearTamanoArchivo(archivo.documento.tamanoBytes)} ·{" "}
                    {archivo.subidoPor} · {formatearFechaCorta(archivo.createdAt)}
                  </span>
                </div>
                <a
                  href={`/equipo/api/documentos/${encodeURIComponent(archivo.documento.id)}/descargar`}
                  className="lb-btn lb-btn--secondary lb-btn--sm"
                >
                  Descargar
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  const contenidoBitacora = (
    <div className="lb-eq-card">
      <h2 className="lb-eq-card-title">Bitácora de auditoría</h2>
      {ficha.bitacora.length === 0 ? (
        <p className="lb-eq-muted">No hay eventos registrados todavía para esta operación.</p>
      ) : (
        <ul className="lb-eq-timeline">
          {ficha.bitacora.map((evento) => (
            <li key={evento.id} className="lb-eq-timeline-item">
              <div>
                <strong>{etiquetaAccionBitacora(evento.action)}</strong>
                <div className="lb-eq-muted">{evento.actorEmail ?? "Sistema"}</div>
              </div>
              <span className="lb-eq-muted">{formatearFechaHora(evento.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <>
      <div className="lb-eq-pager">
        <span className="lb-eq-pager-info">
          {op.fondoNombre} · {ficha.navegacionFondo.posicion} de {ficha.navegacionFondo.total}
        </span>
        <div className="lb-eq-pager-links">
          {ficha.navegacionFondo.anteriorId ? (
            <Link
              href={`/equipo/operaciones/${encodeURIComponent(ficha.navegacionFondo.anteriorId)}`}
              className="lb-eq-step-nav-link"
            >
              ‹ Anterior
            </Link>
          ) : (
            <span
              className="lb-eq-step-nav-link lb-eq-step-nav-link--disabled"
              aria-disabled="true"
            >
              ‹ Anterior
            </span>
          )}
          {ficha.navegacionFondo.siguienteId ? (
            <Link
              href={`/equipo/operaciones/${encodeURIComponent(ficha.navegacionFondo.siguienteId)}`}
              className="lb-eq-step-nav-link"
            >
              Siguiente ›
            </Link>
          ) : (
            <span
              className="lb-eq-step-nav-link lb-eq-step-nav-link--disabled"
              aria-disabled="true"
            >
              Siguiente ›
            </span>
          )}
        </div>
      </div>

      <LbSectionHeader
        eyebrow={ETIQUETA_TIPO_OPERACION_ORG[op.tipo]}
        title={op.nombre}
        description={`${formatearMontoOriginacion(op.monto, op.moneda)}${op.originador ? ` · ${op.originador.razonSocial}` : ""}`}
        actions={
          <LbBadge variant={varianteBadgeEtapa(op.etapa)}>
            {ETIQUETA_ETAPA_OPERACION[op.etapa]}
          </LbBadge>
        }
      />

      {!puedeEditar ? (
        <LbAlert variant="info" title="Vista de solo lectura">
          Tu rol permite consultar el avance y descargar documentos de los fondos asignados, sin
          modificar la operación.
        </LbAlert>
      ) : null}

      {mensaje ? <LbAlert variant={mensaje.tipo}>{mensaje.texto}</LbAlert> : null}

      <ol className="lb-eq-stepper" aria-label="Etapas de la operación">
        {ETAPAS_OPERACION.map((etapa, idx) => {
          const completada = idx < etapaActualIdx;
          const actual = idx === etapaActualIdx;
          const clase = completada
            ? "lb-eq-step lb-eq-step--done"
            : actual
              ? "lb-eq-step lb-eq-step--current"
              : "lb-eq-step";

          return (
            <li key={etapa} className={clase} aria-current={actual ? "step" : undefined}>
              <span className="lb-eq-step-num">Paso {idx + 1}</span>
              <span className="lb-eq-step-label">{ETIQUETA_ETAPA_OPERACION[etapa]}</span>
            </li>
          );
        })}
      </ol>

      <LbTabs
        ariaLabel="Secciones de la operación"
        defaultTabId={tabInicial}
        items={[
          { id: "resumen", label: "Resumen", content: contenidoResumen },
          {
            id: "informacion",
            label: "Solicitud de información",
            content: contenidoSolicitud,
          },
          { id: "evaluacion", label: "Evaluación", content: contenidoEvaluacion },
          {
            id: "comite",
            label: "Comité",
            content: (
              <ComiteOperacionTab
                operacionId={op.id}
                onEtapaActualizada={() => {
                  setFicha((prev) => ({
                    ...prev,
                    operacion: { ...prev.operacion, etapa: "FORMALIZACION" },
                  }));
                  router.refresh();
                }}
              />
            ),
          },
          {
            id: "formalizacion",
            label: "Formalización",
            content: (
              <FormalizacionOperacionTab
                operacionId={op.id}
                onEtapaActualizada={() => {
                  setFicha((prev) => ({
                    ...prev,
                    operacion: {
                      ...prev.operacion,
                      etapa: "DESEMBOLSADO",
                      estado: "VIGENTE",
                      proximaAccion: "En supervisión",
                    },
                  }));
                  router.refresh();
                }}
              />
            ),
          },
          { id: "bitacora", label: "Bitácora", content: contenidoBitacora },
        ]}
      />
    </>
  );
}
