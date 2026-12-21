"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/server/auth/client";

export function SalirAccion() {
  const iniciado = useRef(false);
  const [estado, setEstado] = useState<"cerrando" | "listo" | "error">("cerrando");

  async function cerrarSesion() {
    setEstado("cerrando");
    try {
      const resultado = await authClient.signOut();
      if (resultado.error) {
        setEstado("error");
        return;
      }
      setEstado("listo");
      window.location.assign("/ingresar");
    } catch {
      setEstado("error");
    }
  }

  useEffect(() => {
    if (iniciado.current) {
      return;
    }
    iniciado.current = true;
    void cerrarSesion();
  }, []);

  return (
    <section className="lb-auth-card" aria-labelledby="titulo-salir">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Cierre de sesión</span>
        <h1 id="titulo-salir" className="lb-auth-title">
          {estado === "error" ? "No se pudo cerrar la sesión" : "Cerrando tu sesión"}
        </h1>
        <p className="lb-auth-subtitle">
          {estado === "error"
            ? "Intenta cerrar sesión nuevamente para proteger el acceso desde este equipo."
            : "Estamos finalizando tu sesión activa de forma segura."}
        </p>
      </div>

      {estado === "error" ? (
        <div role="alert" className="lb-auth-alert lb-auth-alert--error">
          Ocurrió un inconveniente al comunicarnos con el servidor.
        </div>
      ) : (
        <div role="status" className="lb-auth-alert lb-auth-alert--info">
          {estado === "listo"
            ? "Sesión cerrada. Redirigiendo a iniciar sesión."
            : "Validando cierre de sesión."}
        </div>
      )}

      <div className="lb-auth-actions">
        {estado === "error" ? (
          <button type="button" className="lb-auth-btn" onClick={() => void cerrarSesion()}>
            Reintentar cierre de sesión
          </button>
        ) : null}
        <Link href="/ingresar" className="lb-auth-btn lb-auth-btn--secondary">
          Ir a iniciar sesión
        </Link>
      </div>
    </section>
  );
}
