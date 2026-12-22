"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import {
  LbAlert,
  LbBadge,
  type LbBadgeVariant,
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
import { ETIQUETA_ROL, ROLES_USUARIO, type RolUsuario } from "@/lib/acceso";
import type {
  EstadoInvitacion,
  InvitarUsuarioResultado,
  PanelUsuariosRespuesta,
  UsuarioPanelItem,
} from "@/server/usuarios/types";

interface UsuariosClientProps {
  datosIniciales: PanelUsuariosRespuesta;
}

function formatearFechaHora(iso: string): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(iso))
    .replace(/\./g, "");
}

function varianteRol(rol: RolUsuario): LbBadgeVariant {
  switch (rol) {
    case "ADMIN":
      return "success";
    case "BACKOFFICE":
      return "info";
    case "INVERSIONES":
    case "COMITE":
      return "warning";
    case "INVERSIONISTA":
    case "EMPRESA":
      return "neutral";
  }
}

function varianteEstadoInvitacion(estado: EstadoInvitacion): LbBadgeVariant {
  switch (estado) {
    case "PENDIENTE":
      return "info";
    case "ACTIVADA":
      return "success";
    case "VENCIDA":
      return "warning";
    case "REVOCADA":
      return "danger";
  }
}

function etiquetaEstadoInvitacion(estado: EstadoInvitacion): string {
  switch (estado) {
    case "PENDIENTE":
      return "Pendiente";
    case "ACTIVADA":
      return "Activada";
    case "VENCIDA":
      return "Vencida";
    case "REVOCADA":
      return "Revocada";
  }
}

function etiquetaSeguridad(usuario: UsuarioPanelItem): { texto: string; variante: LbBadgeVariant } {
  if (usuario.requiereCambioClave) {
    return { texto: "Cambio de clave pendiente", variante: "warning" };
  }
  if (usuario.rol === "INVERSIONISTA" || usuario.rol === "EMPRESA") {
    return { texto: "Acceso estándar", variante: "neutral" };
  }
  if (usuario.twoFactorEnabled) {
    return { texto: "2FA activo", variante: "success" };
  }
  return { texto: "Sin verificación en dos pasos", variante: "neutral" };
}

