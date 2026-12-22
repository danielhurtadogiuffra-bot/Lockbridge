"use client";

import { Suspense, type ReactNode, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ETIQUETA_ROL, type RolUsuario } from "@/lib/acceso";
import { NOMBRE_SIN_FONDO, SIN_FONDO_ID } from "@/lib/originacion";
import type { FondoSidebarOriginacionDTO } from "@/server/originacion/types";
import "./equipo.css";

export interface EquipoShellProps {
  usuario: {
    id: string;
    nombre: string;
    email: string;
    rol: RolUsuario;
    soloLectura: boolean;
  };
  fondos: readonly FondoSidebarOriginacionDTO[];
  cantidadSinFondo: number;
  puedeVerSinFondo: boolean;
  totalBandeja: number;
  children: ReactNode;
}

function NavContenido({
  usuario,
  fondos,
  cantidadSinFondo,
  puedeVerSinFondo,
  totalBandeja,
  cerrarMenu,
}: Omit<EquipoShellProps, "children"> & { cerrarMenu: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fondoQuery = searchParams.get("fondo");

  const enBandeja = pathname === "/equipo/bandeja";
  const enComite = pathname === "/equipo/comite" || pathname.startsWith("/equipo/comite/");
  const enFormalizacion =
    pathname === "/equipo/formalizacion" || pathname.startsWith("/equipo/formalizacion/");
  const enSupervision =
    pathname === "/equipo/supervision" || pathname.startsWith("/equipo/supervision/");
  const enResumen = pathname === "/equipo" || pathname === "/equipo/nueva-operacion";
  const fondoSeleccionado = enResumen ? (fondoQuery ?? fondos[0]?.id ?? SIN_FONDO_ID) : null;

  return (
    <nav className="lb-eq-nav" aria-label="Menú principal de Originación">
      <span className="lb-eq-nav-section">Originación</span>
      {fondos.map((fondo) => {
        const activo = fondoSeleccionado === fondo.id;
        return (
          <Link
            key={fondo.id}
            href={`/equipo?fondo=${encodeURIComponent(fondo.id)}`}
            className={activo ? "lb-eq-nav-link lb-eq-nav-link--active" : "lb-eq-nav-link"}
            aria-current={activo ? "page" : undefined}
            onClick={cerrarMenu}
          >
            <span className="lb-eq-nav-link-copy">
              <span className="lb-eq-nav-link-title">{fondo.nombre}</span>
              <span className="lb-eq-nav-link-sub">
                {fondo.codigo} · {fondo.moneda}
              </span>
            </span>
            <span className="lb-eq-pill" aria-label={`${fondo.operacionesActivas} activas`}>
              {fondo.operacionesActivas}
            </span>
          </Link>
        );
      })}

      {puedeVerSinFondo ? (
        <Link
          href={`/equipo?fondo=${SIN_FONDO_ID}`}
          className={
            fondoSeleccionado === SIN_FONDO_ID
              ? "lb-eq-nav-link lb-eq-nav-link--active"
              : "lb-eq-nav-link"
          }
          aria-current={fondoSeleccionado === SIN_FONDO_ID ? "page" : undefined}
          onClick={cerrarMenu}
        >
          <span className="lb-eq-nav-link-title">{NOMBRE_SIN_FONDO}</span>
          <span className="lb-eq-pill" aria-label={`${cantidadSinFondo} operaciones sin fondo`}>
            {cantidadSinFondo}
          </span>
        </Link>
      ) : null}

      <span className="lb-eq-nav-section">Seguimiento</span>
      <Link
        href="/equipo/bandeja"
        className={enBandeja ? "lb-eq-nav-link lb-eq-nav-link--active" : "lb-eq-nav-link"}
        aria-current={enBandeja ? "page" : undefined}
        onClick={cerrarMenu}
      >
        <span className="lb-eq-nav-link-title">Bandeja de revisión</span>
        <span className="lb-eq-pill" aria-label={`${totalBandeja} pendientes`}>
          {totalBandeja}
        </span>
      </Link>

      <Link
        href="/equipo/comite"
        className={enComite ? "lb-eq-nav-link lb-eq-nav-link--active" : "lb-eq-nav-link"}
        aria-current={enComite ? "page" : undefined}
        onClick={cerrarMenu}
      >
        <span className="lb-eq-nav-link-title">Comités</span>
      </Link>

      <Link
        href="/equipo/formalizacion"
        className={enFormalizacion ? "lb-eq-nav-link lb-eq-nav-link--active" : "lb-eq-nav-link"}
        aria-current={enFormalizacion ? "page" : undefined}
        onClick={cerrarMenu}
      >
        <span className="lb-eq-nav-link-title">Formalización</span>
      </Link>

      <Link
        href="/equipo/supervision"
        className={enSupervision ? "lb-eq-nav-link lb-eq-nav-link--active" : "lb-eq-nav-link"}
        aria-current={enSupervision ? "page" : undefined}
        onClick={cerrarMenu}
      >
        <span className="lb-eq-nav-link-title">Supervisión</span>
      </Link>

      {usuario.rol === "ADMIN" ? (
        <>
          <span className="lb-eq-nav-section">Administración</span>
          <Link href="/backoffice" className="lb-eq-nav-link" onClick={cerrarMenu}>
            <span>Volver a Backoffice</span>
          </Link>
        </>
      ) : null}
    </nav>
  );
}

/**
 * Marco principal del portal del equipo de inversiones con barra lateral navy,
 * selector de fondos con contadores activos, bandeja de revisión y menú móvil.
 */
export function EquipoShell({
  usuario,
  fondos,
  cantidadSinFondo,
  puedeVerSinFondo,
  totalBandeja,
  children,
}: EquipoShellProps) {
  const [menuAbierto, setMenuAbierto] = useState(false);

  function cerrarMenu() {
    setMenuAbierto(false);
  }

  return (
    <div className="lb-eq-layout">
      <div className="lb-eq-mobile-bar">
        <Link href="/equipo" className="lb-eq-mobile-brand">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={59}
            height={26}
            priority
            className="lb-eq-logo"
          />
        </Link>
        <button
          type="button"
          className="lb-eq-mobile-toggle"
          aria-expanded={menuAbierto}
          aria-controls="equipo-sidebar-nav"
          onClick={() => setMenuAbierto((prev) => !prev)}
        >
          {menuAbierto ? "Cerrar menú" : "Menú"}
        </button>
      </div>

      <aside
        id="equipo-sidebar-nav"
        className={menuAbierto ? "lb-eq-sidebar lb-eq-sidebar--open" : "lb-eq-sidebar"}
        aria-label="Navegación del equipo de inversiones"
      >
        <Link href="/equipo" className="lb-eq-brand" onClick={cerrarMenu}>
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={68}
            height={30}
            priority
            className="lb-eq-logo"
          />
        </Link>
        <span className="lb-eq-portal-label">Originación y comité</span>

        <Suspense fallback={<div className="lb-eq-nav" aria-hidden="true" />}>
          <NavContenido
            usuario={usuario}
            fondos={fondos}
            cantidadSinFondo={cantidadSinFondo}
            puedeVerSinFondo={puedeVerSinFondo}
            totalBandeja={totalBandeja}
            cerrarMenu={cerrarMenu}
          />
        </Suspense>

        <div className="lb-eq-sidebar-footer">
          <div className="lb-eq-user-box">
            <span className="lb-eq-user-name">{usuario.nombre}</span>
            <span className="lb-eq-user-role">
              {ETIQUETA_ROL[usuario.rol]}
              {usuario.soloLectura ? " · Solo lectura" : ""}
            </span>
          </div>
          <Link href="/salir" className="lb-eq-nav-link" onClick={cerrarMenu}>
            Cerrar sesión
          </Link>
        </div>
      </aside>

      <div className="lb-eq-main-frame">{children}</div>
    </div>
  );
}
