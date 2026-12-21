import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ETIQUETA_ROL, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarDocumentosInversionista } from "@/server/documentos";
import { DocumentosInversionistaClient } from "./documentos-inversionista-client";
import "./documentos-inversionista.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Documentos",
  description: "Documentos vigentes publicados para tus fondos suscritos",
};

export default async function InversionistaDocumentosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/inversionista/documentos");
  }

  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const { fondos, documentos } = await listarDocumentosInversionista(usuario);
  const documentosSerializados = documentos.map((doc) => ({
    id: doc.id,
    fondoId: doc.fondoId,
    codigoDocumento: doc.codigoDocumento,
    tipo: doc.tipo,
    nombre: doc.nombre,
    nombreArchivo: doc.nombreArchivo,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    fondo: doc.fondo,
  }));

  return (
    <div className="lb-inv-docs-page">
      <header className="lb-inv-docs-header">
        <div className="lb-inv-docs-header-left">
          <Link href="/inversionista" className="lb-inv-docs-brand">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={91}
              height={40}
              priority
              className="lb-inv-docs-logo"
            />
          </Link>
          <nav aria-label="Navegación del portal del inversionista" className="lb-inv-docs-nav">
            <Link href="/inversionista" className="lb-inv-docs-nav-link">
              Mi cartera
            </Link>
            <Link
              href="/inversionista/documentos"
              className="lb-inv-docs-nav-link lb-inv-docs-nav-link--active"
              aria-current="page"
            >
              Documentos
            </Link>
          </nav>
        </div>
        <span className="lb-inv-docs-user">
          {usuario.nombre ?? usuario.email} · {ETIQUETA_ROL[usuario.rol]}
        </span>
      </header>

      <main className="lb-inv-docs-main">
        <div className="lb-inv-docs-heading">
          <span className="lb-inv-docs-eyebrow">Portal del inversionista</span>
          <h1 className="lb-inv-docs-title">Documentos</h1>
          <p className="lb-inv-docs-subtitle">
            Revisa y descarga la versión vigente de los reglamentos, contratos, reportes y material
            de sesiones de seguimiento de tus fondos suscritos.
          </p>
        </div>

        <DocumentosInversionistaClient fondos={fondos} documentos={documentosSerializados} />
      </main>
    </div>
  );
}
