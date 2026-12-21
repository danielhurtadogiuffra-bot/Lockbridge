"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { LbAlert, LbButton, LbField } from "@/components/ui";

interface VerificarCorreoClientProps {
  token: string;
}

interface RespuestaVerificacion {
  ok?: boolean;
  email?: string;
  error?: string;
}

interface RespuestaReenvio {
  ok?: boolean;
  mensaje?: string;
  enlaceVerificacionSimulado?: string | null;
  error?: string;
}

export function VerificarCorreoClient({ token }: VerificarCorreoClientProps) {
  const [verificando, setVerificando] = useState(false);
  const [verificado, setVerificado] = useState<{ email: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [emailReenvio, setEmailReenvio] = useState("");
  const [reenviando, setReenviando] = useState(false);
  const [mensajeReenvio, setMensajeReenvio] = useState<string | null>(null);
  const [enlaceSimulado, setEnlaceSimulado] = useState<string | null>(null);

  const tieneToken = token.trim().length > 0;

  async function manejarConfirmacion() {
    setError(null);
    setVerificando(true);
    try {
      const respuesta = await fetch("/verificar-correo/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await respuesta.json()) as RespuestaVerificacion;
      if (!respuesta.ok || !data.ok || !data.email) {
        setError(data.error ?? "Este enlace de verificación no es válido o ya fue utilizado.");
        return;
      }
      setVerificado({ email: data.email });
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setVerificando(false);
    }
  }

  async function manejarReenvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setMensajeReenvio(null);
    setEnlaceSimulado(null);
    setReenviando(true);
    try {
      const respuesta = await fetch("/registro/api/reenviar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailReenvio }),
      });
      const data = (await respuesta.json()) as RespuestaReenvio;
      if (!respuesta.ok) {
        setError(data.error ?? "No se pudo reenviar el enlace.");
        return;
      }
      setMensajeReenvio(
        data.mensaje ??
          "Si el correo corresponde a una cuenta pendiente de verificación, enviamos un nuevo enlace.",
      );
      setEnlaceSimulado(data.enlaceVerificacionSimulado ?? null);
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setReenviando(false);
    }
  }

  if (verificado) {
    return (
      <section className="lb-pub-card lb-pub-card--centered" aria-labelledby="titulo-correo-ok">
        <div className="lb-pub-heading">
          <span className="lb-pub-eyebrow lb-pub-eyebrow--muted">Verificación completada</span>
          <h1 id="titulo-correo-ok" className="lb-pub-title">
            Correo confirmado
          </h1>
          <p className="lb-pub-subtitle">
            Tu correo <strong>{verificado.email}</strong> quedó verificado. Ahora inicia sesión para
            completar tu ficha de registro de cliente, tu perfil de inversionista y tu cuenta
            bancaria de pagos.
          </p>
        </div>

        <LbAlert variant="success" title="Paso 1 completado">
          Avanzamos el estado de tu alta a En completado. Puedes retomar el formulario en cualquier
          momento desde Mis datos.
        </LbAlert>

        <div className="lb-pub-actions">
          <LbButton variant="primary" href="/ingresar?destino=/inversionista/mis-datos">
            Iniciar sesión y continuar
          </LbButton>
        </div>
      </section>
    );
  }

  return (
    <section className="lb-pub-card lb-pub-card--centered" aria-labelledby="titulo-verificar">
      <div className="lb-pub-heading">
        <span className="lb-pub-eyebrow lb-pub-eyebrow--muted">Seguridad de cuenta</span>
        <h1 id="titulo-verificar" className="lb-pub-title">
          Confirma tu correo electrónico
        </h1>
        <p className="lb-pub-subtitle">
          {tieneToken
            ? "Haz clic en el botón para validar tu enlace de un solo uso y habilitar el llenado de tu ficha de registro."
            : "No encontramos un código de verificación en la dirección. Solicita un nuevo enlace con tu correo registrado."}
        </p>
      </div>

      {error ? (
        <LbAlert variant="danger" title="No se pudo verificar el enlace">
          {error}
        </LbAlert>
      ) : null}

      {tieneToken && !error ? (
        <div className="lb-pub-actions">
          <LbButton variant="primary" onClick={manejarConfirmacion} disabled={verificando}>
            {verificando ? "Confirmando..." : "Confirmar mi correo"}
          </LbButton>
        </div>
      ) : null}

      {!tieneToken || error ? (
        <form onSubmit={manejarReenvio} className="lb-pub-form" noValidate>
          <LbField
            id="verif-email"
            type="email"
            label="Correo electrónico registrado"
            placeholder="nombre@ejemplo.pe"
            value={emailReenvio}
            onChange={(evento) => setEmailReenvio(evento.target.value)}
            required
          />
          <div className="lb-pub-actions">
            <LbButton type="submit" variant="secondary" disabled={reenviando}>
              {reenviando ? "Enviando..." : "Solicitar nuevo enlace"}
            </LbButton>
          </div>
        </form>
      ) : null}

      {mensajeReenvio ? (
        <LbAlert variant="success" title="Solicitud procesada">
          {mensajeReenvio}
        </LbAlert>
      ) : null}

      {enlaceSimulado ? (
        <LbAlert variant="neutral" title="Entorno de desarrollo (correo simulado)">
          Usa el enlace generado para confirmar tu correo:{" "}
          <Link href={enlaceSimulado} className="lb-pub-link lb-pub-sim-link">
            Confirmar correo de prueba
          </Link>
        </LbAlert>
      ) : null}

      <div className="lb-pub-footer">
        <Link href="/ingresar" className="lb-pub-link">
          Ir a iniciar sesión
        </Link>
        <Link href="/registro" className="lb-pub-link">
          Crear una cuenta nueva
        </Link>
      </div>
    </section>
  );
}
