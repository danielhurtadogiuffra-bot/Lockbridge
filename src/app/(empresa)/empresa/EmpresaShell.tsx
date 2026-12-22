"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import "./empresa.css";

export interface EmpresaShellProps {
  usuarioNombre: string;
  originadorNombre: string | null;
  children: ReactNode;
}

function NavegacionEmpresa({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  const enOperaciones = pathname === "/empresa" || pathname.startsWith("/empresa/operaciones/");

  return (
    <nav className="lb-emp-nav" aria-label="Navegación del portal de originador">
      <Link
        href="/empresa"
        onClick={onNavigate}
        aria-current={enOperaciones ? "page" : undefined}
        className={enOperaciones ? "lb-emp-nav-link lb-emp-nav-link--active" : "lb-emp-nav-link"}
      >
        <span>Mis operaciones</span>
      </Link>
    </nav>
  );
}

export function EmpresaShell({ usuarioNombre, originadorNombre, children }: EmpresaShellProps) {
  const pathname = usePathname() ?? "/empresa";
  const [menuAbierto, setMenuAbierto] = useState(false);

  return (
    <div className="lb-emp-shell">
      <aside className="lb-emp-sidebar" aria-label="Menú lateral">
        <div className="lb-emp-brand-block">
          <Link href="/empresa" className="lb-emp-brand-link">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={91}
              height={40}
              priority
              className="lb-emp-logo"
            />
          </Link>
          <span className="lb-emp-portal-label">Empresa originadora</span>
        </div>

        <NavegacionEmpresa pathname={pathname} />

        <div className="lb-emp-sidebar-footer">
          {originadorNombre ? <span className="lb-emp-org-name">{originadorNombre}</span> : null}
          <span className="lb-emp-user-name">{usuarioNombre}</span>
          <Link href="/salir" className="lb-emp-signout-link">
            Cerrar sesión
          </Link>
        </div>
      </aside>

      <header className="lb-emp-mobile-bar">
        <Link href="/empresa" className="lb-emp-brand-link">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={91}
            height={40}
            priority
            className="lb-emp-logo"
          />
        </Link>

        <button
          type="button"
          className="lb-emp-mobile-toggle"
          aria-expanded={menuAbierto}
          aria-controls="lb-emp-mobile-nav"
          onClick={() => setMenuAbierto((previo) => !previo)}
        >
          {menuAbierto ? "Cerrar" : "Menú"}
        </button>
      </header>

      {menuAbierto ? (
        <div id="lb-emp-mobile-nav" className="lb-emp-mobile-drawer">
          <NavegacionEmpresa pathname={pathname} onNavigate={() => setMenuAbierto(false)} />
          <div className="lb-emp-sidebar-footer">
            {originadorNombre ? <span className="lb-emp-org-name">{originadorNombre}</span> : null}
            <span className="lb-emp-user-name">{usuarioNombre}</span>
            <Link
              href="/salir"
              className="lb-emp-signout-link"
              onClick={() => setMenuAbierto(false)}
            >
              Cerrar sesión
            </Link>
          </div>
        </div>
      ) : null}

      <main className="lb-emp-content">
        <div className="lb-emp-container">{children}</div>
      </main>
    </div>
  );
}
