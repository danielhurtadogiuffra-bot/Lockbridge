import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LbBadge, LbButton } from "@/components/ui";
import { debeConfigurarSegundoFactor, puede } from "@/lib/acceso";
import {
  AVISO_RENTABILIDAD_HISTORICA,
  ETIQUETA_ESTADO_CUOTA_CATALOGO,
  ETIQUETA_ESTADO_FONDO_CATALOGO,
  ETIQUETA_ESTADO_GARANTIA_CATALOGO,
  ETIQUETA_ESTADO_OPERACION_CATALOGO,
  ETIQUETA_TIPO_DOCUMENTO_CATALOGO,
  ETIQUETA_TIPO_GARANTIA_CATALOGO,
  ETIQUETA_TIPO_OPERACION_CATALOGO,
  ETIQUETA_TIPO_RENTA_CATALOGO,
  formatearFechaCortaCatalogo,
  formatearMontoCatalogo,
  formatearPorcentajeCatalogo,
  formatearTamanoArchivoCatalogo,
  nombreMonedaCatalogo,
} from "@/lib/catalogo";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { ErrorCatalogoNoEncontrado, obtenerFichaInversionista } from "@/server/catalogo";
import { ComposicionPieChart } from "../composicion-pie-chart";
import { FaqsAcordeon } from "../faqs-acordeon";
import { SimuladorRetorno } from "../simulador-retorno";
import "../catalogo.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Ficha del fondo",
  description: "Información estructurada del fondo para el inversionista.",
};

interface FichaFondoPageProps {
  params: Promise<{ codigo: string }>;
}

function dividirBloquesEstructura(texto: string): string[] {
  return texto
    .split(/\n+/)
    .map((linea) => linea.trim())
    .filter(Boolean);
}

