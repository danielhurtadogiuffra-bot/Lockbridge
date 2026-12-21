import Link from "next/link";
import { redirect } from "next/navigation";
import {
  OperacionesFondoRail,
  formatearFechaCorta,
  formatearMontoOriginacion,
  porcentajeSeguro,
  varianteBadgeEtapa,
} from "@/components/equipo";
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
import {
  ETIQUETA_ETAPA_OPERACION,
  ETIQUETA_TIPO_OPERACION_ORG,
  ErrorOriginacion,
  SIN_FONDO_ID,
} from "@/lib/originacion";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { obtenerResumenFondoOriginacion } from "@/server/originacion";

export const dynamic = "force-dynamic";

export default async function EquipoResumenFondoPage({
  searchParams,
}: {
  searchParams: Promise<{ fondo?: string }>;
}) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/equipo");
  }

  const { fondo } = await searchParams;

  let resumen;
  try {
    resumen = await obtenerResumenFondoOriginacion(usuario, fondo ?? null);
  } catch (error) {
    if (error instanceof ErrorOriginacion && error.statusHttp === 403) {
      redirect("/acceso-denegado");
    }
    return (
      <main className="lb-eq-content">
        <LbAlert variant="danger" title="No se pudo cargar el fondo">
          {error instanceof ErrorOriginacion
            ? error.message
            : "Ocurrió un error al consultar las operaciones."}
        </LbAlert>
        <div>
          <LbButton href="/equipo" variant="secondary">
            Volver a Originación
          </LbButton>
        </div>
      </main>
    );
  }

  const fondoParam = resumen.fondo.esSinFondo ? SIN_FONDO_ID : (resumen.fondo.id ?? SIN_FONDO_ID);
  const monedaBase = resumen.kpis.multimoneda ? null : resumen.kpis.monedaBase;
  const totalNum = Number(resumen.kpis.totalRegistrado);
  const pctDesembolsado = porcentajeSeguro(Number(resumen.kpis.desembolsado), totalNum);
  const pctFormalizacion = porcentajeSeguro(Number(resumen.kpis.enFormalizacion), totalNum);
  const pctEvaluacion = porcentajeSeguro(Number(resumen.kpis.enEvaluacionYComite), totalNum);
  const pctProspectos = porcentajeSeguro(Number(resumen.kpis.prospectos), totalNum);

  return (
    <div className="lb-eq-workspace">
      <OperacionesFondoRail
        fondoParam={fondoParam}
        fondoNombre={resumen.fondo.nombre}
        operaciones={resumen.operaciones}
        enResumenFondo
        puedeEditar={resumen.puedeEditar}
      />

      <main className="lb-eq-content">
        <LbSectionHeader
          eyebrow={resumen.fondo.esSinFondo ? "Cartera en evaluación" : resumen.fondo.codigo}
          title={resumen.fondo.nombre}
          description={
            resumen.fondo.esSinFondo
              ? "Prospectos y operaciones en evaluación preliminar pendientes de asignar a un fondo destino."
              : `Seguimiento de originación del fondo${resumen.fondo.moneda ? ` en ${resumen.fondo.moneda}` : ""}.`
          }
          actions={
            resumen.puedeEditar ? (
              <LbButton
                href={`/equipo/nueva-operacion?fondo=${encodeURIComponent(fondoParam)}`}
                variant="primary"
              >
                + Nueva operación
              </LbButton>
            ) : (
              <LbBadge variant="neutral">Solo lectura</LbBadge>
            )
          }
        />

        {resumen.kpis.multimoneda ? (
          <LbAlert variant="info" title="Operaciones en distintas monedas">
            Este grupo contiene montos en PEN y USD. Revisa el importe y la moneda explícita en cada
            fila de la tabla inferior.
          </LbAlert>
        ) : null}

        <section className="lb-eq-kpi-grid" aria-label="Indicadores del fondo">
          <div className="lb-eq-kpi">
            <span className="lb-eq-kpi-label">Desembolsado</span>
            <span className="lb-eq-kpi-value">
              {resumen.kpis.multimoneda
                ? `${resumen.kpis.cantidadDesembolsado} ops`
                : formatearMontoOriginacion(resumen.kpis.desembolsado, monedaBase)}
            </span>
            <span className="lb-eq-kpi-note">
              {resumen.kpis.cantidadDesembolsado}{" "}
              {resumen.kpis.cantidadDesembolsado === 1 ? "operación" : "operaciones"}
            </span>
          </div>

          <div className="lb-eq-kpi">
            <span className="lb-eq-kpi-label">En formalización</span>
            <span className="lb-eq-kpi-value">
              {resumen.kpis.multimoneda
                ? `${resumen.kpis.cantidadFormalizacion} ops`
                : formatearMontoOriginacion(resumen.kpis.enFormalizacion, monedaBase)}
            </span>
            <span className="lb-eq-kpi-note">
              {resumen.kpis.cantidadFormalizacion}{" "}
              {resumen.kpis.cantidadFormalizacion === 1 ? "operación" : "operaciones"}
            </span>
          </div>

          <div className="lb-eq-kpi">
            <span className="lb-eq-kpi-label">Evaluación y comité</span>
            <span className="lb-eq-kpi-value">
              {resumen.kpis.multimoneda
                ? `${resumen.kpis.cantidadEvaluacionYComite} ops`
                : formatearMontoOriginacion(resumen.kpis.enEvaluacionYComite, monedaBase)}
            </span>
            <span className="lb-eq-kpi-note">
              {resumen.kpis.cantidadEvaluacionYComite}{" "}
              {resumen.kpis.cantidadEvaluacionYComite === 1 ? "operación" : "operaciones"}
            </span>
          </div>

          <div className="lb-eq-kpi">
            <span className="lb-eq-kpi-label">Prospectos</span>
            <span className="lb-eq-kpi-value">
              {resumen.kpis.multimoneda
                ? `${resumen.kpis.cantidadProspectos} ops`
                : formatearMontoOriginacion(resumen.kpis.prospectos, monedaBase)}
            </span>
            <span className="lb-eq-kpi-note">
              {resumen.kpis.cantidadProspectos}{" "}
              {resumen.kpis.cantidadProspectos === 1 ? "operación" : "operaciones"}
            </span>
          </div>
        </section>

        {!resumen.kpis.multimoneda && totalNum > 0 ? (
          <section className="lb-eq-card" aria-label="Distribución por etapa">
            <div className="lb-eq-card-head">
              <div>
                <h2 className="lb-eq-card-title">Distribución de montos por etapa</h2>
                <p className="lb-eq-card-sub">
                  Total registrado:{" "}
                  {formatearMontoOriginacion(resumen.kpis.totalRegistrado, monedaBase)}
                </p>
              </div>
            </div>
            <div
              className="lb-eq-stacked-bar"
              role="img"
              aria-label="Distribución porcentual de montos por etapa"
            >
              {pctDesembolsado > 0 ? (
                <div
                  className="lb-eq-seg lb-eq-seg--desembolsado"
                  style={{ width: `${pctDesembolsado}%` }}
                  title={`Desembolsado: ${pctDesembolsado}%`}
                />
              ) : null}
              {pctFormalizacion > 0 ? (
                <div
                  className="lb-eq-seg lb-eq-seg--formalizacion"
                  style={{ width: `${pctFormalizacion}%` }}
                  title={`Formalización: ${pctFormalizacion}%`}
                />
              ) : null}
              {pctEvaluacion > 0 ? (
                <div
                  className="lb-eq-seg lb-eq-seg--evaluacion"
                  style={{ width: `${pctEvaluacion}%` }}
                  title={`Evaluación y comité: ${pctEvaluacion}%`}
                />
              ) : null}
              {pctProspectos > 0 ? (
                <div
                  className="lb-eq-seg lb-eq-seg--prospectos"
                  style={{ width: `${pctProspectos}%` }}
                  title={`Prospectos: ${pctProspectos}%`}
                />
              ) : null}
            </div>
            <div className="lb-eq-legend">
              <span className="lb-eq-legend-item">
                <span className="lb-eq-dot lb-eq-seg--desembolsado" />
                Desembolsado ({pctDesembolsado}%)
              </span>
              <span className="lb-eq-legend-item">
                <span className="lb-eq-dot lb-eq-seg--formalizacion" />
                Formalización ({pctFormalizacion}%)
              </span>
              <span className="lb-eq-legend-item">
                <span className="lb-eq-dot lb-eq-seg--evaluacion" />
                Evaluación y comité ({pctEvaluacion}%)
              </span>
              <span className="lb-eq-legend-item">
                <span className="lb-eq-dot lb-eq-seg--prospectos" />
                Prospectos ({pctProspectos}%)
              </span>
            </div>
          </section>
        ) : null}

        <section className="lb-eq-card">
          <div className="lb-eq-card-head">
            <div>
              <h2 className="lb-eq-card-title">Operaciones</h2>
              <p className="lb-eq-card-sub">
                Selecciona una operación para abrir su ficha, solicitud de información y evaluación.
              </p>
            </div>
          </div>

          {resumen.operaciones.length === 0 ? (
            <p className="lb-eq-muted">
              Aún no hay operaciones registradas en {resumen.fondo.nombre}.
            </p>
          ) : (
            <div className="lb-eq-table-wrap">
              <LbTable>
                <LbTableHead>
                  <LbTableRow>
                    <LbTableHeaderCell>Operación</LbTableHeaderCell>
                    <LbTableHeaderCell>Tipo</LbTableHeaderCell>
                    <LbTableHeaderCell align="right">Monto</LbTableHeaderCell>
                    <LbTableHeaderCell>Etapa</LbTableHeaderCell>
                    <LbTableHeaderCell>Responsable</LbTableHeaderCell>
                    <LbTableHeaderCell>Próxima acción</LbTableHeaderCell>
                  </LbTableRow>
                </LbTableHead>
                <LbTableBody>
                  {resumen.operaciones.map((op) => (
                    <LbTableRow key={op.id}>
                      <LbTableCell>
                        <Link
                          href={`/equipo/operaciones/${encodeURIComponent(op.id)}`}
                          className="lb-eq-inline-link"
                        >
                          {op.nombre}
                        </Link>
                        {op.originadorNombre ? (
                          <div className="lb-eq-muted">{op.originadorNombre}</div>
                        ) : null}
                      </LbTableCell>
                      <LbTableCell>{ETIQUETA_TIPO_OPERACION_ORG[op.tipo]}</LbTableCell>
                      <LbTableCell align="right">
                        {formatearMontoOriginacion(op.monto, op.moneda)}
                      </LbTableCell>
                      <LbTableCell>
                        <LbBadge variant={varianteBadgeEtapa(op.etapa)}>
                          {ETIQUETA_ETAPA_OPERACION[op.etapa]}
                        </LbBadge>
                        {op.diasEnEtapa !== null ? (
                          <div className={op.alertaRetraso ? "lb-eq-danger-text" : "lb-eq-muted"}>
                            {op.diasEnEtapa} d
                          </div>
                        ) : null}
                      </LbTableCell>
                      <LbTableCell>{op.responsableNombre ?? "Sin asignar"}</LbTableCell>
                      <LbTableCell>{op.proximaAccion ?? "—"}</LbTableCell>
                    </LbTableRow>
                  ))}
                </LbTableBody>
              </LbTable>
            </div>
          )}
        </section>

        <section className="lb-eq-card">
          <div className="lb-eq-card-head">
            <div>
              <h2 className="lb-eq-card-title">Pendientes del fondo</h2>
              <p className="lb-eq-card-sub">
                Ítems y evaluaciones ordenados por antigüedad para priorizar el seguimiento.
              </p>
            </div>
            <LbButton href="/equipo/bandeja" variant="secondary" size="sm">
              Ver bandeja completa
            </LbButton>
          </div>

          {resumen.pendientesFondo.length === 0 ? (
            <p className="lb-eq-muted">No hay pendientes abiertos en este fondo.</p>
          ) : (
            <div className="lb-eq-table-wrap">
              <LbTable>
                <LbTableHead>
                  <LbTableRow>
                    <LbTableHeaderCell>Fecha</LbTableHeaderCell>
                    <LbTableHeaderCell>Operación</LbTableHeaderCell>
                    <LbTableHeaderCell>Detalle</LbTableHeaderCell>
                    <LbTableHeaderCell>Asignado a</LbTableHeaderCell>
                    <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
                  </LbTableRow>
                </LbTableHead>
                <LbTableBody>
                  {resumen.pendientesFondo.slice(0, 8).map((item) => (
                    <LbTableRow key={item.id}>
                      <LbTableCell>{formatearFechaCorta(item.fechaReferencia)}</LbTableCell>
                      <LbTableCell>{item.operacionNombre}</LbTableCell>
                      <LbTableCell>{item.detalle}</LbTableCell>
                      <LbTableCell>{item.asignadoA}</LbTableCell>
                      <LbTableCell align="right">
                        <Link
                          href={`/equipo/operaciones/${encodeURIComponent(item.operacionId)}?tab=${item.pestanaDestino}`}
                          className="lb-eq-inline-link"
                        >
                          {item.accionEtiqueta}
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
    </div>
  );
}
