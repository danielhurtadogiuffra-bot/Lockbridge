import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ETIQUETA_ROL, portalPrincipalPorRol } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Acceso restringido",
  description: "Tu rol actual no cuenta con permisos para acceder a este portal",
};

export default async function AccesoDenegadoPage() {
  const usuario = await obtenerUsuarioActual();
  const destinoPermitido = usuario ? portalPrincipalPorRol(usuario.rol) : "/ingresar";

  return (
    <section className="lb-auth-card" aria-labelledby="titulo-acceso-denegado">
      <Image
        src="/brand/logos/lockbridge-horizontal-color.svg"
        alt="Lockbridge Capital"
        width={140}
        height={34}
        className="lb-auth-card-logo"
      />

      <div className="lb-auth-heading">
        <span className="lb-auth-eyebrow">Acceso restringido</span>
        <h1 id="titulo-acceso-denegado" className="lb-auth-title">
          No tienes permiso para este portal
        </h1>
        <p className="lb-auth-subtitle">
          Tu cuenta no cuenta con autorización para ingresar a la sección solicitada. Si consideras
          que deberías tener acceso, comunícate con administración.
        </p>
      </div>

      {usuario ? (
        <div className="lb-auth-meta-row">
          <span className="lb-auth-meta-label">Rol actual</span>
          <span className="lb-auth-meta-value">{ETIQUETA_ROL[usuario.rol]}</span>
        </div>
      ) : null}

      <div className="lb-auth-actions">
        <Link href={destinoPermitido} className="lb-auth-btn">
          {usuario ? "Ir a mi portal" : "Iniciar sesión"}
        </Link>
        {usuario ? (
          <Link href="/salir" className="lb-auth-btn lb-auth-btn--secondary">
            Cerrar sesión
          </Link>
        ) : null}
      </div>
    </section>
  );
}
