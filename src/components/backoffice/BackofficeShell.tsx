"use client";

import { type ReactNode, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ETIQUETA_ROL, type RolUsuario } from "@/lib/acceso";
import type { MonedaCodigo } from "@/lib/fondos";
import "./backoffice.css";

export interface FondoNavItem {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
}

export interface UsuarioNavBackoffice {
  nombre: string;
  email: string;
  rol: RolUsuario;
}

export interface BackofficeShellProps {
  usuario: UsuarioNavBackoffice;
  fondos: readonly FondoNavItem[];
  children: ReactNode;
}

interface HerramientaNavItem {
  href: string;
  label: string;
  soloAdmin?: boolean;
}

const HERRAMIENTAS_NAV: readonly HerramientaNavItem[] = [
  { href: "/backoffice/importar", label: "Importar cuotas" },
  { href: "/backoffice/one-sheet", label: "One Sheet" },
  { href: "/backoffice/documentos", label: "Documentos" },
  { href: "/backoffice/cierre", label: "Cierre mensual" },
  { href: "/backoffice/abonos", label: "Abonos" },
  { href: "/backoffice/conciliacion", label: "Conciliación" },
  { href: "/backoffice/suscripciones", label: "Suscripciones" },
  { href: "/backoffice/cumplimiento", label: "Cumplimiento" },
  { href: "/backoffice/supervision", label: "Supervisión" },
  { href: "/backoffice/reportes", label: "Reportes" },
  { href: "/backoffice/usuarios", label: "Usuarios", soloAdmin: true },
  { href: "/backoffice/auditoria", label: "Auditoría", soloAdmin: true },
  { href: "/backoffice/correos", label: "Correos" },
];

/**
 * Marco principal del portal de Backoffice con barra lateral navy, selector de fondos
 * permitidos, herramientas operativas y navegación colapsable en móvil.
 *
 * @example
 * ```tsx
 * <BackofficeShell usuario={usuario} fondos={fondosVisibles}>
 *   {children}
 * </BackofficeShell>
 * ```
 */
export function BackofficeShell({ usuario, fondos, children }: BackofficeShellProps) {
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  const esTodosFondos = pathname === "/backoffice";
  const herramientasVisibles = HERRAMIENTAS_NAV.filter(
    (item) => !item.soloAdmin || usuario.rol === "ADMIN",
  );

  function cerrarMenu() {
    setMenuAbierto(false);
  }

  return (
    <div className="lb-bo-layout">
      <div className="lb-bo-mobile-bar">
        <Link href="/backoffice" className="lb-bo-mobile-brand">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={59}
            height={26}
            priority
            className="lb-bo-logo"
          />
        </Link>
        <button
          type="button"
          className="lb-bo-mobile-toggle"
          aria-expanded={menuAbierto}
          aria-controls="backoffice-sidebar-nav"
          onClick={() => setMenuAbierto((prev) => !prev)}
        >
          {menuAbierto ? "Cerrar menú" : "Menú"}
        </button>
      </div>

      <aside
        id="backoffice-sidebar-nav"
        className={menuAbierto ? "lb-bo-sidebar lb-bo-sidebar--open" : "lb-bo-sidebar"}
        aria-label="Navegación de Backoffice"
      >
        <Link href="/backoffice" className="lb-bo-brand" onClick={cerrarMenu}>
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={68}
            height={30}
            priority
            className="lb-bo-logo"
          />
        </Link>
        <span className="lb-bo-portal-label">Backoffice</span>

        <nav className="lb-bo-nav" aria-label="Menú principal de Backoffice">
          <Link
            href="/backoffice"
            className={esTodosFondos ? "lb-bo-nav-link lb-bo-nav-link--active" : "lb-bo-nav-link"}
            aria-current={esTodosFondos ? "page" : undefined}
            onClick={cerrarMenu}
          >
            Todos los fondos
          </Link>

          <span className="lb-bo-nav-section">Fondos</span>
          {fondos.length === 0 ? (
            <span className="lb-bo-nav-empty">Sin fondos asignados</span>
          ) : (
            fondos.map((fondo) => {
              const href = `/backoffice/fondos/${fondo.id}`;
              const activo = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={fondo.id}
                  href={href}
                  className={activo ? "lb-bo-nav-link lb-bo-nav-link--active" : "lb-bo-nav-link"}
                  aria-current={activo ? "page" : undefined}
                  onClick={cerrarMenu}
                >
                  <span className="lb-bo-nav-link-copy">
                    <span className="lb-bo-nav-link-title">{fondo.nombre}</span>
                    <span className="lb-bo-nav-link-sub">
                      {fondo.codigo} · {fondo.moneda}
                    </span>
                  </span>
                </Link>
              );
            })
          )}

          <span className="lb-bo-nav-section">Operación</span>
          {herramientasVisibles.map((item) => {
            const activo = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={activo ? "lb-bo-nav-link lb-bo-nav-link--active" : "lb-bo-nav-link"}
                aria-current={activo ? "page" : undefined}
                onClick={cerrarMenu}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="lb-bo-sidebar-footer">
          <div className="lb-bo-user-box">
            <span className="lb-bo-user-name">{usuario.nombre}</span>
            <span className="lb-bo-user-role">{ETIQUETA_ROL[usuario.rol]}</span>
          </div>
          <Link href="/salir" className="lb-bo-nav-link" onClick={cerrarMenu}>
            Cerrar sesión
          </Link>
        </div>
      </aside>

      <main className="lb-bo-main">{children}</main>
    </div>
  );
}
