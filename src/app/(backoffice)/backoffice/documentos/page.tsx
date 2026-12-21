import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ETIQUETA_ROL, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarDocumentosBackoffice, listarFondosBackoffice } from "@/server/documentos";
import { DocumentosClient } from "./documentos-client";
import "./documentos.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Documentos por fondo",
  description: "Gestión versionada de documentos por fondo con control de visibilidad y auditoría",
};

interface BackofficeDocumentosPageProps {
  searchParams: Promise<{ fondoId?: string }>;
}

export default async function BackofficeDocumentosPage({
  searchParams,
}: BackofficeDocumentosPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/documentos");
  }

  if (!puede(usuario, "portal:backoffice") || !puede(usuario, "fondo:ver")) {
    redirect("/acceso-denegado");
  }

  const params = await searchParams;
  const fondos = await listarFondosBackoffice(usuario);
  const fondoIdParam = params.fondoId?.trim() || "";
  const fondoFiltroValido =
    fondoIdParam && fondos.some((f) => f.id === fondoIdParam) ? fondoIdParam : "";

  const documentos = await listarDocumentosBackoffice(usuario, fondoFiltroValido || undefined);
  const documentosSerializados = documentos.map((doc) => ({
    ...doc,
    createdAt: doc.createdAt.toISOString(),
  }));

  const puedeVerAuditoria = puede(usuario, "auditoria:ver");

  return (
    <div className="lb-docs-page">
      <header className="lb-docs-header">
        <div className="lb-docs-header-left">
          <Link href="/backoffice" className="lb-docs-brand">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={91}
              height={40}
              priority
              className="lb-docs-logo"
            />
          </Link>
          <nav aria-label="Navegación de backoffice" className="lb-docs-nav">
            <Link href="/backoffice" className="lb-docs-nav-link">
              Inicio
            </Link>
            <Link
              href="/backoffice/documentos"
              className="lb-docs-nav-link lb-docs-nav-link--active"
              aria-current="page"
            >
              Documentos
            </Link>
            {puedeVerAuditoria ? (
              <Link href="/backoffice/auditoria" className="lb-docs-nav-link">
                Auditoría
              </Link>
            ) : null}
          </nav>
        </div>
        <span className="lb-docs-user">
          {usuario.nombre ?? usuario.email} · {ETIQUETA_ROL[usuario.rol]}
        </span>
      </header>

      <main className="lb-docs-main">
        <div className="lb-docs-heading">
          <span className="lb-docs-eyebrow">Backoffice · Gestión documental</span>
          <h1 className="lb-docs-title">Documentos por fondo</h1>
          <p className="lb-docs-subtitle">
            Sube documentos, publica nuevas versiones conservando el historial íntegro, define qué
            material es visible para los partícipes y descarga con verificación SHA-256.
          </p>
        </div>

        <DocumentosClient
          fondos={fondos}
          documentosIniciales={documentosSerializados}
          fondoFiltroInicial={fondoFiltroValido}
        />
      </main>
    </div>
  );
}
