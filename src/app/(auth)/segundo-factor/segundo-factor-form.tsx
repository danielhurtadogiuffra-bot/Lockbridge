"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import {
  esRolUsuario,
  portalPrincipalPorRol,
  puedeAccederPortal,
  resolverPortalDeRuta,
  validarDestinoInterno,
} from "@/lib/acceso";
import { authClient } from "@/server/auth/client";

interface SegundoFactorFormProps {
  configurarInicial: boolean;
  destinoInicial?: string;
}

interface EstadoSesion {
  autenticado: boolean;
  rol?: string;
  twoFactorEnabled?: boolean;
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

async function resolverDestinoTras2fa(destinoInicial?: string): Promise<string> {
  const respuestaEstado = await fetch("/api/auth/estado", { cache: "no-store" });
  if (!respuestaEstado.ok) {
    return "/";
  }
  const estado = (await respuestaEstado.json()) as EstadoSesion;
  if (!estado.autenticado || !esRolUsuario(estado.rol)) {
    return "/ingresar";
  }
  const fallback = portalPrincipalPorRol(estado.rol);
  const rutaSegura = validarDestinoInterno(destinoInicial, fallback);
  const portalDestino = resolverPortalDeRuta(rutaSegura.split(/[?#]/)[0] ?? "");
  if (portalDestino && !puedeAccederPortal(estado.rol, portalDestino)) {
    return fallback;
  }
  return rutaSegura;
}

export function SegundoFactorForm({ configurarInicial, destinoInicial }: SegundoFactorFormProps) {
  const [modoRespaldo, setModoRespaldo] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [password, setPassword] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function manejarVerificacion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setMensaje(null);

    const valor = modoRespaldo ? codigo.trim() : codigo.replace(/\s+/g, "");
    if (!valor) {
      setError(
        modoRespaldo
          ? "Ingresa uno de tus códigos de respaldo para continuar."
          : "Ingresa el código de 6 dígitos de tu aplicación autenticadora.",
      );
      return;
    }

    if (!modoRespaldo && !/^\d{6}$/.test(valor)) {
      setError("El código de verificación debe tener 6 dígitos numéricos.");
      return;
    }

    setCargando(true);
    try {
      const resultado = modoRespaldo
        ? await authClient.twoFactor.verifyBackupCode({ code: valor })
        : await authClient.twoFactor.verifyTotp({ code: valor });

      if (resultado.error) {
        const codigoError = resultado.error.code ?? "";
        if (codigoError === "INVALID_TWO_FACTOR_COOKIE") {
          setError("Tu solicitud de verificación venció. Vuelve a iniciar sesión.");
        } else if (codigoError === "ACCOUNT_TEMPORARILY_LOCKED") {
          setError(
            "La verificación se bloqueó temporalmente por intentos fallidos. Espera unos minutos antes de reintentar.",
          );
        } else if (codigoError === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") {
          setError("Se superó el límite de intentos para este ingreso. Vuelve a iniciar sesión.");
        } else {
          setError(
            modoRespaldo
              ? "El código de respaldo no es válido o ya fue utilizado."
              : "El código ingresado no es válido o ya expiró. Revisa tu aplicación e intenta nuevamente.",
          );
        }
        return;
      }

      const destinoFinal = await resolverDestinoTras2fa(destinoInicial);
      window.location.assign(destinoFinal);
    } catch {
      setError("No se pudo validar el código en este momento. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarInicioConfiguracion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setMensaje(null);

    if (!password) {
      setError("Ingresa tu contraseña actual para generar la clave de verificación.");
      return;
    }

    setCargando(true);
    try {
      const resultado = await authClient.twoFactor.enable({ password });
      if (resultado.error) {
        setError(
          "No se pudo generar la clave de verificación. Verifica tu contraseña e intenta nuevamente.",
        );
        return;
      }

      const datos = resultado.data as { totpURI?: string; backupCodes?: string[] } | null;
      if (!datos?.totpURI) {
        setError("No se recibió la clave de configuración desde el servidor.");
        return;
      }

      setTotpUri(datos.totpURI);
      setBackupCodes(Array.isArray(datos.backupCodes) ? datos.backupCodes : []);
      setMensaje(
        "Registra la clave en tu aplicación autenticadora y luego confirma con el primer código de 6 dígitos.",
      );
    } catch {
      setError("Ocurrió un inconveniente al iniciar la configuración. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  const secretoManual = totpUri ? extraerSecretoDeUri(totpUri) : null;

  if (configurarInicial) {
    return (
      <section className="lb-auth-card lb-auth-card--wide" aria-labelledby="titulo-configurar-2fa">
        <Image
          src="/brand/logos/lockbridge-horizontal-color.svg"
          alt="Lockbridge Capital"
          width={140}
          height={34}
          className="lb-auth-card-logo"
        />

        <div className="lb-auth-heading">
          <span className="lb-auth-eyebrow">Seguridad de la cuenta</span>
          <h1 id="titulo-configurar-2fa" className="lb-auth-title">
            Activa la verificación en dos pasos
          </h1>
          <p className="lb-auth-subtitle">
            Protege tu cuenta configurando una aplicación autenticadora compatible con códigos
            temporales de 6 dígitos.
          </p>
        </div>

        {error ? (
          <div role="alert" className="lb-auth-alert lb-auth-alert--error">
            {error}
          </div>
        ) : null}

        {mensaje ? (
          <div role="status" className="lb-auth-alert lb-auth-alert--info">
            {mensaje}
          </div>
        ) : null}

        {!totpUri ? (
          <form onSubmit={manejarInicioConfiguracion} className="lb-auth-form" noValidate>
            <label className="lb-auth-field">
              Contraseña actual
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(evento) => setPassword(evento.target.value)}
                placeholder="Confirma tu contraseña"
                className="lb-auth-input"
                required
              />
            </label>

            <button type="submit" className="lb-auth-btn" disabled={cargando}>
              {cargando ? "Generando clave..." : "Generar clave de verificación"}
            </button>
          </form>
        ) : (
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

            <form onSubmit={manejarVerificacion} className="lb-auth-form" noValidate>
              <label className="lb-auth-field">
                Código de 6 dígitos
                <input
                  type="text"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={codigo}
                  onChange={(evento) => setCodigo(evento.target.value)}
                  placeholder="000000"
                  className="lb-auth-input lb-auth-input--code"
                  required
                />
              </label>

              <button type="submit" className="lb-auth-btn" disabled={cargando}>
                {cargando ? "Confirmando..." : "Confirmar y activar"}
              </button>
            </form>
          </div>
        )}

        <div className="lb-auth-footer-links">
          <Link href="/salir" className="lb-auth-link">
            Cerrar sesión
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="lb-auth-card" aria-labelledby="titulo-segundo-factor">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Verificación en dos pasos</span>
        <h1 id="titulo-segundo-factor" className="lb-auth-title">
          Confirma tu identidad
        </h1>
        <p className="lb-auth-subtitle">
          {modoRespaldo
            ? "Ingresa uno de tus códigos de respaldo de un solo uso para completar el ingreso."
            : "Ingresa el código de 6 dígitos de tu aplicación autenticadora para continuar."}
        </p>
      </div>

      {error ? (
        <div role="alert" className="lb-auth-alert lb-auth-alert--error">
          {error}
        </div>
      ) : null}

      <form onSubmit={manejarVerificacion} className="lb-auth-form" noValidate>
        <label className="lb-auth-field">
          {modoRespaldo ? "Código de respaldo" : "Código de verificación"}
          <input
            type="text"
            name="code"
            inputMode={modoRespaldo ? "text" : "numeric"}
            autoComplete={modoRespaldo ? "off" : "one-time-code"}
            maxLength={modoRespaldo ? 24 : 7}
            value={codigo}
            onChange={(evento) => setCodigo(evento.target.value)}
            placeholder={modoRespaldo ? "XXXXX-XXXXX" : "000000"}
            className={modoRespaldo ? "lb-auth-input" : "lb-auth-input lb-auth-input--code"}
            required
          />
        </label>

        <button type="submit" className="lb-auth-btn" disabled={cargando}>
          {cargando ? "Verificando..." : "Verificar y continuar"}
        </button>

        <button
          type="button"
          className="lb-auth-btn lb-auth-btn--link"
          onClick={() => {
            setModoRespaldo((anterior) => !anterior);
            setCodigo("");
            setError(null);
          }}
        >
          {modoRespaldo ? "Usar código de la aplicación" : "Usar código de respaldo"}
        </button>
      </form>

      <div className="lb-auth-footer-links">
        <Link href="/ingresar" className="lb-auth-link">
          Volver a iniciar sesión
        </Link>
      </div>
    </section>
  );
}
