"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useState } from "react";

interface CambiarClaveFormProps {
  correo: string;
  nombre: string;
  destinoInicial: string;
}

interface RespuestaCambioClave {
  ok?: boolean;
  error?: string;
  requiereConfigurar2fa?: boolean;
  destinoPrincipal?: string;
}

export function CambiarClaveForm({ correo, nombre, destinoInicial }: CambiarClaveFormProps) {
  const [claveActual, setClaveActual] = useState("");
  const [claveNueva, setClaveNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);

    if (!claveActual || !claveNueva || !confirmacion) {
      setError("Completa todos los campos para actualizar tu contraseña.");
      return;
    }

    if (claveNueva.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (claveNueva !== confirmacion) {
      setError("La nueva contraseña y su confirmación no coinciden.");
      return;
    }

    if (claveNueva === claveActual) {
      setError("La nueva contraseña debe ser distinta de la contraseña temporal.");
      return;
    }

    setCargando(true);
    try {
      const respuesta = await fetch("/api/cuenta/cambiar-clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claveActual,
          claveNueva,
        }),
      });

      const datos = (await respuesta.json()) as RespuestaCambioClave;
      if (!respuesta.ok || !datos.ok) {
        setError(datos.error ?? "No se pudo actualizar la contraseña. Intenta nuevamente.");
        return;
      }

      const destinoFinal = destinoInicial || datos.destinoPrincipal || "/";
      if (datos.requiereConfigurar2fa) {
        const qs = new URLSearchParams({ configurar: "1", destino: destinoFinal });
        window.location.assign(`/segundo-factor?${qs.toString()}`);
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
    <section className="lb-auth-card" aria-labelledby="titulo-cambiar-clave">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Primer ingreso</span>
        <h1 id="titulo-cambiar-clave" className="lb-auth-title">
          Actualiza tu contraseña
        </h1>
        <p className="lb-auth-subtitle">
          {nombre ? `${nombre}, ` : ""}por seguridad debes reemplazar tu contraseña temporal (
          {correo}) antes de ingresar a la plataforma.
        </p>
      </div>

      {error ? (
        <div role="alert" className="lb-auth-alert lb-auth-alert--error">
          {error}
        </div>
      ) : null}

      <form onSubmit={manejarEnvio} className="lb-auth-form" noValidate>
        <label className="lb-auth-field">
          Contraseña temporal
          <input
            type="password"
            name="claveActual"
            autoComplete="current-password"
            value={claveActual}
            onChange={(evento) => setClaveActual(evento.target.value)}
            placeholder="Ingresa la contraseña temporal"
            className="lb-auth-input"
            required
          />
        </label>

        <label className="lb-auth-field">
          Nueva contraseña
          <input
            type="password"
            name="claveNueva"
            autoComplete="new-password"
            value={claveNueva}
            onChange={(evento) => setClaveNueva(evento.target.value)}
            placeholder="Mínimo 8 caracteres"
            className="lb-auth-input"
            required
          />
        </label>

        <label className="lb-auth-field">
          Confirmar nueva contraseña
          <input
            type="password"
            name="confirmacion"
            autoComplete="new-password"
            value={confirmacion}
            onChange={(evento) => setConfirmacion(evento.target.value)}
            placeholder="Repite la nueva contraseña"
            className="lb-auth-input"
            required
          />
        </label>

        <button type="submit" className="lb-auth-btn" disabled={cargando}>
          {cargando ? "Guardando..." : "Guardar y continuar"}
        </button>
      </form>

      <div className="lb-auth-footer-links">
        <Link href="/salir" className="lb-auth-link">
          Cerrar sesión
        </Link>
      </div>
    </section>
  );
}