export function UsuariosClient({ datosIniciales }: UsuariosClientProps) {
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<RolUsuario>("INVERSIONISTA");
  const [fondosIds, setFondosIds] = useState<string[]>([]);
  const [participeId, setParticipeId] = useState("");
  const [originadorId, setOriginadorId] = useState("");
  const [enviandoInvitacion, setEnviandoInvitacion] = useState(false);
  const [errorInvitacion, setErrorInvitacion] = useState<string | null>(null);
  const [mensajeGlobal, setMensajeGlobal] = useState<string | null>(null);
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null);
  const [enlaceGenerado, setEnlaceGenerado] = useState<InvitarUsuarioResultado | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [guardandoUsuarioId, setGuardandoUsuarioId] = useState<string | null>(null);
  const [revocandoId, setRevocandoId] = useState<string | null>(null);
  const [seleccionParticipePorUsuario, setSeleccionParticipePorUsuario] = useState<
    Record<string, string>
  >({});

  const participesDisponiblesParaInvitar = useMemo(
    () => datosIniciales.participes.filter((item) => !item.usuarioId),
    [datosIniciales.participes],
  );

  const resumenPendientes = useMemo(
    () => datosIniciales.invitaciones.filter((inv) => inv.estado === "PENDIENTE").length,
    [datosIniciales.invitaciones],
  );

  const inversionistasSinVinculo = useMemo(
    () =>
      datosIniciales.usuarios.filter(
        (usuario) => usuario.rol === "INVERSIONISTA" && !usuario.participe,
      ).length,
    [datosIniciales.usuarios],
  );

  function alternarFondo(fondoId: string) {
    setFondosIds((anterior) =>
      anterior.includes(fondoId) ? anterior.filter((id) => id !== fondoId) : [...anterior, fondoId],
    );
  }

  async function manejarInvitacion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorInvitacion(null);
    setErrorGlobal(null);
    setMensajeGlobal(null);
    setCopiado(false);

    if (rol === "EMPRESA" && !originadorId) {
      setErrorInvitacion("Selecciona el originador al que pertenecerá este usuario.");
      return;
    }

    setEnviandoInvitacion(true);
    try {
      const respuesta = await fetch("/backoffice/usuarios/api/invitar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre,
          email,
          rol,
          fondosIds: rol === "INVERSIONISTA" || rol === "EMPRESA" ? [] : fondosIds,
          participeId: rol === "INVERSIONISTA" && participeId ? participeId : null,
          originadorId: rol === "EMPRESA" && originadorId ? originadorId : null,
        }),
      });

      const payload = (await respuesta.json()) as InvitarUsuarioResultado & { error?: string };
      if (!respuesta.ok) {
        setErrorInvitacion(payload.error ?? "No se pudo generar la invitación.");
        return;
      }

      setEnlaceGenerado(payload);
      setNombre("");
      setEmail("");
      setFondosIds([]);
      setParticipeId("");
      setOriginadorId("");
      setMensajeGlobal(
        `Invitación creada para ${payload.invitacion.nombre}. Copia el enlace de un solo uso y compártelo por un canal seguro.`,
      );
      router.refresh();
    } catch {
      setErrorInvitacion("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setEnviandoInvitacion(false);
    }
  }

  async function copiarEnlace() {
    if (!enlaceGenerado) return;
    try {
      await navigator.clipboard.writeText(enlaceGenerado.enlaceActivacion);
      setCopiado(true);
    } catch {
      setErrorGlobal(
        "No se pudo copiar automáticamente. Selecciona y copia el enlace manualmente.",
      );
    }
  }

  async function guardarVinculoParticipe(usuario: UsuarioPanelItem) {
    const valorActual =
      seleccionParticipePorUsuario[usuario.id] !== undefined
        ? seleccionParticipePorUsuario[usuario.id]
        : (usuario.participe?.id ?? "");

    setErrorGlobal(null);
    setMensajeGlobal(null);
    setGuardandoUsuarioId(usuario.id);
    try {
      const respuesta = await fetch(
        `/backoffice/usuarios/api/${encodeURIComponent(usuario.id)}/vincular-participe`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participeId: valorActual || null,
          }),
        },
      );

      const payload = (await respuesta.json()) as { error?: string };
      if (!respuesta.ok) {
        setErrorGlobal(payload.error ?? "No se pudo actualizar el vínculo con el partícipe.");
        return;
      }

      setMensajeGlobal(
        valorActual
          ? `Vínculo de partícipe guardado para ${usuario.nombre}.`
          : `Se desvinculó el partícipe de ${usuario.nombre}.`,
      );
      router.refresh();
    } catch {
      setErrorGlobal("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setGuardandoUsuarioId(null);
    }
  }

  async function revocarInvitacion(invitacionId: string, correo: string) {
    setErrorGlobal(null);
    setMensajeGlobal(null);
    setRevocandoId(invitacionId);
    try {
      const respuesta = await fetch(
        `/backoffice/usuarios/api/invitaciones/${encodeURIComponent(invitacionId)}/revocar`,
        { method: "POST" },
      );

      const payload = (await respuesta.json()) as { error?: string };
      if (!respuesta.ok) {
        setErrorGlobal(payload.error ?? "No se pudo revocar la invitación.");
        return;
      }

      setMensajeGlobal(`Invitación revocada para ${correo}.`);
      router.refresh();
    } catch {
      setErrorGlobal("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setRevocandoId(null);
    }
  }

  return (
    <div className="lb-usr-page">
      <LbSectionHeader
        eyebrow="Administración"
        title="Usuarios y accesos"
        description="Invita miembros del equipo e inversionistas con enlaces de activación de un solo uso (72 horas) y vincula cada cuenta de inversionista con su ficha de partícipe."
      />

      <div className="lb-usr-kpis" aria-label="Resumen de usuarios y accesos">
        <div className="lb-usr-kpi-card">
          <span className="lb-usr-kpi-label">Usuarios activos</span>
          <span className="lb-usr-kpi-value">{datosIniciales.usuarios.length}</span>
        </div>
        <div className="lb-usr-kpi-card">
          <span className="lb-usr-kpi-label">Invitaciones pendientes</span>
          <span className="lb-usr-kpi-value">{resumenPendientes}</span>
        </div>
        <div className="lb-usr-kpi-card">
          <span className="lb-usr-kpi-label">Inversionistas sin vincular</span>
          <span className="lb-usr-kpi-value">{inversionistasSinVinculo}</span>
        </div>
      </div>

      {errorGlobal ? (
        <LbAlert variant="danger" title="No se completó la acción">
          {errorGlobal}
        </LbAlert>
      ) : null}

      {mensajeGlobal ? (
        <LbAlert variant="success" title="Actualización registrada">
          {mensajeGlobal}
        </LbAlert>
      ) : null}

      <section className="lb-usr-card" aria-labelledby="titulo-invitar-usuario">
        <div className="lb-usr-card-head">
          <h2 id="titulo-invitar-usuario" className="lb-usr-card-title">
            Invitar usuario
          </h2>
          <p className="lb-usr-card-subtitle">
            Por ahora la plataforma genera un enlace de activación de un solo uso con vencimiento de
            72 horas. El envío automático por correo llega en la fase 2.
          </p>
        </div>

        {errorInvitacion ? <LbAlert variant="danger">{errorInvitacion}</LbAlert> : null}

        <form onSubmit={manejarInvitacion} className="lb-usr-form" noValidate>
          <div className="lb-usr-form-grid">
            <LbField
              id="inv-nombre"
              label="Nombre completo"
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              placeholder="Ej. Valeria Quispe"
              required
            />

            <LbField
              id="inv-email"
              label="Correo electrónico"
              type="email"
              value={email}
              onChange={(evento) => setEmail(evento.target.value)}
              placeholder="nombre@ejemplo.pe"
              required
            />

            <LbField id="inv-rol" label="Rol" required>
              <select
                id="inv-rol"
                className="lb-usr-select"
                value={rol}
                onChange={(evento) => {
                  const nuevoRol = evento.target.value as RolUsuario;
                  setRol(nuevoRol);
                  if (nuevoRol === "INVERSIONISTA") {
                    setFondosIds([]);
                    setOriginadorId("");
                  } else if (nuevoRol === "EMPRESA") {
                    setFondosIds([]);
                    setParticipeId("");
                  } else {
                    setParticipeId("");
                    setOriginadorId("");
                  }
                }}
              >
                {ROLES_USUARIO.map((codigoRol) => (
                  <option key={codigoRol} value={codigoRol}>
                    {ETIQUETA_ROL[codigoRol]}
                  </option>
                ))}
              </select>
            </LbField>

            {rol === "INVERSIONISTA" ? (
              <LbField
                id="inv-participe"
                label="Partícipe vinculado (opcional)"
                hint="Solo se muestran partícipes aún no vinculados a otra cuenta."
              >
                <select
                  id="inv-participe"
                  className="lb-usr-select"
                  value={participeId}
                  onChange={(evento) => setParticipeId(evento.target.value)}
                >
                  <option value="">Vincular más adelante</option>
                  {participesDisponiblesParaInvitar.map((participe) => (
                    <option key={participe.id} value={participe.id}>
                      {participe.nombre} · {participe.documentoEnmascarado}
                    </option>
                  ))}
                </select>
              </LbField>
            ) : null}

            {rol === "EMPRESA" ? (
              <LbField
                id="inv-originador"
                label="Originador"
                hint="Cada empresa originadora se vincula exclusivamente por Originador.usuarioId."
                required
              >
                <select
                  id="inv-originador"
                  className="lb-usr-select"
                  value={originadorId}
                  onChange={(evento) => setOriginadorId(evento.target.value)}
                  required
                >
                  <option value="">Selecciona un originador</option>
                  {datosIniciales.originadores.map((originador) => {
                    const ocupado = Boolean(originador.usuarioId);
                    return (
                      <option key={originador.id} value={originador.id} disabled={ocupado}>
                        {originador.razonSocial} · RUC {originador.ruc}
                        {ocupado ? " · ya tiene usuario" : ""}
                      </option>
                    );
                  })}
                </select>
              </LbField>
            ) : null}
          </div>

          {rol !== "INVERSIONISTA" && rol !== "EMPRESA" ? (
            <fieldset className="lb-usr-fieldset">
              <legend className="lb-usr-legend">
                Fondos asignados {rol === "ADMIN" ? "(opcional para Administración)" : ""}
              </legend>
              {datosIniciales.fondosDisponibles.length === 0 ? (
                <p className="lb-usr-muted">
                  Aún no hay fondos registrados. Puedes asignarlos luego desde la administración.
                </p>
              ) : (
                <div className="lb-usr-checkbox-grid">
                  {datosIniciales.fondosDisponibles.map((fondo) => (
                    <label key={fondo.id} className="lb-usr-checkbox-item">
                      <input
                        type="checkbox"
                        checked={fondosIds.includes(fondo.id)}
                        onChange={() => alternarFondo(fondo.id)}
                      />
                      <span>
                        <strong>{fondo.nombre}</strong>
                        <span className="lb-usr-subtext">
                          {fondo.codigo} · {fondo.moneda}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          ) : null}

          <div className="lb-usr-form-actions">
            <LbButton type="submit" variant="primary" disabled={enviandoInvitacion}>
              {enviandoInvitacion ? "Generando enlace..." : "Generar enlace de invitación"}
            </LbButton>
          </div>
        </form>

        {enlaceGenerado ? (
          <div className="lb-usr-link-box" role="status" aria-live="polite">
            <div className="lb-usr-link-meta">
              <strong>Enlace de activación para {enlaceGenerado.invitacion.nombre}</strong>
              <span className="lb-usr-subtext">
                Válido hasta {formatearFechaHora(enlaceGenerado.invitacion.expiraEn)} (hora de Lima)
                · un solo uso.
              </span>
            </div>
            <div className="lb-usr-link-row">
              <input
                type="text"
                readOnly
                value={enlaceGenerado.enlaceActivacion}
                aria-label="Enlace de activación generado"
                className="lb-usr-link-input"
              />
              <LbButton variant="secondary" size="sm" onClick={copiarEnlace}>
                {copiado ? "Enlace copiado" : "Copiar enlace"}
              </LbButton>
            </div>
          </div>
        ) : null}
      </section>

      <section className="lb-usr-card lb-usr-card--table" aria-labelledby="titulo-usuarios">
        <div className="lb-usr-card-head lb-usr-card-head--padded">
          <h2 id="titulo-usuarios" className="lb-usr-card-title">
            Usuarios registrados
          </h2>
          <p className="lb-usr-card-subtitle">
            El vínculo con el partícipe se realiza exclusivamente por{" "}
            <code>Participe.usuarioId</code>. Ningún partícipe puede quedar vinculado a dos cuentas.
          </p>
        </div>

        <LbTable>
          <LbTableHead>
            <tr>
              <LbTableHeaderCell>Usuario</LbTableHeaderCell>
              <LbTableHeaderCell>Rol</LbTableHeaderCell>
              <LbTableHeaderCell>Seguridad</LbTableHeaderCell>
              <LbTableHeaderCell>Fondos / Partícipe vinculado</LbTableHeaderCell>
              <LbTableHeaderCell>Alta</LbTableHeaderCell>
            </tr>
          </LbTableHead>
          <LbTableBody>
            {datosIniciales.usuarios.length === 0 ? (
              <LbTableRow>
                <LbTableCell colSpan={5}>
                  <span className="lb-usr-muted">Aún no hay usuarios registrados.</span>
                </LbTableCell>
              </LbTableRow>
            ) : (
              datosIniciales.usuarios.map((usuario) => {
                const seg = etiquetaSeguridad(usuario);
                const seleccion =
                  seleccionParticipePorUsuario[usuario.id] !== undefined
                    ? seleccionParticipePorUsuario[usuario.id]
                    : (usuario.participe?.id ?? "");
                const cambioPendiente = seleccion !== (usuario.participe?.id ?? "");

                return (
                  <LbTableRow key={usuario.id}>
                    <LbTableCell>
                      <span className="lb-usr-primary-text">{usuario.nombre}</span>
                      <span className="lb-usr-subtext">{usuario.email}</span>
                    </LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={varianteRol(usuario.rol)}>
                        {ETIQUETA_ROL[usuario.rol]}
                      </LbBadge>
                    </LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={seg.variante}>{seg.texto}</LbBadge>
                    </LbTableCell>
                    <LbTableCell>
                      {usuario.rol === "INVERSIONISTA" ? (
                        <div className="lb-usr-link-control">
                          <select
                            aria-label={`Partícipe para ${usuario.nombre}`}
                            className="lb-usr-select lb-usr-select--compact"
                            value={seleccion}
                            onChange={(evento) =>
                              setSeleccionParticipePorUsuario((anterior) => ({
                                ...anterior,
                                [usuario.id]: evento.target.value,
                              }))
                            }
                          >
                            <option value="">Sin vincular</option>
                            {datosIniciales.participes.map((participe) => {
                              const ocupadoPorOtro =
                                Boolean(participe.usuarioId) && participe.usuarioId !== usuario.id;
                              return (
                                <option
                                  key={participe.id}
                                  value={participe.id}
                                  disabled={ocupadoPorOtro}
                                >
                                  {participe.nombre} ({participe.documentoEnmascarado})
                                  {ocupadoPorOtro ? " · vinculado a otra cuenta" : ""}
                                </option>
                              );
                            })}
                          </select>
                          <LbButton
                            variant={cambioPendiente ? "primary" : "secondary"}
                            size="sm"
                            disabled={guardandoUsuarioId === usuario.id || !cambioPendiente}
                            onClick={() => guardarVinculoParticipe(usuario)}
                          >
                            {guardandoUsuarioId === usuario.id ? "Guardando..." : "Guardar vínculo"}
                          </LbButton>
                        </div>
                      ) : usuario.rol === "EMPRESA" ? (
                        <span className="lb-usr-subtext">
                          {usuario.originador
                            ? `${usuario.originador.razonSocial} (RUC ${usuario.originador.ruc})`
                            : "Sin originador vinculado"}
                        </span>
                      ) : usuario.rol === "ADMIN" && usuario.fondos.length === 0 ? (
                        <span className="lb-usr-muted">Acceso a todos los fondos</span>
                      ) : usuario.fondos.length === 0 ? (
                        <span className="lb-usr-muted">Sin fondos asignados</span>
                      ) : (
                        <div className="lb-usr-tags">
                          {usuario.fondos.map((fondo) => (
                            <span key={fondo.id} className="lb-usr-tag">
                              {fondo.codigo}
                            </span>
                          ))}
                        </div>
                      )}
                    </LbTableCell>
                    <LbTableCell>
                      <span className="lb-usr-subtext">
                        {formatearFechaHora(usuario.createdAt)}
                      </span>
                    </LbTableCell>
                  </LbTableRow>
                );
              })
            )}
          </LbTableBody>
        </LbTable>
      </section>

      <section className="lb-usr-card lb-usr-card--table" aria-labelledby="titulo-invitaciones">
        <div className="lb-usr-card-head lb-usr-card-head--padded">
          <h2 id="titulo-invitaciones" className="lb-usr-card-title">
            Invitaciones recientes
          </h2>
          <p className="lb-usr-card-subtitle">
            Solo se almacena el hash SHA-256 de cada enlace. Al activar o volver a invitar un mismo
            correo, el enlace anterior queda invalidado.
          </p>
        </div>

        <LbTable>
          <LbTableHead>
            <tr>
              <LbTableHeaderCell>Invitado</LbTableHeaderCell>
              <LbTableHeaderCell>Rol</LbTableHeaderCell>
              <LbTableHeaderCell>Asignación</LbTableHeaderCell>
              <LbTableHeaderCell>Vencimiento</LbTableHeaderCell>
              <LbTableHeaderCell>Estado</LbTableHeaderCell>
              <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
            </tr>
          </LbTableHead>
          <LbTableBody>
            {datosIniciales.invitaciones.length === 0 ? (
              <LbTableRow>
                <LbTableCell colSpan={6}>
                  <span className="lb-usr-muted">No se han generado invitaciones todavía.</span>
                </LbTableCell>
              </LbTableRow>
            ) : (
              datosIniciales.invitaciones.map((invitacion) => (
                <LbTableRow key={invitacion.id}>
                  <LbTableCell>
                    <span className="lb-usr-primary-text">{invitacion.nombre}</span>
                    <span className="lb-usr-subtext">{invitacion.email}</span>
                  </LbTableCell>
                  <LbTableCell>
                    <LbBadge variant={varianteRol(invitacion.rol)}>
                      {ETIQUETA_ROL[invitacion.rol]}
                    </LbBadge>
                  </LbTableCell>
                  <LbTableCell>
                    {invitacion.rol === "INVERSIONISTA" ? (
                      <span className="lb-usr-subtext">
                        {invitacion.participeNombre ?? "Partícipe pendiente"}
                      </span>
                    ) : invitacion.rol === "EMPRESA" ? (
                      <span className="lb-usr-subtext">
                        {invitacion.originadorNombre ?? "Originador pendiente"}
                      </span>
                    ) : invitacion.fondosEtiquetas.length > 0 ? (
                      <span className="lb-usr-subtext">
                        {invitacion.fondosEtiquetas.join(", ")}
                      </span>
                    ) : (
                      <span className="lb-usr-muted">Sin fondos</span>
                    )}
                  </LbTableCell>
                  <LbTableCell>
                    <span className="lb-usr-subtext">
                      {formatearFechaHora(invitacion.expiraEn)}
                    </span>
                  </LbTableCell>
                  <LbTableCell>
                    <LbBadge variant={varianteEstadoInvitacion(invitacion.estado)}>
                      {etiquetaEstadoInvitacion(invitacion.estado)}
                    </LbBadge>
                  </LbTableCell>
                  <LbTableCell align="right">
                    {invitacion.estado === "PENDIENTE" ? (
                      <LbButton
                        variant="ghost"
                        size="sm"
                        disabled={revocandoId === invitacion.id}
                        onClick={() => revocarInvitacion(invitacion.id, invitacion.email)}
                      >
                        {revocandoId === invitacion.id ? "Revocando..." : "Revocar"}
                      </LbButton>
                    ) : (
                      <span className="lb-usr-muted">—</span>
                    )}
                  </LbTableCell>
                </LbTableRow>
              ))
            )}
          </LbTableBody>
        </LbTable>
      </section>
    </div>
  );
}
