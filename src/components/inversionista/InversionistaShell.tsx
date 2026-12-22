"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import "./inversionista.css";

interface EnlaceActivo {
  href: string;
  etiqueta: string;
  exacto?: boolean;
}

const ENLACES_ACTIVOS: readonly EnlaceActivo[] = [
  { href: "/inversionista", etiqueta: "Mi cartera", exacto: true },
  { href: "/inversionista/one-sheet", etiqueta: "One Sheet" },
  { href: "/inversionista/documentos", etiqueta: "Documentos" },
  { href: "/inversionista/nuevas-inversiones", etiqueta: "Nuevas inversiones" },
  { href: "/inversionista/suscribir", etiqueta: "Solicitudes" },
  { href: "/inversionista/mis-datos", etiqueta: "Mis datos" },
];

const ACCESOS_PROXIMAMENTE: readonly string[] = [];

export interface InversionistaShellProps {
  usuarioNombre: string;
  children: ReactNode;
}

function esRutaActiva(pathname: string, enlace: EnlaceActivo): boolean {
  if (enlace.exacto) {
    return pathname === enlace.href;
  }
  return pathname === enlace.href || pathname.startsWith(`${enlace.href}/`);
}

function ListaNavegacion({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="lb-inv-nav" aria-label="Navegación del portal del inversionista">
      {ENLACES_ACTIVOS.map((enlace) => {
        const activa = esRutaActiva(pathname, enlace);
        return (
          <Link
            key={enlace.href}
            href={enlace.href}
            onClick={onNavigate}
            aria-current={activa ? "page" : undefined}
            className={activa ? "lb-inv-nav-link lb-inv-nav-link--active" : "lb-inv-nav-link"}
          >
            <span>{enlace.etiqueta}</span>
          </Link>
        );
      })}

      <hr className="lb-inv-nav-divider" />

      {ACCESOS_PROXIMAMENTE.map((etiqueta) => (
        <span
          key={etiqueta}
          className="lb-inv-nav-disabled"
          aria-disabled="true"
          title="Disponible en una siguiente fase"
        >
          <span>{etiqueta}</span>
          <span className="lb-inv-soon-pill">Próximamente</span>
        </span>
      ))}
    </nav>
  );
}

export function InversionistaShell({ usuarioNombre, children }: InversionistaShellProps) {
  const pathname = usePathname() ?? "/inversionista";
  const [menuAbierto, setMenuAbierto] = useState(false);

  return (
    <div className="lb-inv-shell">
      <aside className="lb-inv-sidebar" aria-label="Menú lateral">
        <div className="lb-inv-brand-block">
          <Link href="/inversionista" className="lb-inv-brand-link">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={91}
              height={40}
              priority
              className="lb-inv-logo"
            />
          </Link>
          <span className="lb-inv-portal-label">Portal del inversionista</span>
        </div>

        <ListaNavegacion pathname={pathname} />

        <div className="lb-inv-sidebar-footer">
          <span className="lb-inv-user-name">{usuarioNombre}</span>
          <Link href="/salir" className="lb-inv-signout-link">
            Cerrar sesión
          </Link>
        </div>
      </aside>

      <header className="lb-inv-mobile-bar">
        <Link href="/inversionista" className="lb-inv-brand-link">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={91}
            height={40}
            priority
            className="lb-inv-logo"
          />
        </Link>

        <button
          type="button"
          className="lb-inv-mobile-toggle"
          aria-expanded={menuAbierto}
          aria-controls="lb-inv-mobile-nav"
          onClick={() => setMenuAbierto((previo) => !previo)}
        >
          {menuAbierto ? "Cerrar" : "Menú"}
        </button>
      </header>

      {menuAbierto && (
        <div id="lb-inv-mobile-nav" className="lb-inv-mobile-drawer">
          <ListaNavegacion pathname={pathname} onNavigate={() => setMenuAbierto(false)} />
          <div className="lb-inv-sidebar-footer">
            <span className="lb-inv-user-name">{usuarioNombre}</span>
            <Link
              href="/salir"
              className="lb-inv-signout-link"
              onClick={() => setMenuAbierto(false)}
            >
              Cerrar sesión
            </Link>
          </div>
        </div>
      )}

      <main className="lb-inv-content">
        <div className="lb-inv-container">{children}</div>
      </main>
    </div>
  );
}
