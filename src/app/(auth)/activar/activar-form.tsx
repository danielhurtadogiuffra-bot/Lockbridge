"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { ETIQUETA_ROL } from "@/lib/acceso";
import { authClient } from "@/server/auth/client";
import type { ConsultaInvitacionRespuesta } from "@/server/usuarios/types";

interface ActivarFormProps {
  token: string;
  consulta: ConsultaInvitacionRespuesta;
}

interface RespuestaActivacion {
  ok?: boolean;
  error?: string;
  requiereSegundoFactor?: boolean;
  destinoPrincipal?: string;
}

function extraerSecretoDeUri(totpUri: string): string | null {
  try {
    const parsed = new URL(totpUri);
    return parsed.searchParams.get("secret");
  } catch {
    return null;
  }
}

function formatearExpiracion(iso: string): string {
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

export function ActivarForm({ token, consulta }: ActivarFormProps) {
  const [password, setPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [codigo2fa, setCodigo2fa] = useState("");
  const [destinoFinal, setDestinoFinal] = useState("/ingresar");
  const [paso2fa, setPaso2fa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  if (!consulta.valida) {
    return (
      <section className="lb-auth-card" aria-labelledby="titulo-invitacion-invalida">
        <Image
          src="/brand/logos/lockbridge-horizontal-color.svg"
          alt="Lockbridge Capital"
          width={140}
          height={34}
          className="lb-auth-card-logo"
        />

        <div className="lb-auth-heading">
          <span className="lb-auth-eyebrow">Activación de cuenta</span>
          <h1 id="titulo-invitacion-invalida" className="lb-auth-title">
            Enlace no disponible
          </h1>
          <p className="lb-auth-subtitle">{consulta.mensaje}</p>
        </div>

        <div className="lb-auth-footer-links">
          <Link href="/ingresar" className="lb-auth-link">
            Ir a iniciar sesión
          </Link>
        </div>
      </section>
    );
  }

  const invitacion = consulta;

  async function manejarActivacion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (password !== confirmacion) {
      setError("Las contraseñas ingresadas no coinciden.");
      return;
    }

    setCargando(true);
    try {
      const respuesta = await fetch("/api/cuenta/activar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const datos = (await respuesta.json()) as RespuestaActivacion;
      if (!respuesta.ok || !datos.ok) {
        setError(datos.error ?? "No se pudo activar tu cuenta. Solicita un nuevo enlace.");
        return;
      }

      const destino = datos.destinoPrincipal ?? "/";
      setDestinoFinal(destino);

      const login = await authClient.signIn.email({
        email: invitacion.email,
        password,
      });

      if (login.error) {
        window.location.assign(`/ingresar?destino=${encodeURIComponent(destino)}`);
        return;
      }

      if (!datos.requiereSegundoFactor) {
        window.location.assign(destino);
        return;
      }

      const habilitacion = await authClient.twoFactor.enable({ password });
      const info2fa = habilitacion.data as { totpURI?: string; backupCodes?: string[] } | null;

      if (habilitacion.error || !info2fa?.totpURI) {
        const qs = new URLSearchParams({ configurar: "1", destino });
        window.location.assign(`/segundo-factor?${qs.toString()}`);
        return;
      }

      setTotpUri(info2fa.totpURI);
      setBackupCodes(Array.isArray(info2fa.backupCodes) ? info2fa.backupCodes : []);
      setPaso2fa(true);
    } catch {
      setError("Ocurrió un inconveniente al conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarConfirmacion2fa(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);

    const limpio = codigo2fa.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(limpio)) {
      setError("El código de verificación debe tener 6 dígitos numéricos.");
      return;
    }

    setCargando(true);
    try {
      const resultado = await authClient.twoFactor.verifyTotp({ code: limpio });
      if (resultado.error) {
        setError(
          "El código ingresado no es válido o ya expiró. Revisa tu aplicación e intenta nuevamente.",
        );
        return;
      }

      window.location.assign(destinoFinal);
    } catch {
      setError("No se pudo confirmar el código de verificación. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  if (paso2fa && totpUri) {
    const secretoManual = extraerSecretoDeUri(totpUri);
    return (
      <section className="lb-auth-card lb-auth-card--wide" aria-labelledby="titulo-activar-2fa">
        <Image
          src="/brand/logos/lockbridge-horizontal-color.svg"
          alt="Lockbridge Capital"
          width={140}
          height={34}
          className="lb-auth-card-logo"
        />

        <div className="lb-auth-heading">
          <span className="lb-auth-eyebrow">Paso 2 de 2 · Seguridad</span>
          <h1 id="titulo-activar-2fa" className="lb-auth-title">
            Activa la verificación en dos pasos
          </h1>
          <p className="lb-auth-subtitle">
            Tu contraseña ya quedó registrada. Configura tu aplicación autenticadora y confirma con
            el primer código de 6 dígitos para ingresar.
          </p>
        </div>

        {error ? (
          <div role="alert" className="lb-auth-alert lb-auth-alert--error">
            {error}
          </div>
        ) : null}

        <div className="lb-auth-actions">
          {secretoManual ? (
            <div className="lb-auth-secret-box">
              <span className="lb-auth-secret-label">Clave manual para tu aplicación</span>
              <p className="lb-auth-secret-value">{secretoManual}</p>
            </div>
          ) : null}

          <div className="lb-auth-secret-box">
            <span className="lb-auth-secret-label">Enlace de configuración (otpauth)</span>
            <p className="lb-auth-secret-value">{totpUri}</p>
          </div>

          {backupCodes.length > 0 ? (
            <div className="lb-auth-secret-box">
              <span className="lb-auth-secret-label">
                Códigos de respaldo (guárdalos en un lugar seguro)
              </span>
              <ul className="lb-auth-backup-grid">
                {backupCodes.map((respaldo) => (
                  <li key={respaldo} className="lb-auth-backup-item">
                    {respaldo}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <form onSubmit={manejarConfirmacion2fa} className="lb-auth-form" noValidate>
            <label className="lb-auth-field">
              Código de 6 dígitos
              <input
                type="text"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={codigo2fa}
                onChange={(evento) => setCodigo2fa(evento.target.value)}
                placeholder="000000"
                className="lb-auth-input lb-auth-input--code"
                required
              />
            </label>

            <button type="submit" className="lb-auth-btn" disabled={cargando}>
              {cargando ? "Confirmando..." : "Confirmar e ingresar"}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="lb-auth-card" aria-labelledby="titulo-activar">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Activación de cuenta</span>
        <h1 id="titulo-activar" className="lb-auth-title">
          Hola, {invitacion.nombre}
        </h1>
        <p className="lb-auth-subtitle">
          Define tu contraseña para activar tu acceso como{" "}
          <strong>{ETIQUETA_ROL[invitacion.rol]}</strong> ({invitacion.email}).
          {invitacion.requiereSegundoFactor
            ? " Luego configurarás la verificación en dos pasos."
            : ""}
        </p>
      </div>

      <div className="lb-auth-alert lb-auth-alert--info">
        Enlace de un solo uso válido hasta {formatearExpiracion(invitacion.expiraEn)} (hora de
        Lima).
      </div>

      {error ? (
        <div role="alert" className="lb-auth-alert lb-auth-alert--error">
          {error}
        </div>
      ) : null}

      <form onSubmit={manejarActivacion} className="lb-auth-form" noValidate>
        <label className="lb-auth-field">
          Nueva contraseña
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(evento) => setPassword(evento.target.value)}
            placeholder="Mínimo 8 caracteres"
            className="lb-auth-input"
            required
          />
        </label>

        <label className="lb-auth-field">
          Confirmar contraseña
          <input
            type="password"
            name="confirmacion"
            autoComplete="new-password"
            value={confirmacion}
            onChange={(evento) => setConfirmacion(evento.target.value)}
            placeholder="Repite tu contraseña"
            className="lb-auth-input"
            required
          />
        </label>

        <button type="submit" className="lb-auth-btn" disabled={cargando}>
          {cargando ? "Activando..." : "Activar cuenta"}
        </button>
      </form>

      <div className="lb-auth-footer-links">
        <Link href="/ingresar" className="lb-auth-link">
          Ya tengo cuenta · Iniciar sesión
        </Link>
      </div>
    </section>
  );
}
