"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { LbAlert, LbButton, LbField } from "@/components/ui";

interface RespuestaRegistro {
  ok?: boolean;
  email?: string;
  correoEnviado?: boolean;
  proveedorCorreo?: "SIMULADO" | "RESEND";
  enlaceVerificacionSimulado?: string | null;
  error?: string;
}

interface RespuestaReenvio {
  ok?: boolean;
  mensaje?: string;
  enlaceVerificacionSimulado?: string | null;
  error?: string;
}

export function RegistroForm() {
  const [nombres, setNombres] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [password, setPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    email: string;
    correoEnviado: boolean;
    enlaceSimulado: string | null;
  } | null>(null);
  const [mensajeReenvio, setMensajeReenvio] = useState<string | null>(null);

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);

    if (!aceptaPrivacidad) {
      setError(
        "Debes aceptar el tratamiento de datos personales según la Ley 29733 para crear tu cuenta.",
      );
      return;
    }
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmacion) {
      setError("Las contraseñas ingresadas no coinciden.");
      return;
    }

    setEnviando(true);
    try {
      const respuesta = await fetch("/registro/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombres,
          apellidos,
          email,
          telefono,
          password,
          confirmacion,
          aceptaPrivacidad,
        }),
      });
      const data = (await respuesta.json()) as RespuestaRegistro;
      if (!respuesta.ok || !data.ok || !data.email) {
        setError(data.error ?? "No se pudo crear tu cuenta. Revisa los datos e intenta otra vez.");
        return;
      }

      setResultado({
        email: data.email,
        correoEnviado: Boolean(data.correoEnviado),
        enlaceSimulado: data.enlaceVerificacionSimulado ?? null,
      });
      setMensajeReenvio(null);
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setEnviando(false);
    }
  }

  async function manejarReenvio() {
    if (!resultado) return;
    setReenviando(true);
    setError(null);
    setMensajeReenvio(null);
    try {
      const respuesta = await fetch("/registro/api/reenviar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resultado.email }),
      });
      const data = (await respuesta.json()) as RespuestaReenvio;
      if (!respuesta.ok) {
        setError(data.error ?? "No se pudo reenviar el enlace. Intenta nuevamente.");
        return;
      }
      setMensajeReenvio(
        data.mensaje ??
          "Si el correo corresponde a una cuenta pendiente de verificación, enviamos un nuevo enlace.",
      );
      if (data.enlaceVerificacionSimulado) {
        setResultado((previo) =>
          previo ? { ...previo, enlaceSimulado: data.enlaceVerificacionSimulado ?? null } : previo,
        );
      }
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setReenviando(false);
    }
  }

  if (resultado) {
    return (
      <section className="lb-pub-card" aria-labelledby="titulo-correo-enviado">
        <div className="lb-pub-heading">
          <span className="lb-pub-eyebrow lb-pub-eyebrow--muted">Paso 1 de 4 · Verificación</span>
          <h1 id="titulo-correo-enviado" className="lb-pub-title">
            Revisa tu correo electrónico
          </h1>
          <p className="lb-pub-subtitle">
            Creamos tu cuenta para <strong>{resultado.email}</strong>.{" "}
            {resultado.correoEnviado
              ? "Enviamos un enlace de un solo uso válido por 24 horas para confirmar tu correo."
              : "No pudimos confirmar el envío automático en este momento; puedes solicitar un nuevo enlace a continuación."}
          </p>
        </div>

        <LbAlert variant="info" title="Siguiente paso">
          Después de confirmar tu correo podrás iniciar sesión y completar tu ficha de registro de
          cliente, tu perfil de inversionista y tu cuenta bancaria de pagos desde Mis datos.
        </LbAlert>

        {resultado.enlaceSimulado ? (
          <LbAlert variant="neutral" title="Entorno de desarrollo (correo simulado)">
            Este entorno no envía correos reales. Usa el enlace generado para continuar con la
            verificación:{" "}
            <Link href={resultado.enlaceSimulado} className="lb-pub-link lb-pub-sim-link">
              Confirmar correo de prueba
            </Link>
          </LbAlert>
        ) : null}

        {mensajeReenvio ? (
          <LbAlert variant="success" title="Solicitud procesada">
            {mensajeReenvio}
          </LbAlert>
        ) : null}

        {error ? (
          <LbAlert variant="danger" title="No se completó el reenvío">
            {error}
          </LbAlert>
        ) : null}

        <div className="lb-pub-actions">
          <LbButton variant="primary" href="/ingresar?destino=/inversionista/mis-datos">
            Iniciar sesión
          </LbButton>
          <LbButton variant="secondary" onClick={manejarReenvio} disabled={reenviando}>
            {reenviando ? "Reenviando..." : "Reenviar enlace"}
          </LbButton>
        </div>

        <p className="lb-pub-note">
          La plataforma nunca recibe ni custodia dinero directamente. Los aportes y abonos se
          realizan siempre a través de las cuentas bancarias de cada fondo.
        </p>
      </section>
    );
  }

  return (
    <section className="lb-pub-card" aria-labelledby="titulo-crea-cuenta">
      <div className="lb-pub-heading">
        <span className="lb-pub-eyebrow lb-pub-eyebrow--muted">
          Paso 1 de 4 · Apertura de cuenta
        </span>
        <h1 id="titulo-crea-cuenta" className="lb-pub-title">
          Crea tu cuenta
        </h1>
        <p className="lb-pub-subtitle">
          Te enviaremos un enlace a tu correo electrónico para verificarlo antes de completar tu
          ficha de registro de cliente y tu perfil de inversionista.
        </p>
      </div>

      {error ? (
        <LbAlert variant="danger" title="Revisa los datos ingresados">
          {error}
        </LbAlert>
      ) : null}

      <form onSubmit={manejarEnvio} className="lb-pub-form" noValidate>
        <div className="lb-pub-fields">
          <LbField
            id="reg-nombres"
            label="Nombres"
            autoComplete="given-name"
            placeholder="Ana Lucía"
            value={nombres}
            onChange={(evento) => setNombres(evento.target.value)}
            required
          />
          <LbField
            id="reg-apellidos"
            label="Apellidos"
            autoComplete="family-name"
            placeholder="Torres Medina"
            value={apellidos}
            onChange={(evento) => setApellidos(evento.target.value)}
            required
          />
        </div>

        <div className="lb-pub-fields">
          <LbField
            id="reg-email"
            type="email"
            label="Correo electrónico"
            autoComplete="email"
            placeholder="ana.torres@ejemplo.pe"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            required
          />
          <LbField
            id="reg-telefono"
            type="tel"
            label="Celular"
            autoComplete="tel"
            placeholder="+51 987 654 321"
            hint="Número móvil de Perú (9 dígitos)."
            value={telefono}
            onChange={(evento) => setTelefono(evento.target.value)}
            required
          />
        </div>

        <div className="lb-pub-fields">
          <LbField
            id="reg-password"
            type="password"
            label="Contraseña"
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            value={password}
            onChange={(evento) => setPassword(evento.target.value)}
            required
          />
          <LbField
            id="reg-confirmacion"
            type="password"
            label="Confirmar contraseña"
            autoComplete="new-password"
            placeholder="Repite tu contraseña"
            value={confirmacion}
            onChange={(evento) => setConfirmacion(evento.target.value)}
            required
          />
        </div>

        <label className="lb-pub-check">
          <input
            id="reg-privacidad"
            type="checkbox"
            checked={aceptaPrivacidad}
            onChange={(evento) => setAceptaPrivacidad(evento.target.checked)}
          />
          <span>
            Acepto el tratamiento de mis datos personales según la Ley 29733 y la política de
            privacidad de Lockbridge Capital.
          </span>
        </label>

        <div className="lb-pub-actions">
          <LbButton type="submit" variant="primary" disabled={enviando}>
            {enviando ? "Creando cuenta..." : "Crear cuenta"}
          </LbButton>
        </div>
      </form>

      <div className="lb-pub-footer">
        <span>¿Ya tienes una cuenta registrada?</span>
        <Link href="/ingresar" className="lb-pub-link">
          Iniciar sesión
        </Link>
      </div>
    </section>
  );
}