export default async function FichaFondoInversionistaPage({ params }: FichaFondoPageProps) {
  const { codigo } = await params;
  const destino = `/inversionista/nuevas-inversiones/${encodeURIComponent(codigo)}`;
  const usuario = await obtenerUsuarioActual();

  if (!usuario) {
    redirect(`/ingresar?destino=${encodeURIComponent(destino)}`);
  }
  if (usuario.requiereCambioClave) {
    redirect(`/cambiar-clave?destino=${encodeURIComponent(destino)}`);
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect(`/segundo-factor?configurar=1&destino=${encodeURIComponent(destino)}`);
  }
  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  let resultado;
  try {
    resultado = await obtenerFichaInversionista(usuario, codigo);
  } catch (error) {
    if (error instanceof ErrorCatalogoNoEncontrado) {
      notFound();
    }
    throw error;
  }

  const { fondo } = resultado;
  const esVariable = fondo.tipoRenta === "VARIABLE";

  // Compuerta de cumplimiento: sin alta aprobada no se renderizan operaciones, originadores, garantías ni documentos.
  if (resultado.estado === "ALTA_PENDIENTE") {
    return (
      <div className="lb-cat-page">
        <Link href="/inversionista/nuevas-inversiones" className="lb-cat-back-link">
          ← Todas las oportunidades
        </Link>

        <section
          className={esVariable ? "lb-cat-hero lb-cat-hero--variable" : "lb-cat-hero"}
          aria-label={fondo.nombre}
        >
          <div className="lb-cat-hero-top">
            <span className="lb-cat-band-eyebrow">
              {ETIQUETA_TIPO_RENTA_CATALOGO[fondo.tipoRenta]} · {fondo.moneda}
            </span>
            <span
              className={
                fondo.estado === "EN_CAPTACION"
                  ? "lb-cat-band-pill lb-cat-band-pill--captacion"
                  : "lb-cat-band-pill"
              }
            >
              {ETIQUETA_ESTADO_FONDO_CATALOGO[fondo.estado]}
            </span>
          </div>
          <h1 className="lb-cat-hero-title">{fondo.nombre}</h1>
          {fondo.resumenCorto ? <p className="lb-cat-hero-summary">{fondo.resumenCorto}</p> : null}
        </section>

        <section className="lb-cat-gate-card" aria-labelledby="alta-pendiente-titulo">
          <h2 id="alta-pendiente-titulo" className="lb-cat-gate-title">
            Completa tu alta para consultar la ficha completa
          </h2>
          <p className="lb-cat-gate-text">
            Por requisitos de cumplimiento y debida diligencia, el detalle completo de este fondo
            (tesis, estructura, operaciones, originadores, garantías, cronograma y documentos) se
            habilita una vez que tu alta de inversionista sea aprobada por el equipo de
            cumplimiento.
          </p>
          <div className="lb-cat-gate-actions">
            <Link href="/inversionista/identidad" className="lb-cat-btn-primary">
              Ir a validación de identidad
            </Link>
            <Link href="/inversionista/mis-datos" className="lb-cat-btn-secondary">
              Revisar mis datos y ficha
            </Link>
          </div>
        </section>

        <section className="lb-cat-kpi-grid" aria-label="Resumen básico del fondo">
          <div className="lb-cat-kpi">
            <span className="lb-cat-kpi-label">Rentabilidad objetivo</span>
            <span className="lb-cat-kpi-value lb-cat-kpi-value--accent">
              {formatearPorcentajeCatalogo(fondo.rentabilidadObjetivoPct, 1)} anual
            </span>
            <span className="lb-cat-kpi-sub">En {nombreMonedaCatalogo(fondo.moneda)}</span>
          </div>
          <div className="lb-cat-kpi">
            <span className="lb-cat-kpi-label">Plazo referencial</span>
            <span className="lb-cat-kpi-value">{fondo.plazoMeses} meses</span>
          </div>
          <div className="lb-cat-kpi">
            <span className="lb-cat-kpi-label">Monto mínimo</span>
            <span className="lb-cat-kpi-value">
              {formatearMontoCatalogo(fondo.montoMinimo, fondo.moneda, 0)}
            </span>
          </div>
          <div className="lb-cat-kpi">
            <span className="lb-cat-kpi-label">Frecuencia de pagos</span>
            <span className="lb-cat-kpi-value">{fondo.frecuenciaPagos ?? "Por confirmar"}</span>
          </div>
        </section>
      </div>
    );
  }

  const { ficha, kpis, composicion, operaciones, cronogramaPagos, documentos } = resultado;
  const pasosEstructura = dividirBloquesEstructura(ficha.estructura);

  return (
    <div className="lb-cat-page">
      <Link href="/inversionista/nuevas-inversiones" className="lb-cat-back-link">
        ← Todas las oportunidades
      </Link>

      <section
        className={esVariable ? "lb-cat-hero lb-cat-hero--variable" : "lb-cat-hero"}
        aria-label={fondo.nombre}
      >
        <div className="lb-cat-hero-top">
          <span className="lb-cat-band-eyebrow">
            {fondo.codigo} · {ETIQUETA_TIPO_RENTA_CATALOGO[fondo.tipoRenta]} · {fondo.moneda}
          </span>
          <span
            className={
              fondo.estado === "EN_CAPTACION"
                ? "lb-cat-band-pill lb-cat-band-pill--captacion"
                : "lb-cat-band-pill"
            }
          >
            {ETIQUETA_ESTADO_FONDO_CATALOGO[fondo.estado]}
          </span>
        </div>
        <h1 className="lb-cat-hero-title">{fondo.nombre}</h1>
        {fondo.resumenCorto ? <p className="lb-cat-hero-summary">{fondo.resumenCorto}</p> : null}
        {fondo.estado === "EN_CAPTACION" || fondo.estado === "ACTIVO" ? (
          <div className="lb-cat-gate-actions">
            <LbButton
              variant="accent"
              href={`/inversionista/suscribir?fondo=${encodeURIComponent(fondo.codigo)}`}
            >
              Suscribir en este fondo
            </LbButton>
          </div>
        ) : null}
      </section>

      <section className="lb-cat-kpi-grid" aria-label="Indicadores principales del fondo">
        <div className="lb-cat-kpi">
          <span className="lb-cat-kpi-label">Rentabilidad objetivo</span>
          <span className="lb-cat-kpi-value lb-cat-kpi-value--accent">
            {formatearPorcentajeCatalogo(kpis.rentabilidadObjetivoPct, 1)} anual
          </span>
          <span className="lb-cat-kpi-sub">Base referencial en {fondo.moneda}</span>
        </div>
        <div className="lb-cat-kpi">
          <span className="lb-cat-kpi-label">TIR objetivo de operaciones</span>
          <span className="lb-cat-kpi-value">
            {kpis.tirObjetivoPromedioPct
              ? `${formatearPorcentajeCatalogo(kpis.tirObjetivoPromedioPct, 1)} anual`
              : "—"}
          </span>
          <span className="lb-cat-kpi-sub">Promedio ponderado por monto</span>
        </div>
        <div className="lb-cat-kpi">
          <span className="lb-cat-kpi-label">LTV promedio ponderado</span>
          <span className="lb-cat-kpi-value">
            {kpis.ltvPromedioPonderadoPct
              ? formatearPorcentajeCatalogo(kpis.ltvPromedioPonderadoPct, 1)
              : "—"}
          </span>
          <span className="lb-cat-kpi-sub">Relación saldo sobre tasación vigente</span>
        </div>
        <div className="lb-cat-kpi">
          <span className="lb-cat-kpi-label">Monto mínimo y plazo</span>
          <span className="lb-cat-kpi-value">
            {formatearMontoCatalogo(fondo.montoMinimo, fondo.moneda, 0)}
          </span>
          <span className="lb-cat-kpi-sub">
            {fondo.plazoMeses} meses
            {fondo.frecuenciaPagos ? ` · ${fondo.frecuenciaPagos}` : ""}
          </span>
        </div>
      </section>

      <div className="lb-cat-two-col">
        <section className="lb-cat-panel" aria-labelledby="tesis-titulo">
          <h2 id="tesis-titulo" className="lb-cat-panel-title">
            Tesis de inversión
          </h2>
          <p className="lb-cat-prose">{ficha.tesis}</p>
        </section>

        <section className="lb-cat-panel" aria-labelledby="estructura-titulo">
          <h2 id="estructura-titulo" className="lb-cat-panel-title">
            Estructura del fondo
          </h2>
          <div className="lb-cat-struct-list">
            {pasosEstructura.map((paso, idx) => (
              <div key={idx} className="lb-cat-struct-step">
                {paso}
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="lb-cat-two-col">
        <section className="lb-cat-panel" aria-labelledby="composicion-titulo">
          <div className="lb-cat-panel-head">
            <h2 id="composicion-titulo" className="lb-cat-panel-title">
              Composición del fondo
            </h2>
            <span className="lb-cat-panel-meta">
              {kpis.cantidadOperaciones}{" "}
              {kpis.cantidadOperaciones === 1 ? "operación" : "operaciones"}
            </span>
          </div>
          <ComposicionPieChart composicion={composicion} nombreFondo={fondo.nombre} />
        </section>

        <SimuladorRetorno
          moneda={fondo.moneda}
          montoMinimo={fondo.montoMinimo}
          plazoMeses={fondo.plazoMeses}
          rentabilidadObjetivoPct={fondo.rentabilidadObjetivoPct}
          tipoRenta={fondo.tipoRenta}
          frecuenciaPagos={fondo.frecuenciaPagos}
        />
      </div>

      <section className="lb-cat-panel" aria-labelledby="operaciones-titulo">
        <div className="lb-cat-panel-head">
          <h2 id="operaciones-titulo" className="lb-cat-panel-title">
            Operaciones respaldadas por garantías
          </h2>
          <span className="lb-cat-panel-meta">
            Total vigente: {formatearMontoCatalogo(kpis.totalOperacionesMonto, fondo.moneda, 0)}
          </span>
        </div>

        {operaciones.length === 0 ? (
          <p className="lb-cat-empty-text">
            Aún no se registran operaciones desembolsadas o vigentes publicables en este fondo.
          </p>
        ) : (
          <div className="lb-cat-ops-list">
            {operaciones.map((op) => (
              <article key={op.id} className="lb-cat-op-card">
                <div className="lb-cat-op-head">
                  <div>
                    <h3 className="lb-cat-op-name">{op.nombre}</h3>
                    <p className="lb-cat-op-sub">
                      {ETIQUETA_TIPO_OPERACION_CATALOGO[op.tipo]}
                      {op.originadorRazonSocial ? ` · Originador: ${op.originadorRazonSocial}` : ""}
                    </p>
                  </div>
                  <LbBadge variant={op.estado === "EN_VIGILANCIA" ? "warning" : "success"}>
                    {ETIQUETA_ESTADO_OPERACION_CATALOGO[op.estado]}
                  </LbBadge>
                </div>

                <div className="lb-cat-op-metrics">
                  <div className="lb-cat-metric">
                    <span className="lb-cat-metric-label">Monto</span>
                    <span className="lb-cat-metric-value">
                      {formatearMontoCatalogo(op.monto, op.moneda, 0)}
                    </span>
                  </div>
                  <div className="lb-cat-metric">
                    <span className="lb-cat-metric-label">Saldo de capital</span>
                    <span className="lb-cat-metric-value">
                      {formatearMontoCatalogo(op.saldoCapital, op.moneda, 0)}
                    </span>
                  </div>
                  <div className="lb-cat-metric">
                    <span className="lb-cat-metric-label">LTV</span>
                    <span className="lb-cat-metric-value">
                      {op.ltvPct ? formatearPorcentajeCatalogo(op.ltvPct, 1) : "—"}
                    </span>
                  </div>
                  <div className="lb-cat-metric">
                    <span className="lb-cat-metric-label">TIR / Tasa</span>
                    <span className="lb-cat-metric-value">
                      {op.tirProyecto
                        ? formatearPorcentajeCatalogo(op.tirProyecto, 1)
                        : op.tasaAnual
                          ? formatearPorcentajeCatalogo(op.tasaAnual, 1)
                          : "—"}
                    </span>
                  </div>
                </div>

                {op.garantias.length > 0 ? (
                  <div className="lb-cat-garantias-list" aria-label={`Garantías de ${op.nombre}`}>
                    {op.garantias.map((garantia) => (
                      <div key={garantia.id} className="lb-cat-garantia-item">
                        <span className="lb-cat-garantia-title">
                          {ETIQUETA_TIPO_GARANTIA_CATALOGO[garantia.tipo]} · {garantia.titulo}
                        </span>
                        <span className="lb-cat-garantia-meta">{garantia.detalle}</span>
                        <span className="lb-cat-garantia-meta">
                          Estado: {ETIQUETA_ESTADO_GARANTIA_CATALOGO[garantia.estado]}
                          {garantia.tasacionVigente && garantia.moneda
                            ? ` · Tasación ${formatearMontoCatalogo(garantia.tasacionVigente, garantia.moneda, 0)}`
                            : ""}
                          {garantia.fechaTasacionIso
                            ? ` (${formatearFechaCortaCatalogo(garantia.fechaTasacionIso)})`
                            : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : op.garantiaResumen ? (
                  <p className="lb-cat-footnote">Respaldo: {op.garantiaResumen}</p>
                ) : (
                  <p className="lb-cat-footnote">
                    Garantías en proceso de registro en el panel de supervisión.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="lb-cat-panel" aria-labelledby="cronograma-titulo">
        <div className="lb-cat-panel-head">
          <h2 id="cronograma-titulo" className="lb-cat-panel-title">
            Cronograma de pagos de las operaciones
          </h2>
          <span className="lb-cat-panel-meta">
            {cronogramaPagos.length} {cronogramaPagos.length === 1 ? "cuota" : "cuotas"}
          </span>
        </div>

        {cronogramaPagos.length === 0 ? (
          <p className="lb-cat-empty-text">
            Aún no hay cuotas registradas en el cronograma de las operaciones del fondo.
          </p>
        ) : (
          <>
            <div className="lb-cat-table-scroll lb-cat-table-scroll--hide-mobile">
              <table className="lb-cat-table" aria-label="Cronograma de pagos del fondo">
                <thead>
                  <tr>
                    <th scope="col">Operación</th>
                    <th scope="col">Cuota</th>
                    <th scope="col">Vencimiento</th>
                    <th scope="col" className="lb-cat-num">
                      Capital
                    </th>
                    <th scope="col" className="lb-cat-num">
                      Interés
                    </th>
                    <th scope="col" className="lb-cat-num">
                      Total
                    </th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {cronogramaPagos.map((cuota) => (
                    <tr key={`${cuota.operacionId}-${cuota.numero}`}>
                      <td className="lb-cat-wrap">{cuota.operacionNombre}</td>
                      <td>#{cuota.numero}</td>
                      <td>{formatearFechaCortaCatalogo(cuota.fechaVencimientoIso)}</td>
                      <td className="lb-cat-num">
                        {formatearMontoCatalogo(cuota.capital, cuota.moneda)}
                      </td>
                      <td className="lb-cat-num">
                        {formatearMontoCatalogo(cuota.interes, cuota.moneda)}
                      </td>
                      <td className="lb-cat-num">
                        <strong>{formatearMontoCatalogo(cuota.total, cuota.moneda)}</strong>
                      </td>
                      <td>
                        <LbBadge
                          variant={
                            cuota.estado === "PAGADA"
                              ? "success"
                              : cuota.estado === "ATRASADA"
                                ? "danger"
                                : "neutral"
                          }
                        >
                          {ETIQUETA_ESTADO_CUOTA_CATALOGO[cuota.estado]}
                        </LbBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lb-cat-mobile-cards lb-cat-mobile-cards--show-mobile">
              {cronogramaPagos.map((cuota) => (
                <div key={`m-${cuota.operacionId}-${cuota.numero}`} className="lb-cat-mobile-card">
                  <div className="lb-cat-mobile-card-row">
                    <strong>
                      {cuota.operacionNombre} · #{cuota.numero}
                    </strong>
                    <LbBadge
                      variant={
                        cuota.estado === "PAGADA"
                          ? "success"
                          : cuota.estado === "ATRASADA"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {ETIQUETA_ESTADO_CUOTA_CATALOGO[cuota.estado]}
                    </LbBadge>
                  </div>
                  <div className="lb-cat-mobile-card-row">
                    <span>Vencimiento</span>
                    <strong>{formatearFechaCortaCatalogo(cuota.fechaVencimientoIso)}</strong>
                  </div>
                  <div className="lb-cat-mobile-card-row">
                    <span>Total cuota</span>
                    <strong>{formatearMontoCatalogo(cuota.total, cuota.moneda)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {ficha.trackRecordResumen ? (
        <section className="lb-cat-panel" aria-labelledby="track-record-titulo">
          <h2 id="track-record-titulo" className="lb-cat-panel-title">
            Track record
          </h2>
          <p className="lb-cat-prose">{ficha.trackRecordResumen}</p>
          <p className="lb-cat-footnote">{AVISO_RENTABILIDAD_HISTORICA}</p>
        </section>
      ) : null}

      <div className="lb-cat-two-col">
        <section className="lb-cat-panel" aria-labelledby="faqs-titulo">
          <h2 id="faqs-titulo" className="lb-cat-panel-title">
            Preguntas frecuentes
          </h2>
          <FaqsAcordeon preguntas={ficha.preguntasFrecuentes} />
        </section>

        <section className="lb-cat-panel" aria-labelledby="docs-titulo">
          <div className="lb-cat-panel-head">
            <h2 id="docs-titulo" className="lb-cat-panel-title">
              Documentos del fondo
            </h2>
            <span className="lb-cat-panel-meta">
              {documentos.length} {documentos.length === 1 ? "archivo" : "archivos"}
            </span>
          </div>

          {documentos.length === 0 ? (
            <p className="lb-cat-empty-text">
              Aún no hay documentos marcados como visibles para inversionistas en este fondo.
            </p>
          ) : (
            <div className="lb-cat-docs-list">
              {documentos.map((doc) => (
                <div key={doc.id} className="lb-cat-doc-row">
                  <div className="lb-cat-doc-info">
                    <span className="lb-cat-doc-name">{doc.nombre}</span>
                    <span className="lb-cat-doc-meta">
                      {ETIQUETA_TIPO_DOCUMENTO_CATALOGO[doc.tipo]} · v{doc.version} ·{" "}
                      {formatearTamanoArchivoCatalogo(doc.tamanoBytes)} ·{" "}
                      {formatearFechaCortaCatalogo(doc.createdAtIso)}
                    </span>
                  </div>
                  <a
                    href={`/inversionista/nuevas-inversiones/${encodeURIComponent(fondo.codigo)}/documentos/${encodeURIComponent(doc.id)}/descargar`}
                    className="lb-cat-doc-link"
                  >
                    Descargar
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <p className="lb-cat-footnote">
        Información exclusiva para inversionistas con alta aprobada. La plataforma no recibe ni
        guarda dinero: los aportes y abonos se realizan mediante las cuentas bancarias del fondo.
      </p>
    </div>
  );
}
