"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { authClient } from "@/server/auth/client";

interface RecuperarFormProps {
  token?: string;
  errorInicial?: string;
}

export function RecuperarForm({ token, errorInicial }: RecuperarFormProps) {
  const [email, setEmail] = useState("");
  const [nuevaPassword, setNuevaPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(
    errorInicial === "INVALID_TOKEN"
      ? "El enlace de recuperación no es válido o ya expiró. Solicita uno nuevo."
      : null,
  );
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function manejarSolicitud(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setMensaje(null);

    const correoNormalizado = email.trim().toLowerCase();
    if (!correoNormalizado) {
      setError("Ingresa tu correo electrónico registrado.");
      return;
    }

    setCargando(true);
    try {
      const resultado = await authClient.requestPasswordReset({
        email: correoNormalizado,
        redirectTo: `${window.location.origin}/recuperar`,
      });

      if (resultado.error) {
        setError("No se pudo procesar la solicitud en este momento. Intenta nuevamente.");
        return;
      }

      setMensaje(
        "Si el correo existe en nuestra plataforma, enviamos un enlace para restablecer tu contraseña. En desarrollo local, el enlace se muestra en la consola del servidor.",
      );
    } catch {
      setError("Ocurrió un inconveniente al conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarRestablecimiento(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setMensaje(null);

    if (!token) {
      setError("El enlace de recuperación no es válido. Solicita uno nuevo.");
      return;
    }

    if (nuevaPassword.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (nuevaPassword !== confirmacion) {
      setError("Las contraseñas ingresadas no coinciden.");
      return;
    }

    setCargando(true);
    try {
      const resultado = await authClient.resetPassword({
        newPassword: nuevaPassword,
        token,
      });

      if (resultado.error) {
        setError("El enlace de recuperación no es válido o ya expiró. Solicita uno nuevo.");
        return;
      }

      setMensaje("Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.");
      setNuevaPassword("");
      setConfirmacion("");
    } catch {
      setError("No se pudo actualizar la contraseña en este momento. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <section className="lb-auth-card" aria-labelledby="titulo-recuperar">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Recuperación de acceso</span>
        <h1 id="titulo-recuperar" className="lb-auth-title">
          {token ? "Define tu nueva contraseña" : "Restablece tu contraseña"}
        </h1>
        <p className="lb-auth-subtitle">
          {token
            ? "Elige una contraseña nueva de al menos 8 caracteres para ingresar a tu cuenta."
            : "Ingresa tu correo electrónico registrado y te enviaremos un enlace para definir una nueva contraseña."}
        </p>
      </div>

      {error ? (
        <div role="alert" className="lb-auth-alert lb-auth-alert--error">
          {error}
        </div>
      ) : null}

      {mensaje ? (
        <div role="status" className="lb-auth-alert lb-auth-alert--success">
          {mensaje}
        </div>
      ) : null}

      {token ? (
        <form onSubmit={manejarRestablecimiento} className="lb-auth-form" noValidate>
          <label className="lb-auth-field">
            Nueva contraseña
            <input
              type="password"
              name="newPassword"
              autoComplete="new-password"
              value={nuevaPassword}
              onChange={(evento) => setNuevaPassword(evento.target.value)}
              placeholder="Mínimo 8 caracteres"
              className="lb-auth-input"
              required
            />
          </label>

          <label className="lb-auth-field">
            Confirmar contraseña
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmacion}
              onChange={(evento) => setConfirmacion(evento.target.value)}
              placeholder="Repite la nueva contraseña"
              className="lb-auth-input"
              required
            />
          </label>

          <button type="submit" className="lb-auth-btn" disabled={cargando}>
            {cargando ? "Actualizando..." : "Guardar nueva contraseña"}
          </button>
        </form>
      ) : (
        <form onSubmit={manejarSolicitud} className="lb-auth-form" noValidate>
          <label className="lb-auth-field">
            Correo electrónico
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(evento) => setEmail(evento.target.value)}
              placeholder="nombre@ejemplo.pe"
              className="lb-auth-input"
              required
            />
          </label>

          <button type="submit" className="lb-auth-btn" disabled={cargando}>
            {cargando ? "Enviando..." : "Enviar enlace de recuperación"}
          </button>
        </form>
      )}

      <div className="lb-auth-footer-links">
        <Link href="/ingresar" className="lb-auth-link">
          Volver a iniciar sesión
        </Link>
      </div>
    </section>
  );
}
