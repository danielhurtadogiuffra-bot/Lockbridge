import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ETIQUETA_ROL, puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { ErrorValidacionDocumento, listarRegistrosAuditoria } from "@/server/documentos";
import "./auditoria.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Registro de auditoría",
  description: "Consulta trazable de eventos de acceso, documentos y operaciones del sistema",
};

interface AuditoriaPageProps {
  searchParams: Promise<{
    actor?: string;
    action?: string;
    entityType?: string;
    desde?: string;
    hasta?: string;
  }>;
}

function formatearFechaHora(fecha: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(fecha)
    .replace(/\./g, "");
}

function claseAccion(action: string): string {
  if (action.includes("FAILED") || action.includes("INVALIDA")) {
    return "lb-audit-badge lb-audit-badge--alert";
  }
  if (action.includes("SUBIDO") || action.includes("SUCCESS") || action.includes("ENABLED")) {
    return "lb-audit-badge lb-audit-badge--success";
  }
  return "lb-audit-badge";
}

function resumirMetadata(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") {
    return "Sin detalle adicional";
  }

  const entradas = Object.entries(metadata as Record<string, unknown>).filter(
    ([, valor]) => valor !== null && valor !== undefined && valor !== "",
  );
  if (entradas.length === 0) {
    return "Sin detalle adicional";
  }

  return entradas
    .slice(0, 5)
    .map(([clave, valor]) => {
      const texto = typeof valor === "string" ? valor : JSON.stringify(valor);
      const acortado = texto.length > 40 ? `${texto.slice(0, 37)}...` : texto;
      return `${clave}: ${acortado}`;
    })
    .join(" · ");
}

export default async function AuditoriaPage({ searchParams }: AuditoriaPageProps) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice/auditoria");
  }

  if (!puede(usuario, "auditoria:ver")) {
    redirect("/acceso-denegado");
  }

  const params = await searchParams;
  const actor = params.actor?.trim() ?? "";
  const action = params.action?.trim() ?? "";
  const entityType = params.entityType?.trim() ?? "";
  const desde = params.desde?.trim() ?? "";
  const hasta = params.hasta?.trim() ?? "";

  let errorFiltro: string | null = null;
  let resultado = {
    registros: [] as Awaited<ReturnType<typeof listarRegistrosAuditoria>>["registros"],
    accionesDisponibles: [] as string[],
    entidadesDisponibles: [] as string[],
  };

  try {
    resultado = await listarRegistrosAuditoria(usuario, {
      actor: actor || undefined,
      action: action || undefined,
      entityType: entityType || undefined,
      desde: desde || undefined,
      hasta: hasta || undefined,
      limit: 200,
    });
  } catch (error) {
    if (error instanceof ErrorValidacionDocumento) {
      errorFiltro = error.message;
      resultado = await listarRegistrosAuditoria(usuario, { limit: 200 });
    } else {
      throw error;
    }
  }

  return (
    <div className="lb-audit-page">
      <header className="lb-audit-header">
        <div className="lb-audit-header-left">
          <Link href="/backoffice" className="lb-audit-brand">
            <Image
              src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
              alt="Lockbridge Capital"
              width={91}
              height={40}
              priority
              className="lb-audit-logo"
            />
          </Link>
          <nav aria-label="Navegación de backoffice" className="lb-audit-nav">
            <Link href="/backoffice" className="lb-audit-nav-link">
              Inicio
            </Link>
            <Link href="/backoffice/documentos" className="lb-audit-nav-link">
              Documentos
            </Link>
            <Link
              href="/backoffice/auditoria"
              className="lb-audit-nav-link lb-audit-nav-link--active"
              aria-current="page"
            >
              Auditoría
            </Link>
          </nav>
        </div>
        <span className="lb-audit-user">
          {usuario.nombre ?? usuario.email} · {ETIQUETA_ROL[usuario.rol]}
        </span>
      </header>

      <main className="lb-audit-main">
        <div className="lb-audit-heading">
          <span className="lb-audit-eyebrow">Administración · Control interno</span>
          <h1 className="lb-audit-title">Registro de auditoría</h1>
          <p className="lb-audit-subtitle">
            Consulta restringida a administración. Cada subida, reemplazo, cambio de visibilidad,
            descarga y evento de acceso queda trazado con fecha y responsable.
          </p>
        </div>

        {errorFiltro ? (
          <div role="alert" className="lb-audit-alert">
            {errorFiltro}
          </div>
        ) : null}

        <section className="lb-audit-panel" aria-labelledby="titulo-filtros-auditoria">
          <h2 id="titulo-filtros-auditoria" className="lb-audit-panel-title">
            Filtros de consulta
          </h2>
          <form method="GET" action="/backoffice/auditoria">
            <div className="lb-audit-filters">
              <label className="lb-audit-field">
                Usuario (correo o ID)
                <input
                  type="text"
                  name="actor"
                  className="lb-audit-input"
                  defaultValue={actor}
                  placeholder="Ej. admin@ejemplo.pe"
                />
              </label>

              <label className="lb-audit-field">
                Acción
                <select name="action" className="lb-audit-select" defaultValue={action}>
                  <option value="">Todas las acciones</option>
                  {resultado.accionesDisponibles.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label className="lb-audit-field">
                Entidad
                <select name="entityType" className="lb-audit-select" defaultValue={entityType}>
                  <option value="">Todas las entidades</option>
                  {resultado.entidadesDisponibles.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label className="lb-audit-field">
                Desde
                <input type="date" name="desde" className="lb-audit-input" defaultValue={desde} />
              </label>

              <label className="lb-audit-field">
                Hasta
                <input type="date" name="hasta" className="lb-audit-input" defaultValue={hasta} />
              </label>
            </div>

            <div className="lb-audit-filter-actions" style={{ marginTop: "var(--space-4)" }}>
              <div className="lb-audit-btn-group">
                <button type="submit" className="lb-audit-btn">
                  Aplicar filtros
                </button>
                <Link href="/backoffice/auditoria" className="lb-audit-btn lb-audit-btn--secondary">
                  Limpiar filtros
                </Link>
              </div>
              <span className="lb-audit-count">
                {resultado.registros.length} evento{resultado.registros.length === 1 ? "" : "s"}{" "}
                encontrado{resultado.registros.length === 1 ? "" : "s"}
              </span>
            </div>
          </form>
        </section>

        <section className="lb-audit-table-card" aria-label="Tabla de eventos de auditoría">
          {resultado.registros.length === 0 ? (
            <div className="lb-audit-empty">
              No se encontraron eventos de auditoría para los filtros seleccionados.
            </div>
          ) : (
            <div className="lb-audit-table-wrap">
              <table className="lb-audit-table">
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Usuario</th>
                    <th>Acción</th>
                    <th>Entidad</th>
                    <th>Detalle</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.registros.map((reg) => (
                    <tr key={reg.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{formatearFechaHora(reg.createdAt)}</td>
                      <td>
                        <span>{reg.actorEmail ?? "Sin correo"}</span>
                        {reg.actorId ? (
                          <span className="lb-audit-actor-id lb-audit-mono">{reg.actorId}</span>
                        ) : null}
                      </td>
                      <td>
                        <span className={claseAccion(reg.action)}>{reg.action}</span>
                      </td>
                      <td>
                        <span>{reg.entityType}</span>
                        {reg.entityId ? (
                          <span className="lb-audit-actor-id lb-audit-mono">{reg.entityId}</span>
                        ) : null}
                      </td>
                      <td className="lb-audit-detail">{resumirMetadata(reg.metadata)}</td>
                      <td className="lb-audit-mono">{reg.ipAddress ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
