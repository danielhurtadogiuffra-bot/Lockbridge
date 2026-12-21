import Link from "next/link";
import { redirect } from "next/navigation";
import { formatearFechaCorta } from "@/components/equipo";
import {
  LbBadge,
  LbSectionHeader,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
} from "@/components/ui";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarBandejaOriginacion } from "@/server/originacion";

export const dynamic = "force-dynamic";

export default async function BandejaRevisionPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo/bandeja");
  }

  const bandeja = await listarBandejaOriginacion(usuario);

  return (
    <main className="lb-eq-content">
      <LbSectionHeader
        eyebrow="Seguimiento transversal"
        title="Bandeja de revisión"
        description="Pendientes de todos los fondos asignados ordenados por antigüedad, empezando por los más antiguos."
        actions={
          <LbBadge variant={bandeja.total > 0 ? "warning" : "success"}>
            {bandeja.total} {bandeja.total === 1 ? "pendiente" : "pendientes"}
          </LbBadge>
        }
      />

      <section className="lb-eq-card">
        {bandeja.elementos.length === 0 ? (
          <p className="lb-eq-muted">
            No tienes documentos ni evaluaciones pendientes por revisar.
          </p>
        ) : (
          <div className="lb-eq-table-wrap">
            <LbTable>
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Fecha</LbTableHeaderCell>
                  <LbTableHeaderCell>Fondo</LbTableHeaderCell>
                  <LbTableHeaderCell>Operación</LbTableHeaderCell>
                  <LbTableHeaderCell>Pendiente</LbTableHeaderCell>
                  <LbTableHeaderCell>Asignado a</LbTableHeaderCell>
                  <LbTableHeaderCell>Prioridad</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {bandeja.elementos.map((el) => (
                  <LbTableRow key={el.id}>
                    <LbTableCell>{formatearFechaCorta(el.fechaReferencia)}</LbTableCell>
                    <LbTableCell>{el.fondoNombre}</LbTableCell>
                    <LbTableCell>
                      <Link
                        href={`/equipo/operaciones/${encodeURIComponent(el.operacionId)}?tab=${el.pestanaDestino}`}
                        className="lb-eq-inline-link"
                      >
                        {el.operacionNombre}
                      </Link>
                    </LbTableCell>
                    <LbTableCell>{el.detalle}</LbTableCell>
                    <LbTableCell>{el.asignadoA}</LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={el.prioridad === "alta" ? "danger" : "neutral"}>
                        {el.prioridad === "alta" ? "Alta" : "Media"}
                      </LbBadge>
                    </LbTableCell>
                    <LbTableCell align="right">
                      <Link
                        href={`/equipo/operaciones/${encodeURIComponent(el.operacionId)}?tab=${el.pestanaDestino}`}
                        className="lb-eq-inline-link"
                      >
                        {el.accionEtiqueta}
                      </Link>
                    </LbTableCell>
                  </LbTableRow>
                ))}
              </LbTableBody>
            </LbTable>
          </div>
        )}
      </section>
    </main>
  );
}
