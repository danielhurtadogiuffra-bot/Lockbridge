import { Prisma } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ETIQUETA_ESTADO_FONDO,
  ETIQUETA_TIPO_RENTA,
  VARIANTE_ESTADO_FONDO,
  formatearDecimal,
  formatearFechaCorta,
  formatearMonto,
} from "@/components/backoffice";
import {
  LbAlert,
  LbBadge,
  LbButton,
  LbSectionHeader,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
} from "@/components/ui";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarFondosResumen } from "@/server/fondos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Todos los fondos",
  description: "Resumen operativo de fondos de inversión visibles en Backoffice",
};

const CERO = new Prisma.Decimal(0);

export default async function BackofficeFondosPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/backoffice");
  }
  if (!puede(usuario, "portal:backoffice")) {
    redirect("/acceso-denegado");
  }

  const todosFondos = await listarFondosResumen();
  const fondosVisibles = todosFondos.filter((fondo) =>
    usuario.rol === "ADMIN" ? true : puede(usuario, "fondo:ver", fondo.id),
  );

  const patrimonioPen = fondosVisibles
    .filter((f) => f.moneda === "PEN")
    .reduce((acc, f) => acc.add(f.patrimonioActual.monto), CERO);
  const patrimonioUsd = fondosVisibles
    .filter((f) => f.moneda === "USD")
    .reduce((acc, f) => acc.add(f.patrimonioActual.monto), CERO);
  const operacionesTotales = fondosVisibles.reduce((acc, f) => acc + f.cantidadOperaciones, 0);
  const fondosActivos = fondosVisibles.filter((f) => f.estado === "ACTIVO").length;

  const ultimaFechaCorte = fondosVisibles.reduce<Date | null>((maxFecha, fondo) => {
    const fechaVc = fondo.ultimoValorCuota?.fecha ?? null;
    if (!fechaVc) return maxFecha;
    if (!maxFecha || fechaVc.getTime() > maxFecha.getTime()) return fechaVc;
    return maxFecha;
  }, null);

  const descripcionCierre = ultimaFechaCorte
    ? `Último cierre registrado: ${formatearFechaCorta(ultimaFechaCorte.toISOString())} · datos ficticios`
    : "Resumen operativo por fondo · datos ficticios";

  return (
    <div className="lb-bo-stack">
      <LbSectionHeader
        eyebrow="Backoffice"
        title="Todos los fondos"
        description={descripcionCierre}
      />

      {fondosVisibles.length === 0 ? (
        <LbAlert variant="info" title="Aún no tienes fondos asignados">
          Tu cuenta todavía no tiene fondos asignados para supervisión en Backoffice. Solicita a
          administración que asigne los fondos correspondientes.
        </LbAlert>
      ) : (
        <>
          <section className="lb-bo-kpi-grid" aria-label="Indicadores generales de fondos visibles">
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Fondos visibles</span>
              <span className="lb-bo-kpi-value">{fondosVisibles.length}</span>
              <span className="lb-bo-kpi-meta">{fondosActivos} en estado activo</span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Patrimonio en soles (PEN)</span>
              <span className="lb-bo-kpi-value">
                {formatearMonto(patrimonioPen.toFixed(2), "PEN")}
              </span>
              <span className="lb-bo-kpi-meta">Suma de fondos denominados en PEN</span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Patrimonio en dólares (USD)</span>
              <span className="lb-bo-kpi-value">
                {formatearMonto(patrimonioUsd.toFixed(2), "USD")}
              </span>
              <span className="lb-bo-kpi-meta">Suma de fondos denominados en USD</span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Operaciones registradas</span>
              <span className="lb-bo-kpi-value">{operacionesTotales}</span>
              <span className="lb-bo-kpi-meta">Préstamos y titulizaciones</span>
            </div>
          </section>

          <LbTable
            title="Cartera de fondos"
            meta={`${fondosVisibles.length} ${fondosVisibles.length === 1 ? "fondo" : "fondos"}`}
            caption="Listado de fondos de inversión visibles según permisos del usuario"
            footer="Cada patrimonio se calcula en la moneda original del fondo usando cuotas totales y último valor cuota."
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Fondo</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Partícipes</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Patrimonio</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Valor cuota</LbTableHeaderCell>
                <LbTableHeaderCell>Moneda</LbTableHeaderCell>
                <LbTableHeaderCell>Tipo de renta</LbTableHeaderCell>
                <LbTableHeaderCell>Estado</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {fondosVisibles.map((fondo) => (
                <LbTableRow key={fondo.id}>
                  <LbTableCell wrap>
                    <Link href={`/backoffice/fondos/${fondo.id}`} className="lb-bo-fund-link">
                      {fondo.nombre}
                    </Link>
                    <span className="lb-bo-cell-sub">{fondo.codigo}</span>
                  </LbTableCell>
                  <LbTableCell align="right">{fondo.cantidadParticipes}</LbTableCell>
                  <LbTableCell align="right" strong>
                    {formatearMonto(
                      fondo.patrimonioActual.monto.toFixed(2),
                      fondo.patrimonioActual.moneda,
                    )}
                  </LbTableCell>
                  <LbTableCell align="right">
                    {fondo.ultimoValorCuota
                      ? formatearDecimal(fondo.ultimoValorCuota.valor.toFixed(8), 4)
                      : "—"}
                  </LbTableCell>
                  <LbTableCell>{fondo.moneda}</LbTableCell>
                  <LbTableCell>{ETIQUETA_TIPO_RENTA[fondo.tipoRenta]}</LbTableCell>
                  <LbTableCell>
                    <LbBadge variant={VARIANTE_ESTADO_FONDO[fondo.estado]}>
                      {ETIQUETA_ESTADO_FONDO[fondo.estado]}
                    </LbBadge>
                  </LbTableCell>
                  <LbTableCell align="right">
                    <LbButton
                      href={`/backoffice/fondos/${fondo.id}`}
                      variant="ghost"
                      size="sm"
                      ariaLabel={`Abrir ${fondo.nombre}`}
                    >
                      Abrir →
                    </LbButton>
                  </LbTableCell>
                </LbTableRow>
              ))}
            </LbTableBody>
          </LbTable>
        </>
      )}
    </div>
  );
}
