"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatearFechaHora, formatearMontoOriginacion } from "@/components/equipo";
import { LbAlert, LbBadge, LbButton, LbSectionHeader, type LbBadgeVariant } from "@/components/ui";
import {
  ETIQUETA_ESTADO_SESION,
  ETIQUETA_RESULTADO_ACTA,
  type ResultadoActaComiteCodigo,
} from "@/lib/comite";
import type { PanelSesionesComiteDTO, SesionComiteDTO } from "@/server/comite/types";
import "./comite.css";

export interface ComiteSesionesClientProps {
  panelInicial: PanelSesionesComiteDTO;
}

function varianteResultado(resultado: ResultadoActaComiteCodigo): LbBadgeVariant {
  if (resultado === "APROBADO") return "success";
  if (resultado === "APROBADO_CON_CONDICIONES") return "warning";
  return "danger";
}

function SesionCard({
  sesion,
  onActualizada,
}: {
  sesion: SesionComiteDTO;
  onActualizada: () => Promise<void>;
}) {
  const router = useRouter();
  const [expandirQuorum, setExpandirQuorum] = useState(false);
  const [presentes, setPresentes] = useState<string[]>(sesion.miembrosPresentesIds);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function alternar(miembroId: string) {
    setPresentes((prev) =>
      prev.includes(miembroId) ? prev.filter((id) => id !== miembroId) : [...prev, miembroId],
    );
  }

  async function confirmarQuorum() {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/comite/api/sesiones/${encodeURIComponent(sesion.id)}/quorum`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ miembrosPresentesIds: presentes }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "No se pudo confirmar el quórum.");
        return;
      }
      setExpandirQuorum(false);
      await onActualizada();
      router.refresh();
    } catch {
      setError("Error de conexión al confirmar el quórum.");
    } finally {
      setOcupado(false);
    }
  }

  const esCerrada = sesion.estado === "CERRADA";

  return (
    <article className="lb-cm-session-card">
      <div className="lb-cm-row-between">
        <p className={esCerrada ? "lb-cm-eyebrow" : "lb-cm-eyebrow lb-cm-eyebrow--accent"}>
          {esCerrada ? "Anterior" : "Próxima"} · {formatearFechaHora(sesion.fechaProgramada)}
        </p>
        <LbBadge variant={esCerrada ? "neutral" : sesion.quorumConfirmado ? "success" : "warning"}>
          {sesion.quorumConfirmado && !esCerrada
            ? "Quórum confirmado"
            : ETIQUETA_ESTADO_SESION[sesion.estado]}
        </LbBadge>
      </div>

      <div>
        <h3 className="lb-cm-session-title">{sesion.titulo}</h3>
        <span className="lb-eq-muted">
          {sesion.fondoNombre} ({sesion.fondoCodigo})
          {sesion.lugarOEnlace ? ` · ${sesion.lugarOEnlace}` : ""}
        </span>
      </div>

      <div className="lb-eq-muted">
        <strong>
          {sesion.operaciones.length}{" "}
          {sesion.operaciones.length === 1 ? "operación en agenda" : "operaciones en agenda"}
        </strong>{" "}
        · Quórum: {sesion.miembrosPresentesIds.length} de {sesion.totalMiembrosFondo} miembros
        confirmados (mínimo: {sesion.quorumRequerido})
      </div>

      <ul className="lb-cm-agenda-list">
        {sesion.operaciones.map((item) => (
          <li key={item.operacionId} className="lb-cm-list-row">
            <div className="lb-cm-list-head">
              <div className="lb-cm-list-main">
                <Link
                  href={`/equipo/operaciones/${encodeURIComponent(item.operacionId)}?tab=comite`}
                  className="lb-cm-link"
                >
                  {item.nombre} · {formatearMontoOriginacion(item.monto, item.moneda)} →
                </Link>
                <span className="lb-eq-muted">
                  {item.presentacionActualVersion
                    ? `Presentación v${item.presentacionActualVersion}`
                    : "Sin presentación"}
                  {" · "}
                  {item.votosEmitidos} {item.votosEmitidos === 1 ? "voto" : "votos"}
                </span>
              </div>
              {item.actaVigenteResultado ? (
                <LbBadge variant={varianteResultado(item.actaVigenteResultado)}>
                  {ETIQUETA_RESULTADO_ACTA[item.actaVigenteResultado]}
                </LbBadge>
              ) : item.comiteCerradaEn ? (
                <LbBadge variant="danger">Rechazado</LbBadge>
              ) : (
                <LbBadge variant="info">Por votar</LbBadge>
              )}
            </div>
            {item.actaVigenteCondiciones ? (
              <div className="lb-cm-condition-note">Condición: {item.actaVigenteCondiciones}</div>
            ) : null}
          </li>
        ))}
      </ul>

      {error ? <LbAlert variant="danger">{error}</LbAlert> : null}

      {!esCerrada && !sesion.quorumConfirmado && sesion.puedeGestionar ? (
        <div className="lb-cm-stack">
          {!expandirQuorum ? (
            <div>
              <LbButton variant="secondary" size="sm" onClick={() => setExpandirQuorum(true)}>
                Confirmar quórum
              </LbButton>
            </div>
          ) : (
            <div className="lb-cm-quorum-box">
              <span className="lb-eq-muted">
                Selecciona al menos {sesion.quorumRequerido} miembros del comité presentes:
              </span>
              <div className="lb-cm-check-group">
                {sesion.miembrosFondo.map((miembro) => (
                  <label key={miembro.id} className="lb-cm-check-row">
                    <input
                      type="checkbox"
                      className="lb-cm-checkbox"
                      checked={presentes.includes(miembro.id)}
                      onChange={() => alternar(miembro.id)}
                    />
                    <span>
                      <strong>{miembro.nombre}</strong>
                      <span className="lb-eq-muted"> · {miembro.email}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="lb-cm-actions">
                <LbButton
                  variant="primary"
                  size="sm"
                  disabled={ocupado}
                  onClick={() => void confirmarQuorum()}
                >
                  {ocupado ? "Confirmando..." : "Guardar quórum"}
                </LbButton>
                <LbButton variant="ghost" size="sm" onClick={() => setExpandirQuorum(false)}>
                  Cancelar
                </LbButton>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Vista principal de "Sesiones de comité": próximas sesiones con agenda y quórum,
 * programación de nuevas sesiones (solo operaciones con presentación) y sesiones anteriores.
 */
export function ComiteSesionesClient({ panelInicial }: ComiteSesionesClientProps) {
  const router = useRouter();
  const [panel, setPanel] = useState<PanelSesionesComiteDTO>(panelInicial);
  const [mostrandoFormulario, setMostrandoFormulario] = useState(false);
  const [mensaje, setMensaje] = useState<{
    tipo: "success" | "danger" | "info";
    texto: string;
  } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Estado formulario crear sesión
  const [fondoId, setFondoId] = useState(
    panelInicial.fondoFiltroId ?? panelInicial.fondos[0]?.id ?? "",
  );
  const [titulo, setTitulo] = useState("");
  const [fechaProgramada, setFechaProgramada] = useState("2026-12-22T09:00");
  const [lugarOEnlace, setLugarOEnlace] = useState("");
  const [operacionesSeleccionadas, setOperacionesSeleccionadas] = useState<string[]>([]);

  async function recargarPanel(filtroFondo?: string | null) {
    const query = filtroFondo ? `?fondo=${encodeURIComponent(filtroFondo)}` : "";
    const res = await fetch(`/equipo/comite/api/sesiones${query}`, { cache: "no-store" });
    if (!res.ok) {
      return;
    }
    const data = (await res.json()) as PanelSesionesComiteDTO;
    setPanel(data);
  }

  const operacionesDelFondo = panel.operacionesElegibles.filter((o) => o.fondoId === fondoId);
  const miembrosDelFondo = panel.miembrosPorFondo[fondoId] ?? [];

  function alternarOperacion(opId: string) {
    setOperacionesSeleccionadas((prev) =>
      prev.includes(opId) ? prev.filter((id) => id !== opId) : [...prev, opId],
    );
  }

  async function crearSesion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje(null);
    if (!fondoId) {
      setMensaje({ tipo: "danger", texto: "Selecciona un fondo para programar la sesión." });
      return;
    }
    if (operacionesSeleccionadas.length === 0) {
      setMensaje({
        tipo: "danger",
        texto: "Selecciona al menos una operación con presentación vigente para la agenda.",
      });
      return;
    }

    setOcupado(true);
    try {
      const fechaIso = new Date(`${fechaProgramada}-05:00`);
      const res = await fetch("/equipo/comite/api/sesiones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoId,
          titulo,
          fechaProgramada: Number.isNaN(fechaIso.getTime())
            ? fechaProgramada
            : fechaIso.toISOString(),
          lugarOEnlace: lugarOEnlace || null,
          operacionesIds: operacionesSeleccionadas,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo programar la sesión de comité.",
        });
        return;
      }
      setTitulo("");
      setLugarOEnlace("");
      setOperacionesSeleccionadas([]);
      setMostrandoFormulario(false);
      setMensaje({
        tipo: "success",
        texto: "Sesión de comité programada correctamente.",
      });
      await recargarPanel(panel.fondoFiltroId);
      router.refresh();
    } catch {
      setMensaje({ tipo: "danger", texto: "Error de conexión al crear la sesión." });
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarFiltroFondo(nuevoFondoId: string) {
    const valor = nuevoFondoId || null;
    await recargarPanel(valor);
    if (valor) {
      setFondoId(valor);
    }
    const url = valor ? `/equipo/comite?fondo=${encodeURIComponent(valor)}` : "/equipo/comite";
    router.replace(url);
  }

  return (
    <div className="lb-cm-stack">
      <LbSectionHeader
        eyebrow="Comité de inversiones"
        title="Sesiones de comité"
        description="Agenda de sesiones por fondo, confirmación de quórum y acceso a la votación sobre la presentación vigente de cada operación."
        actions={
          panel.puedeCrearSesion ? (
            <LbButton variant="accent" onClick={() => setMostrandoFormulario((prev) => !prev)}>
              {mostrandoFormulario ? "Cerrar formulario" : "Programar sesión"}
            </LbButton>
          ) : undefined
        }
      />

      {mensaje ? <LbAlert variant={mensaje.tipo}>{mensaje.texto}</LbAlert> : null}

      <div className="lb-eq-card">
        <div className="lb-cm-row-between">
          <label htmlFor="comite-filtro-fondo" className="lb-cm-label lb-cm-filter-label">
            Filtrar por fondo
            <select
              id="comite-filtro-fondo"
              className="lb-cm-select"
              value={panel.fondoFiltroId ?? ""}
              onChange={(e) => void cambiarFiltroFondo(e.target.value)}
            >
              <option value="">Todos mis fondos asignados</option>
              {panel.fondos.map((fondo) => (
                <option key={fondo.id} value={fondo.id}>
                  {fondo.nombre} ({fondo.codigo})
                </option>
              ))}
            </select>
          </label>
          <div className="lb-cm-kpi-inline">
            <span>Próximas / en curso: {panel.proximas.length}</span>
            <span>Anteriores: {panel.anteriores.length}</span>
          </div>
        </div>
      </div>

      {mostrandoFormulario && panel.puedeCrearSesion ? (
        <section className="lb-eq-card" aria-label="Programar nueva sesión de comité">
          <h2 className="lb-eq-card-title">Nueva sesión de comité</h2>
          <form className="lb-cm-form-grid" onSubmit={crearSesion}>
            <label htmlFor="ses-fondo" className="lb-cm-label">
              Fondo
              <select
                id="ses-fondo"
                className="lb-cm-select"
                value={fondoId}
                onChange={(e) => {
                  setFondoId(e.target.value);
                  setOperacionesSeleccionadas([]);
                }}
              >
                {panel.fondos.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nombre} ({f.codigo})
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="ses-fecha" className="lb-cm-label">
              Fecha y hora (hora de Lima)
              <input
                id="ses-fecha"
                type="datetime-local"
                className="lb-cm-input"
                value={fechaProgramada}
                onChange={(e) => setFechaProgramada(e.target.value)}
                required
              />
            </label>

            <label htmlFor="ses-titulo" className="lb-cm-label">
              Título de la sesión
              <input
                id="ses-titulo"
                type="text"
                className="lb-cm-input"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej.: Comité ordinario · Diciembre 2026"
                required
              />
            </label>

            <label htmlFor="ses-lugar" className="lb-cm-label">
              Lugar o enlace (opcional)
              <input
                id="ses-lugar"
                type="text"
                className="lb-cm-input"
                value={lugarOEnlace}
                onChange={(e) => setLugarOEnlace(e.target.value)}
                placeholder="Ej.: Sala Lima o videollamada interna"
              />
            </label>

            <div className="lb-cm-span-2 lb-cm-stack">
              <div className="lb-cm-row-between">
                <span className="lb-cm-label" style={{ gap: 0 }}>
                  Operaciones en agenda (solo se admiten operaciones con presentación vigente)
                </span>
                <span className="lb-eq-muted">
                  Miembros Comité del fondo: {miembrosDelFondo.length}
                </span>
              </div>

              {miembrosDelFondo.length === 0 ? (
                <LbAlert variant="warning">
                  Este fondo no tiene miembros con rol Comité asignados. Asigna al menos uno en
                  Backoffice antes de convocar la sesión.
                </LbAlert>
              ) : null}

              {operacionesDelFondo.length === 0 ? (
                <p className="lb-eq-muted">
                  No hay operaciones abiertas en este fondo para incluir en agenda.
                </p>
              ) : (
                <div className="lb-cm-check-group">
                  {operacionesDelFondo.map((op) => {
                    const deshabilitada = !op.tienePresentacion;
                    return (
                      <label
                        key={op.id}
                        className={
                          deshabilitada
                            ? "lb-cm-check-row lb-cm-check-row--disabled"
                            : "lb-cm-check-row"
                        }
                      >
                        <input
                          type="checkbox"
                          className="lb-cm-checkbox"
                          disabled={deshabilitada}
                          checked={operacionesSeleccionadas.includes(op.id)}
                          onChange={() => alternarOperacion(op.id)}
                        />
                        <span>
                          <strong>{op.nombre}</strong> ·{" "}
                          {formatearMontoOriginacion(op.monto, op.moneda)}
                          <span className="lb-eq-muted">
                            {op.tienePresentacion
                              ? ` · Presentación v${op.presentacionVersion}`
                              : " · Sin presentación (no convocable)"}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lb-cm-span-2 lb-cm-actions">
              <LbButton type="submit" variant="primary" disabled={ocupado}>
                {ocupado ? "Programando..." : "Crear sesión"}
              </LbButton>
              <LbButton variant="ghost" onClick={() => setMostrandoFormulario(false)}>
                Cancelar
              </LbButton>
            </div>
          </form>
        </section>
      ) : null}

      <section className="lb-cm-stack" aria-label="Próximas sesiones de comité">
        <h2 className="lb-eq-card-title">Próximas y en curso</h2>
        {panel.proximas.length === 0 ? (
          <div className="lb-eq-card">
            <p className="lb-eq-muted">No hay sesiones de comité programadas en este momento.</p>
          </div>
        ) : (
          <div className="lb-cm-sessions-grid">
            {panel.proximas.map((sesion) => (
              <SesionCard
                key={sesion.id}
                sesion={sesion}
                onActualizada={() => recargarPanel(panel.fondoFiltroId)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="lb-cm-stack" aria-label="Sesiones anteriores de comité">
        <h2 className="lb-eq-card-title">Sesiones anteriores</h2>
        {panel.anteriores.length === 0 ? (
          <div className="lb-eq-card">
            <p className="lb-eq-muted">Aún no hay sesiones cerradas.</p>
          </div>
        ) : (
          <div className="lb-cm-sessions-grid">
            {panel.anteriores.map((sesion) => (
              <SesionCard
                key={sesion.id}
                sesion={sesion}
                onActualizada={() => recargarPanel(panel.fondoFiltroId)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
