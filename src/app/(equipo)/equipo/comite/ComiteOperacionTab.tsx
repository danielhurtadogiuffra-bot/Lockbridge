"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  formatearFechaCorta,
  formatearFechaHora,
  formatearMontoOriginacion,
  formatearTamanoArchivo,
} from "@/components/equipo";
import { LbAlert, LbBadge, LbButton, type LbBadgeVariant } from "@/components/ui";
import {
  ETIQUETA_DECISION_VOTO,
  ETIQUETA_ESTADO_SESION,
  ETIQUETA_RESULTADO_ACTA,
  type DecisionVotoComiteCodigo,
  type ResultadoActaComiteCodigo,
} from "@/lib/comite";
import type { VistaComiteOperacionDTO } from "@/server/comite/types";
import "./comite.css";

export interface ComiteOperacionTabProps {
  operacionId: string;
  onEtapaActualizada?: () => void;
}

function etiquetaFormatoArchivo(mimeType: string, nombreArchivo: string): string {
  const lower = nombreArchivo.toLowerCase();
  if (lower.endsWith(".pptx") || mimeType.includes("presentationml")) return "PPTX";
  if (lower.endsWith(".ppt") || mimeType.includes("ms-powerpoint")) return "PPT";
  if (lower.endsWith(".html") || mimeType.includes("text/html")) return "HTML";
  if (lower.endsWith(".pdf") || mimeType.includes("pdf")) return "PDF";
  return "Archivo";
}

function varianteResultadoActa(resultado: ResultadoActaComiteCodigo): LbBadgeVariant {
  if (resultado === "APROBADO") return "success";
  if (resultado === "APROBADO_CON_CONDICIONES") return "warning";
  return "danger";
}

function varianteDecisionVoto(decision: DecisionVotoComiteCodigo): LbBadgeVariant {
  if (decision === "APROBAR") return "success";
  if (decision === "APROBAR_CON_CONDICIONES") return "warning";
  return "danger";
}

/**
 * Pestaña "Comité" de la ficha de operación: presentación con versiones,
 * vinculación a sesión y quórum, votación por mayoría, acta y pase a formalización.
 */
