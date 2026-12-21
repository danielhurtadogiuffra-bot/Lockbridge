"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import {
  esRolUsuario,
  portalPrincipalPorRol,
  puedeAccederPortal,
  requiereSegundoFactor,
  resolverPortalDeRuta,
  validarDestinoInterno,
} from "@/lib/acceso";
import { authClient } from "@/server/auth/client";

interface IngresarFormProps {
  destinoInicial?: string;
}

interface EstadoSesion {
  autenticado: boolean;
  rol?: string;
  twoFactorEnabled?: boolean;
  requiereCambioClave?: boolean;
  destinoPrincipal?: string;
}

function resolverDestinoPermitido(destino: string | undefined, estado: EstadoSesion): string {
  const rolValido = esRolUsuario(estado.rol) ? estado.rol : null;
  const fallback = rolValido ? portalPrincipalPorRol(rolValido) : "/";
  const rutaSegura = validarDestinoInterno(destino, fallback);

  if (!rolValido) {
    return fallback;
  }

  const portalDestino = resolverPortalDeRuta(rutaSegura.split(/[?#]/)[0] ?? "");
  if (portalDestino && !puedeAccederPortal(rolValido, portalDestino)) {
    return fallback;
  }

  return rutaSegura;
}

export function IngresarForm({ destinoInicial }: IngresarFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);

    const correoNormalizado = email.trim().toLowerCase();
    if (!correoNormalizado || !password) {
      setError("Ingresa tu correo electrónico y tu contraseña para continuar.");
      return;
    }

    setCargando(true);
    try {
      const resultado = await authClient.signIn.email({
        email: correoNormalizado,
        password,
      });

      if (resultado.error) {
        setError(
          "El correo o la contraseña no coinciden. Verifica tus datos e intenta nuevamente.",
        );
        return;
      }

      const data = resultado.data as { twoFactorRedirect?: boolean } | null;
      if (data?.twoFactorRedirect) {
        const params = new URLSearchParams();
        if (destinoInicial) {
          params.set("destino", destinoInicial);
        }
        const query = params.toString();
        window.location.assign(query ? `/segundo-factor?${query}` : "/segundo-factor");
        return;
      }

      const respuestaEstado = await fetch("/api/auth/estado", {
        cache: "no-store",
      });
      if (!respuestaEstado.ok) {
        setError("No se pudo verificar el estado de tu sesión. Intenta nuevamente.");
        return;
      }

      const estado = (await respuestaEstado.json()) as EstadoSesion;
      if (!estado.autenticado || !esRolUsuario(estado.rol)) {
        setError("No se pudo completar el inicio de sesión. Intenta nuevamente.");
        return;
      }

      const destinoFinal = resolverDestinoPermitido(destinoInicial, estado);
      if (estado.requiereCambioClave) {
        const params = new URLSearchParams({ destino: destinoFinal });
        window.location.assign(`/cambiar-clave?${params.toString()}`);
        return;
      }

      if (requiereSegundoFactor(estado.rol) && !estado.twoFactorEnabled) {
        const params = new URLSearchParams({ configurar: "1", destino: destinoFinal });
        window.location.assign(`/segundo-factor?${params.toString()}`);
        return;
      }

      window.location.assign(destinoFinal);
    } catch {
      setError("Ocurrió un inconveniente al conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <section className="lb-auth-card" aria-labelledby="titulo-ingresar">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Acceso a la plataforma</span>
        <h1 id="titulo-ingresar" className="lb-auth-title">
          Iniciar sesión
        </h1>
        <p className="lb-auth-subtitle">
          Ingresa con tu correo registrado y tu contraseña para acceder a tu portal.
        </p>
      </div>

      {error ? (
        <div role="alert" className="lb-auth-alert lb-auth-alert--error">
          {error}
        </div>
      ) : null}

      <form onSubmit={manejarEnvio} className="lb-auth-form" noValidate>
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

        <label className="lb-auth-field">
          Contraseña
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(evento) => setPassword(evento.target.value)}
            placeholder="Ingresa tu contraseña"
            className="lb-auth-input"
            required
          />
        </label>

        <button type="submit" className="lb-auth-btn" disabled={cargando}>
          {cargando ? "Verificando..." : "Ingresar"}
        </button>
      </form>

      <div className="lb-auth-footer-links">
        <Link href="/recuperar" className="lb-auth-link">
          Recuperar contraseña
        </Link>
        <span className="lb-auth-hint">Verificación en dos pasos para equipo interno</span>
      </div>
    </section>
  );
}
