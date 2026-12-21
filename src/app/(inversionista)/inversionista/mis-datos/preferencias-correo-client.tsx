"use client";

import { type FormEvent, useState } from "react";
import { LbAlert, LbBadge, LbButton } from "@/components/ui";
import type { CampoPreferenciaCorreo, PreferenciasCorreoDTO } from "@/lib/correo";

interface PreferenciasCorreoClientProps {
  participeNombre: string;
  participeCorreo: string;
  preferenciasIniciales: PreferenciasCorreoDTO;
}

const OPCIONES_CONFIGURABLES: ReadonlyArray<{
  campo: CampoPreferenciaCorreo;
  etiqueta: string;
  descripcion: string;
}> = [
  {
    campo: "oneSheetMensual",
    etiqueta: "One Sheet mensual de mis fondos",
    descripcion: "Resumen mensual disponible el día 5 de cada mes con enlace al reporte.",
  },
  {
    campo: "avisoProximoAbono",
    etiqueta: "Aviso de próximo abono",
    descripcion: "Recordatorio enviado 3 días antes de la fecha programada de pago.",
  },
  {
    campo: "sesionSeguimiento",
    etiqueta: "Invitaciones a sesiones de seguimiento",
    descripcion: "Convocatoria enviada 10 días antes de cada sesión con agenda y acceso.",
  },
  {
    campo: "invitacionEntrar",
    etiqueta: "Recordatorio para revisar mi cartera",
    descripcion: "Aviso discreto cuando han pasado 60 días sin ingresar al portal.",
  },
  {
    campo: "nuevasOportunidades",
    etiqueta: "Nuevas oportunidades de inversión",
    descripcion: "Aviso informativo cuando se publiquen nuevos fondos abiertos.",
  },
];

const CORREOS_OBLIGATORIOS: ReadonlyArray<{ etiqueta: string; descripcion: string }> = [
  {
    etiqueta: "Confirmación de abono pagado",
    descripcion: "Constancia del abono registrado en tu cuenta.",
  },
  {
    etiqueta: "Hechos relevantes de mis proyectos",
    descripcion: "Comunicaciones sobre novedades importantes en tus fondos.",
  },
  {
    etiqueta: "Actualización anual de datos",
    descripcion: "Recordatorio PLAFT 30 días antes del vencimiento de tu ficha.",
  },
  {
    etiqueta: "Invitación y seguridad de cuenta",
    descripcion: "Enlaces de activación y avisos esenciales de acceso.",
  },
];

export function PreferenciasCorreoClient({
  participeNombre,
  participeCorreo,
  preferenciasIniciales,
}: PreferenciasCorreoClientProps) {
  const [preferencias, setPreferencias] = useState<PreferenciasCorreoDTO>(preferenciasIniciales);
  const [guardando, setGuardando] = useState(false);
  const [guardadoOk, setGuardadoOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function alternarCampo(campo: CampoPreferenciaCorreo) {
    setGuardadoOk(false);
    setError(null);
    setPreferencias((anterior) => ({
      ...anterior,
      [campo]: !anterior[campo],
    }));
  }

  async function manejarGuardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setGuardando(true);
    setGuardadoOk(false);
    setError(null);
    try {
      const respuesta = await fetch("/inversionista/mis-datos/api/preferencias", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferencias),
      });
      const data = (await respuesta.json()) as {
        preferencias?: PreferenciasCorreoDTO;
        error?: string;
      };
      if (!respuesta.ok || !data.preferencias) {
        setError(data.error ?? "No se pudieron guardar tus preferencias.");
        return;
      }
      setPreferencias(data.preferencias);
      setGuardadoOk(true);
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="lb-md-grid">
      <section className="lb-md-card" aria-labelledby="lb-md-cuenta-titulo">
        <div className="lb-md-card-head">
          <h2 id="lb-md-cuenta-titulo" className="lb-md-card-title">
            Correo registrado
          </h2>
          <p className="lb-md-card-sub">
            Las notificaciones se envían al correo asociado a tu ficha de partícipe.
          </p>
        </div>
        <dl className="lb-md-summary-list">
          <div className="lb-md-summary-row">
            <dt>Titular</dt>
            <dd>{participeNombre}</dd>
          </div>
          <div className="lb-md-summary-row">
            <dt>Correo</dt>
            <dd>{participeCorreo}</dd>
          </div>
        </dl>
        <p className="lb-md-note">
          La edición de datos personales, cuenta bancaria para abonos y perfil de inversionista se
          habilitará en una siguiente etapa.
        </p>
      </section>

      <section className="lb-md-card" aria-labelledby="lb-md-prefs-titulo">
        <div className="lb-md-card-head">
          <h2 id="lb-md-prefs-titulo" className="lb-md-card-title">
            Correos que recibes
          </h2>
          <p className="lb-md-card-sub">
            Activa o desactiva las notificaciones opcionales según tu preferencia.
          </p>
        </div>

        <form onSubmit={manejarGuardar} className="lb-md-form">
          <fieldset className="lb-md-fieldset">
            <legend className="lb-md-legend">Notificaciones opcionales</legend>
            {OPCIONES_CONFIGURABLES.map((opcion) => (
              <label key={opcion.campo} className="lb-md-option">
                <input
                  type="checkbox"
                  checked={preferencias[opcion.campo]}
                  onChange={() => alternarCampo(opcion.campo)}
                  className="lb-md-checkbox"
                />
                <span className="lb-md-option-copy">
                  <span className="lb-md-option-title">{opcion.etiqueta}</span>
                  <span className="lb-md-option-desc">{opcion.descripcion}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="lb-md-fieldset">
            <legend className="lb-md-legend">Avisos obligatorios</legend>
            {CORREOS_OBLIGATORIOS.map((item) => (
              <label key={item.etiqueta} className="lb-md-option lb-md-option--locked">
                <input type="checkbox" checked disabled readOnly className="lb-md-checkbox" />
                <span className="lb-md-option-copy">
                  <span className="lb-md-option-head">
                    <span className="lb-md-option-title">{item.etiqueta}</span>
                    <LbBadge variant="neutral">Obligatorio</LbBadge>
                  </span>
                  <span className="lb-md-option-desc">{item.descripcion}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <p className="lb-md-note">
            Los avisos legales, de confirmación de abono, hechos relevantes, actualización anual de
            datos y seguridad de cuenta se envían siempre.
          </p>

          {error ? (
            <LbAlert variant="danger" title="No se guardaron los cambios">
              {error}
            </LbAlert>
          ) : null}

          {guardadoOk ? (
            <LbAlert variant="success" title="Preferencias guardadas">
              Tus preferencias de correo se actualizaron correctamente.
            </LbAlert>
          ) : null}

          <div className="lb-md-actions">
            <LbButton type="submit" variant="primary" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar preferencias"}
            </LbButton>
          </div>
        </form>
      </section>
    </div>
  );
}