export function ComiteOperacionTab({ operacionId, onEtapaActualizada }: ComiteOperacionTabProps) {
  const router = useRouter();
  const [vista, setVista] = useState<VistaComiteOperacionDTO | null>(null);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{
    tipo: "success" | "danger" | "warning" | "info";
    texto: string;
  } | null>(null);

  // Presentación
  const [archivoPres, setArchivoPres] = useState<File | null>(null);
  const [notasPres, setNotasPres] = useState("");
  const [inputKey, setInputKey] = useState(0);

  // Agenda y quórum
  const [sesionAgregarId, setSesionAgregarId] = useState("");
  const [presentesSeleccionados, setPresentesSeleccionados] = useState<string[]>([]);

  // Votación
  const [mostrandoCondicion, setMostrandoCondicion] = useState(false);
  const [textoCondicion, setTextoCondicion] = useState("");

  const cargarVista = useCallback(
    async (mostrarCargando = false) => {
      if (mostrarCargando) {
        setCargando(true);
      }
      try {
        const res = await fetch(
          `/equipo/comite/api/operaciones/${encodeURIComponent(operacionId)}`,
          {
            cache: "no-store",
          },
        );
        const data = await res.json();
        if (!res.ok) {
          setMensaje({
            tipo: "danger",
            texto: data?.error ?? "No se pudo cargar la información del comité.",
          });
          setVista(null);
          return;
        }
        const vistaRecibida = data as VistaComiteOperacionDTO;
        setVista(vistaRecibida);
        setPresentesSeleccionados(vistaRecibida.sesionActiva?.miembrosPresentesIds ?? []);
        setSesionAgregarId((actual) =>
          actual && vistaRecibida.sesionesDisponiblesFondo.some((s) => s.id === actual)
            ? actual
            : (vistaRecibida.sesionesDisponiblesFondo[0]?.id ?? ""),
        );
      } catch {
        setMensaje({
          tipo: "danger",
          texto: "Error de conexión al consultar el estado del comité.",
        });
      } finally {
        setCargando(false);
      }
    },
    [operacionId],
  );

  useEffect(() => {
    let vigente = true;
    fetch(`/equipo/comite/api/operaciones/${encodeURIComponent(operacionId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json();
        if (!vigente) {
          return;
        }
        if (!res.ok) {
          setMensaje({
            tipo: "danger",
            texto: data?.error ?? "No se pudo cargar la información del comité.",
          });
          setVista(null);
          return;
        }
        const vistaRecibida = data as VistaComiteOperacionDTO;
        setVista(vistaRecibida);
        setPresentesSeleccionados(vistaRecibida.sesionActiva?.miembrosPresentesIds ?? []);
        setSesionAgregarId(vistaRecibida.sesionesDisponiblesFondo[0]?.id ?? "");
      })
      .catch(() => {
        if (!vigente) {
          return;
        }
        setMensaje({
          tipo: "danger",
          texto: "Error de conexión al consultar el estado del comité.",
        });
      })
      .finally(() => {
        if (vigente) {
          setCargando(false);
        }
      });

    return () => {
      vigente = false;
    };
  }, [operacionId]);

  async function manejarSubirPresentacion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!archivoPres) {
      setMensaje({
        tipo: "danger",
        texto: "Selecciona un archivo PPTX, PPT, PDF o HTML antes de subir.",
      });
      return;
    }
    setMensaje(null);
    setOcupado(true);
    try {
      const fd = new FormData();
      fd.set("archivo", archivoPres);
      if (notasPres.trim()) {
        fd.set("notas", notasPres.trim());
      }
      const res = await fetch(
        `/equipo/comite/api/operaciones/${encodeURIComponent(operacionId)}/presentaciones`,
        { method: "POST", body: fd },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo subir la presentación.",
        });
        return;
      }
      const actualizada = data as VistaComiteOperacionDTO;
      const habiaVotos = (vista?.votos.length ?? 0) > 0;
      setVista(actualizada);
      setArchivoPres(null);
      setNotasPres("");
      setInputKey((k) => k + 1);
      setMostrandoCondicion(false);
      setTextoCondicion("");
      setMensaje({
        tipo: habiaVotos ? "warning" : "success",
        texto: habiaVotos
          ? `Se cargó la versión v${actualizada.presentacionActual?.version}. Los votos de la versión anterior se reiniciaron.`
          : `Presentación v${actualizada.presentacionActual?.version} cargada correctamente.`,
      });
      router.refresh();
    } catch {
      setMensaje({
        tipo: "danger",
        texto: "Error de conexión al subir la presentación.",
      });
    } finally {
      setOcupado(false);
    }
  }

  async function manejarAgregarASesion() {
    if (!sesionAgregarId) {
      return;
    }
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/comite/api/sesiones/${encodeURIComponent(sesionAgregarId)}/agenda`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ operacionId }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo agregar la operación a la sesión.",
        });
        return;
      }
      setMensaje({
        tipo: "success",
        texto: "Operación agregada a la agenda de la sesión.",
      });
      await cargarVista();
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al actualizar la agenda." });
    } finally {
      setOcupado(false);
    }
  }

  async function manejarConfirmarQuorum() {
    if (!vista?.sesionActiva) {
      return;
    }
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/comite/api/sesiones/${encodeURIComponent(vista.sesionActiva.id)}/quorum`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ miembrosPresentesIds: presentesSeleccionados }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo confirmar el quórum.",
        });
        return;
      }
      setMensaje({
        tipo: "success",
        texto: "Quórum confirmado. La votación quedó habilitada para el comité.",
      });
      await cargarVista();
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al confirmar el quórum." });
    } finally {
      setOcupado(false);
    }
  }

  async function manejarVoto(decision: DecisionVotoComiteCodigo) {
    if (!vista?.sesionActiva) {
      return;
    }
    if (decision === "APROBAR_CON_CONDICIONES" && textoCondicion.trim().length < 5) {
      setMensaje({
        tipo: "danger",
        texto: "Indica la condición requerida (mínimo 5 caracteres).",
      });
      return;
    }
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/comite/api/operaciones/${encodeURIComponent(operacionId)}/votos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sesionId: vista.sesionActiva.id,
            decision,
            condicion: decision === "APROBAR_CON_CONDICIONES" ? textoCondicion.trim() : null,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({ tipo: "danger", texto: data?.error ?? "No se pudo registrar el voto." });
        return;
      }
      const actualizada = data as VistaComiteOperacionDTO;
      setVista(actualizada);
      setMostrandoCondicion(false);
      setTextoCondicion("");
      if (actualizada.actaVigente) {
        setMensaje({
          tipo: actualizada.actaVigente.resultado === "RECHAZADO" ? "danger" : "success",
          texto: `Voto registrado. Resultado por mayoría: ${ETIQUETA_RESULTADO_ACTA[actualizada.actaVigente.resultado]}. Acta ${actualizada.actaVigente.codigoActa} generada con la presentación v${actualizada.actaVigente.presentacionVersion}.`,
        });
      } else {
        setMensaje({
          tipo: "success",
          texto: `Tu voto (${ETIQUETA_DECISION_VOTO[decision]}) quedó registrado.`,
        });
      }
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al registrar el voto." });
    } finally {
      setOcupado(false);
    }
  }

  async function manejarPasarAFormalizacion() {
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/comite/api/operaciones/${encodeURIComponent(operacionId)}/pasar-formalizacion`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo pasar la operación a formalización.",
        });
        return;
      }
      setVista(data as VistaComiteOperacionDTO);
      setMensaje({
        tipo: "success",
        texto: "Operación aprobada trasladada a la etapa Formalización.",
      });
      onEtapaActualizada?.();
      router.refresh();
    } catch {
      setMensaje({
        tipo: "danger",
        texto: "Error de conexión al avanzar la operación.",
      });
    } finally {
      setOcupado(false);
    }
  }

  function alternarPresente(miembroId: string) {
    setPresentesSeleccionados((prev) =>
      prev.includes(miembroId) ? prev.filter((id) => id !== miembroId) : [...prev, miembroId],
    );
  }

  if (cargando) {
    return (
      <div className="lb-eq-card">
        <p className="lb-eq-muted">Cargando información de comité...</p>
      </div>
    );
  }

  if (!vista) {
    return (
      <div className="lb-eq-card">
        {mensaje ? <LbAlert variant={mensaje.tipo}>{mensaje.texto}</LbAlert> : null}
        <div>
          <LbButton variant="secondary" onClick={() => void cargarVista()}>
            Reintentar
          </LbButton>
        </div>
      </div>
    );
  }

  if (!vista.operacion.fondoId) {
    return (
      <div className="lb-eq-card">
        <LbAlert variant="warning" title="Asigna un fondo destino antes de pasar a comité">
          El comité de inversiones opera por fondo. Asigna un fondo en la pestaña Resumen para subir
          la presentación, programar sesión y habilitar la votación.
        </LbAlert>
      </div>
    );
  }

  const enFormalizacionODesembolsado =
    vista.operacion.etapa === "FORMALIZACION" || vista.operacion.etapa === "DESEMBOLSADO";
  const puedeSubirPresentacion =
    vista.permisos.puedeGestionar && !vista.estaCerradaRechazada && !enFormalizacionODesembolsado;
  const puedeEmitirVoto =
    vista.permisos.puedeVotar &&
    !vista.estaCerradaRechazada &&
    !enFormalizacionODesembolsado &&
    vista.presentacionActual !== null &&
    Boolean(vista.sesionActiva?.quorumConfirmado) &&
    !vista.actaVigente;

  const votosPorMiembro = new Map(vista.votos.map((v) => [v.usuarioId, v]));

  return (
    <div className="lb-cm-stack">
      {mensaje ? <LbAlert variant={mensaje.tipo}>{mensaje.texto}</LbAlert> : null}

      {vista.estaCerradaRechazada ? (
        <LbAlert variant="danger" title="Operación cerrada · rechazada por el comité">
          El comité rechazó la operación el{" "}
          {vista.operacion.comiteCerradaEn
            ? formatearFechaHora(vista.operacion.comiteCerradaEn)
            : "—"}
          . No admite nuevas versiones, votaciones ni pase a formalización.
        </LbAlert>
      ) : null}

      <div className="lb-cm-grid">
        {/* Columna izquierda: Presentación a comité con versiones */}
        <section className="lb-eq-card" aria-label="Presentación a comité">
          <div className="lb-cm-stack">
            <p className="lb-cm-eyebrow">
              {vista.sesionActiva
                ? `Sesión de comité · ${formatearFechaCorta(vista.sesionActiva.fechaProgramada)}`
                : "Presentación a comité"}
            </p>
            <div>
              <h2 className="lb-eq-card-title">Presentación a comité · {vista.operacion.nombre}</h2>
              <p className="lb-eq-card-sub">
                El comité evalúa y aprueba la presentación (no la ficha). Incluye estructura,
                garantías, evaluación financiera y riesgos. Formatos admitidos: PPTX, PPT, PDF o
                HTML.
              </p>
            </div>

            {vista.presentacionActual ? (
              <div className="lb-cm-stack">
                <div className="lb-cm-deck-cover">
                  <div>
                    <h3 className="lb-cm-deck-title">{vista.operacion.nombre}</h3>
                    <p className="lb-cm-deck-meta">
                      Comité de inversiones · {vista.operacion.fondoNombre} ·{" "}
                      {formatearMontoOriginacion(vista.operacion.monto, vista.operacion.moneda)}
                    </p>
                  </div>
                  <div className="lb-cm-deck-foot">
                    <span>
                      v{vista.presentacionActual.version} ·{" "}
                      {vista.presentacionActual.documento.nombreArchivo}
                    </span>
                    <LbBadge variant="info">
                      {etiquetaFormatoArchivo(
                        vista.presentacionActual.documento.mimeType,
                        vista.presentacionActual.documento.nombreArchivo,
                      )}
                    </LbBadge>
                  </div>
                </div>

                <div className="lb-cm-actions">
                  <a
                    href={`/equipo/comite/api/documentos/${encodeURIComponent(vista.presentacionActual.documentoId)}/descargar`}
                    className="lb-btn lb-btn--secondary lb-btn--sm"
                  >
                    Descargar presentación (v{vista.presentacionActual.version})
                  </a>
                  <span className="lb-eq-muted">
                    {formatearTamanoArchivo(vista.presentacionActual.documento.tamanoBytes)} ·{" "}
                    <span className="lb-cm-mono">
                      SHA-256: {vista.presentacionActual.documento.hashSha256.slice(0, 12)}…
                    </span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="lb-cm-dropzone">
                <p className="lb-cm-dropzone-title">Aún no hay presentación a comité</p>
                <p className="lb-eq-muted">
                  Sube la presentación en formato PPTX, PPT, PDF o HTML.
                </p>
                <LbAlert variant="danger">
                  Sin presentación no se puede convocar la votación.
                </LbAlert>
              </div>
            )}

            {puedeSubirPresentacion ? (
              <form className="lb-cm-upload-form" onSubmit={manejarSubirPresentacion}>
                <label htmlFor={`comite-archivo-${operacionId}`} className="lb-cm-label">
                  {vista.presentacionActual
                    ? "Subir nueva versión (reinicia los votos)"
                    : "Subir presentación a comité"}
                  <input
                    key={inputKey}
                    id={`comite-archivo-${operacionId}`}
                    type="file"
                    accept=".pptx,.ppt,.pdf,.html"
                    className="lb-cm-file-input"
                    onChange={(e) => setArchivoPres(e.target.files?.[0] ?? null)}
                    disabled={ocupado}
                  />
                </label>
                <label htmlFor={`comite-notas-${operacionId}`} className="lb-cm-label">
                  Notas de la versión (opcional)
                  <input
                    id={`comite-notas-${operacionId}`}
                    type="text"
                    className="lb-cm-input"
                    value={notasPres}
                    onChange={(e) => setNotasPres(e.target.value)}
                    placeholder="Ej.: Ajuste en tasación o cronograma de amortización"
                    disabled={ocupado}
                  />
                </label>
                {vista.presentacionActual ? (
                  <p className="lb-eq-muted">
                    Si subes una nueva versión, los votos emitidos sobre v
                    {vista.presentacionActual.version} se reiniciarán y el comité deberá votar la
                    nueva versión.
                  </p>
                ) : null}
                <div>
                  <LbButton type="submit" variant="primary" size="sm" disabled={ocupado}>
                    {ocupado
                      ? "Subiendo..."
                      : vista.presentacionActual
                        ? "Subir nueva versión"
                        : "Subir presentación"}
                  </LbButton>
                </div>
              </form>
            ) : null}

            {vista.presentaciones.length > 0 ? (
              <div>
                <h3 className="lb-eq-block-title">Versiones</h3>
                <ul className="lb-cm-version-list">
                  {vista.presentaciones.map((pres) => (
                    <li key={pres.id} className="lb-cm-list-row">
                      <div className="lb-cm-list-head">
                        <div className="lb-cm-list-main">
                          <span className="lb-cm-file-name">
                            v{pres.version} · {pres.documento.nombreArchivo}
                          </span>
                          <span className="lb-eq-muted">
                            {formatearFechaHora(pres.createdAt)} · {pres.subidoPorCorreo}
                            {pres.notas ? ` · ${pres.notas}` : ""}
                          </span>
                        </div>
                        <div className="lb-cm-actions">
                          <LbBadge variant={pres.esActual ? "success" : "neutral"}>
                            {pres.esActual ? "Vigente" : "Reemplazada"}
                          </LbBadge>
                          <a
                            href={`/equipo/comite/api/documentos/${encodeURIComponent(pres.documentoId)}/descargar`}
                            className="lb-cm-link"
                          >
                            Descargar
                          </a>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="lb-cm-anexos">
              <strong>Anexos de evaluación:</strong>{" "}
              {vista.anexosEvaluacion.length === 0 ? (
                <span className="lb-eq-muted">Aún sin archivos en la pestaña Evaluación.</span>
              ) : (
                vista.anexosEvaluacion.map((anexo, idx) => (
                  <span key={anexo.id}>
                    {idx > 0 ? " · " : ""}
                    <a
                      href={`/equipo/api/documentos/${encodeURIComponent(anexo.documentoId)}/descargar`}
                      className="lb-cm-link"
                    >
                      {anexo.categoria} ({anexo.nombreArchivo})
                    </a>
                  </span>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Columna derecha: Sesión, quórum, votación y acta */}
        <section className="lb-eq-card" aria-label="Sesión y votación del comité">
          <div className="lb-cm-stack">
            <div className="lb-cm-row-between">
              <div>
                <h2 className="lb-eq-card-title">
                  Votación · {vista.conteoVotacion.votosEmitidos} de{" "}
                  {vista.conteoVotacion.totalMiembros} votos
                </h2>
                <p className="lb-eq-card-sub">
                  {vista.presentacionActual
                    ? `Se vota la presentación v${vista.presentacionActual.version}. Mayoría requerida: ${vista.conteoVotacion.umbralMayoria}.`
                    : "Se requiere una presentación vigente antes de convocar la votación."}
                </p>
              </div>
              <Link href="/equipo/comite" className="lb-cm-link">
                Ver sesiones
              </Link>
            </div>

            {/* Estado de la sesión y quórum */}
            {vista.sesionActiva ? (
              <div className="lb-cm-quorum-box">
                <div className="lb-cm-row-between">
                  <div>
                    <strong>{vista.sesionActiva.titulo}</strong>
                    <div className="lb-eq-muted">
                      {formatearFechaHora(vista.sesionActiva.fechaProgramada)}
                      {vista.sesionActiva.lugarOEnlace
                        ? ` · ${vista.sesionActiva.lugarOEnlace}`
                        : ""}
                    </div>
                  </div>
                  <LbBadge variant={vista.sesionActiva.quorumConfirmado ? "success" : "warning"}>
                    {vista.sesionActiva.quorumConfirmado
                      ? "Quórum confirmado"
                      : ETIQUETA_ESTADO_SESION[vista.sesionActiva.estado]}
                  </LbBadge>
                </div>

                <div className="lb-eq-muted">
                  Quórum: {vista.sesionActiva.miembrosPresentesIds.length} de{" "}
                  {vista.sesionActiva.totalMiembrosFondo} miembros (mínimo requerido:{" "}
                  {vista.sesionActiva.quorumRequerido}).
                </div>

                {!vista.sesionActiva.quorumConfirmado &&
                vista.permisos.puedeGestionar &&
                !vista.estaCerradaRechazada ? (
                  <div className="lb-cm-stack">
                    <span className="lb-eq-muted">
                      Marca los miembros asistentes para confirmar el quórum y habilitar los votos:
                    </span>
                    <div className="lb-cm-check-group">
                      {vista.miembrosComite.map((miembro) => (
                        <label key={miembro.id} className="lb-cm-check-row">
                          <input
                            type="checkbox"
                            className="lb-cm-checkbox"
                            checked={presentesSeleccionados.includes(miembro.id)}
                            onChange={() => alternarPresente(miembro.id)}
                          />
                          <span>
                            <strong>{miembro.nombre}</strong>
                            <span className="lb-eq-muted"> · {miembro.email}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <div>
                      <LbButton
                        variant="secondary"
                        size="sm"
                        disabled={ocupado}
                        onClick={() => void manejarConfirmarQuorum()}
                      >
                        Confirmar quórum
                      </LbButton>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="lb-cm-quorum-box">
                <span className="lb-eq-muted">
                  {vista.presentacionActual
                    ? "Esta operación aún no está incluida en la agenda de una sesión de comité."
                    : "Sube la presentación a comité para poder incluir esta operación en una sesión."}
                </span>
                {vista.permisos.puedeGestionar &&
                vista.presentacionActual &&
                !vista.estaCerradaRechazada &&
                !enFormalizacionODesembolsado ? (
                  <div className="lb-cm-stack">
                    {vista.sesionesDisponiblesFondo.length > 0 ? (
                      <div className="lb-cm-actions">
                        <select
                          aria-label="Sesión de comité disponible"
                          className="lb-cm-select"
                          value={sesionAgregarId}
                          onChange={(e) => setSesionAgregarId(e.target.value)}
                        >
                          {vista.sesionesDisponiblesFondo.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.titulo} ({formatearFechaCorta(s.fechaProgramada)})
                            </option>
                          ))}
                        </select>
                        <LbButton
                          variant="secondary"
                          size="sm"
                          disabled={ocupado || !sesionAgregarId}
                          onClick={() => void manejarAgregarASesion()}
                        >
                          Agregar a agenda
                        </LbButton>
                      </div>
                    ) : null}
                    <div>
                      <LbButton
                        href={`/equipo/comite?fondo=${encodeURIComponent(vista.operacion.fondoId)}`}
                        variant="secondary"
                        size="sm"
                      >
                        Programar sesión de comité
                      </LbButton>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {/* Miembros y estado de voto */}
            <div>
              <h3 className="lb-eq-block-title">Miembros del comité asignados al fondo</h3>
              {vista.miembrosComite.length === 0 ? (
                <p className="lb-eq-muted">
                  No hay miembros con rol Comité asignados a este fondo todavía.
                </p>
              ) : (
                <ul className="lb-cm-member-list">
                  {vista.miembrosComite.map((miembro) => {
                    const voto = votosPorMiembro.get(miembro.id);
                    return (
                      <li key={miembro.id} className="lb-cm-list-row">
                        <div className="lb-cm-list-head">
                          <div className="lb-cm-list-main">
                            <span className="lb-cm-file-name">{miembro.nombre}</span>
                            <span className="lb-eq-muted">{miembro.email}</span>
                          </div>
                          <LbBadge variant={voto ? varianteDecisionVoto(voto.decision) : "neutral"}>
                            {voto ? ETIQUETA_DECISION_VOTO[voto.decision] : "Pendiente"}
                          </LbBadge>
                        </div>
                        {voto?.condicion ? (
                          <div className="lb-cm-condition-note">Condición: {voto.condicion}</div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Controles de votación */}
            {!vista.estaCerradaRechazada && !enFormalizacionODesembolsado && !vista.actaVigente ? (
              <div className="lb-cm-stack">
                {vista.conteoVotacion.resultado === "EMPATE" ? (
                  <LbAlert variant="warning" title="Empate en la votación">
                    No se alcanzó mayoría. Un miembro puede actualizar su voto o el equipo puede
                    subir una nueva versión de la presentación.
                  </LbAlert>
                ) : null}

                {!vista.permisos.puedeVotar ? (
                  <LbAlert variant="info">
                    Solo los miembros con rol Comité asignados a este fondo pueden votar.
                  </LbAlert>
                ) : !vista.presentacionActual ? (
                  <LbAlert variant="warning">
                    Sin presentación vigente no se puede convocar la votación.
                  </LbAlert>
                ) : !vista.sesionActiva?.quorumConfirmado ? (
                  <LbAlert variant="warning">
                    La votación se habilitará cuando se confirme el quórum de la sesión.
                  </LbAlert>
                ) : (
                  <>
                    <div className="lb-cm-actions">
                      <LbButton
                        variant="primary"
                        disabled={!puedeEmitirVoto || ocupado}
                        onClick={() => void manejarVoto("APROBAR")}
                      >
                        Aprobar
                      </LbButton>
                      <LbButton
                        variant="secondary"
                        disabled={!puedeEmitirVoto || ocupado}
                        onClick={() => setMostrandoCondicion((prev) => !prev)}
                      >
                        Aprobar con condiciones
                      </LbButton>
                      <button
                        type="button"
                        className="lb-cm-btn-danger"
                        disabled={!puedeEmitirVoto || ocupado}
                        onClick={() => void manejarVoto("RECHAZAR")}
                      >
                        Rechazar
                      </button>
                    </div>

                    {mostrandoCondicion ? (
                      <div className="lb-cm-upload-form">
                        <label htmlFor={`comite-condicion-${operacionId}`} className="lb-cm-label">
                          Condición obligatoria para la aprobación
                          <textarea
                            id={`comite-condicion-${operacionId}`}
                            className="lb-cm-textarea"
                            value={textoCondicion}
                            onChange={(e) => setTextoCondicion(e.target.value)}
                            placeholder="Ej.: Tasación actualizada antes del desembolso."
                          />
                        </label>
                        <div className="lb-cm-actions">
                          <LbButton
                            variant="primary"
                            size="sm"
                            disabled={ocupado}
                            onClick={() => void manejarVoto("APROBAR_CON_CONDICIONES")}
                          >
                            Confirmar aprobación con condiciones
                          </LbButton>
                          <LbButton
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setMostrandoCondicion(false);
                              setTextoCondicion("");
                            }}
                          >
                            Cancelar
                          </LbButton>
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}

            {/* Acta vigente */}
            {vista.actaVigente ? (
              <div
                className={
                  vista.actaVigente.resultado === "RECHAZADO"
                    ? "lb-cm-acta-box lb-cm-acta-box--rechazado"
                    : vista.actaVigente.resultado === "APROBADO_CON_CONDICIONES"
                      ? "lb-cm-acta-box lb-cm-acta-box--condiciones"
                      : "lb-cm-acta-box"
                }
              >
                <div className="lb-cm-row-between">
                  <h3 className="lb-cm-acta-title">
                    {ETIQUETA_RESULTADO_ACTA[vista.actaVigente.resultado]} por mayoría
                  </h3>
                  <LbBadge variant={varianteResultadoActa(vista.actaVigente.resultado)}>
                    {vista.actaVigente.codigoActa}
                  </LbBadge>
                </div>

                <p className="lb-cm-acta-text">
                  Acta generada el {formatearFechaHora(vista.actaVigente.emitidaEn)} con la
                  presentación <strong>v{vista.actaVigente.presentacionVersion}</strong> adjunta (
                  {vista.actaVigente.documentoNombreArchivo}).
                </p>

                <div className="lb-cm-kpi-inline">
                  <span>Aprueba: {vista.actaVigente.votosAprobar}</span>
                  <span>Con condiciones: {vista.actaVigente.votosCondiciones}</span>
                  <span>Rechaza: {vista.actaVigente.votosRechazar}</span>
                  <span>Total: {vista.actaVigente.totalMiembros}</span>
                </div>

                {vista.actaVigente.condiciones ? (
                  <p className="lb-cm-acta-text">
                    <strong>Condiciones registradas:</strong>
                    {"\n"}
                    {vista.actaVigente.condiciones}
                  </p>
                ) : null}

                <div className="lb-cm-actions">
                  <a
                    href={`/equipo/comite/api/actas/${encodeURIComponent(vista.actaVigente.id)}/descargar`}
                    className="lb-btn lb-btn--secondary lb-btn--sm"
                  >
                    Descargar acta
                  </a>
                  <a
                    href={`/equipo/comite/api/documentos/${encodeURIComponent(vista.actaVigente.documentoId)}/descargar`}
                    className="lb-btn lb-btn--secondary lb-btn--sm"
                  >
                    Descargar presentación votada (v{vista.actaVigente.presentacionVersion})
                  </a>

                  {vista.permisos.puedePasarAFormalizacion ? (
                    <LbButton
                      variant="accent"
                      size="sm"
                      disabled={ocupado}
                      onClick={() => void manejarPasarAFormalizacion()}
                    >
                      Pasar a formalización
                    </LbButton>
                  ) : enFormalizacionODesembolsado ? (
                    <LbBadge variant="success">
                      {vista.operacion.etapa === "DESEMBOLSADO"
                        ? "Desembolsado"
                        : "En formalización"}
                    </LbBadge>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Actas históricas */}
            {vista.actas.some((a) => !a.esVigente) ? (
              <div>
                <h3 className="lb-eq-block-title">Actas anteriores</h3>
                <ul className="lb-cm-version-list">
                  {vista.actas
                    .filter((a) => !a.esVigente)
                    .map((acta) => (
                      <li key={acta.id} className="lb-cm-list-row">
                        <div className="lb-cm-list-head">
                          <div className="lb-cm-list-main">
                            <span className="lb-cm-file-name">
                              {acta.codigoActa} · v{acta.presentacionVersion} (
                              {ETIQUETA_RESULTADO_ACTA[acta.resultado]})
                            </span>
                            <span className="lb-eq-muted">
                              {formatearFechaHora(acta.emitidaEn)} · Reemplazada por nueva versión
                            </span>
                          </div>
                          <a
                            href={`/equipo/comite/api/actas/${encodeURIComponent(acta.id)}/descargar`}
                            className="lb-cm-link"
                          >
                            Descargar
                          </a>
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
