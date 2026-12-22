import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LbSectionHeader } from "@/components/ui";
import { debeConfigurarSegundoFactor, puede } from "@/lib/acceso";
import {
  ETIQUETA_ESTADO_FONDO_CATALOGO,
  ETIQUETA_TIPO_RENTA_CATALOGO,
  formatearMontoCatalogo,
  formatearPorcentajeCatalogo,
  nombreMonedaCatalogo,
} from "@/lib/catalogo";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { listarCatalogoInversionista } from "@/server/catalogo";
import "./catalogo.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lockbridge · Nuevas inversiones",
  description: "Oportunidades de inversión disponibles para tu cuenta de inversionista.",
};

export default async function NuevasInversionesPage() {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    redirect("/ingresar?destino=/inversionista/nuevas-inversiones");
  }
  if (usuario.requiereCambioClave) {
    redirect("/cambiar-clave?destino=/inversionista/nuevas-inversiones");
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    redirect("/segundo-factor?configurar=1&destino=/inversionista/nuevas-inversiones");
  }
  if (!puede(usuario, "portal:inversionista")) {
    redirect("/acceso-denegado");
  }

  const catalogo = await listarCatalogoInversionista(usuario);

  return (
    <div className="lb-cat-page">
      <LbSectionHeader
        eyebrow="Portal del inversionista"
        title="Oportunidades de inversión"
        description="Revisa los fondos habilitados en la plataforma y abre cada ficha para evaluar su estructura, rentabilidad objetivo y respaldo antes de tomar una decisión."
      />

      {!catalogo.altaAprobada ? (
        <section className="lb-cat-inline-notice" aria-label="Estado de tu alta">
          <div className="lb-cat-inline-notice-copy">
            <h2 className="lb-cat-inline-notice-title">Completa tu alta para ver el detalle</h2>
            <p className="lb-cat-inline-notice-text">
              Puedes consultar el resumen de los fondos abiertos. La ficha completa con operaciones,
              originadores, garantías y documentos se habilita cuando cumplimiento aprueba tu alta.
            </p>
          </div>
          <div className="lb-cat-gate-actions">
            <Link href="/inversionista/identidad" className="lb-cat-btn-primary">
              Completar validación de identidad
            </Link>
            <Link href="/inversionista/mis-datos" className="lb-cat-btn-secondary">
              Revisar mis datos
            </Link>
          </div>
        </section>
      ) : null}

      {catalogo.fondos.length === 0 ? (
        <section className="lb-cat-panel" aria-label="Sin fondos publicados">
          <h2 className="lb-cat-panel-title">No hay oportunidades publicadas por el momento</h2>
          <p className="lb-cat-empty-text">
            Cuando se publique un nuevo fondo en el catálogo, aparecerá aquí con su rentabilidad
            objetivo, plazo, moneda y monto mínimo.
          </p>
        </section>
      ) : (
        <section className="lb-cat-grid" aria-label="Fondos disponibles en el catálogo">
          {catalogo.fondos.map((fondo) => {
            const esVariable = fondo.tipoRenta === "VARIABLE";
            const enCaptacion = fondo.estado === "EN_CAPTACION";

            return (
              <article key={fondo.codigo} className="lb-cat-card">
                <div
                  className={
                    esVariable ? "lb-cat-card-band lb-cat-card-band--variable" : "lb-cat-card-band"
                  }
                >
                  <div className="lb-cat-card-band-top">
                    <span className="lb-cat-band-eyebrow">
                      {ETIQUETA_TIPO_RENTA_CATALOGO[fondo.tipoRenta]} · {fondo.moneda}
                    </span>
                    <span
                      className={
                        enCaptacion
                          ? "lb-cat-band-pill lb-cat-band-pill--captacion"
                          : "lb-cat-band-pill"
                      }
                    >
                      {ETIQUETA_ESTADO_FONDO_CATALOGO[fondo.estado]}
                    </span>
                  </div>
                  <h2 className="lb-cat-card-title">{fondo.nombre}</h2>
                </div>

                <div className="lb-cat-card-body">
                  {fondo.resumenCorto ? (
                    <p className="lb-cat-card-summary">{fondo.resumenCorto}</p>
                  ) : null}

                  <div className="lb-cat-card-metrics">
                    <div className="lb-cat-metric">
                      <span className="lb-cat-metric-label">Rentabilidad objetivo</span>
                      <span className="lb-cat-metric-value">
                        {formatearPorcentajeCatalogo(fondo.rentabilidadObjetivoPct, 1)} anual
                      </span>
                    </div>
                    <div className="lb-cat-metric">
                      <span className="lb-cat-metric-label">Plazo</span>
                      <span className="lb-cat-metric-value">{fondo.plazoMeses} meses</span>
                    </div>
                    <div className="lb-cat-metric">
                      <span className="lb-cat-metric-label">Moneda</span>
                      <span className="lb-cat-metric-value">
                        {nombreMonedaCatalogo(fondo.moneda)}
                      </span>
                    </div>
                    <div className="lb-cat-metric">
                      <span className="lb-cat-metric-label">Monto mínimo</span>
                      <span className="lb-cat-metric-value">
                        {formatearMontoCatalogo(fondo.montoMinimo, fondo.moneda, 0)}
                      </span>
                    </div>
                  </div>

                  {fondo.frecuenciaPagos ? (
                    <p className="lb-cat-footnote">Pagos referenciales: {fondo.frecuenciaPagos}</p>
                  ) : null}

                  <Link
                    href={`/inversionista/nuevas-inversiones/${encodeURIComponent(fondo.codigo)}`}
                    className="lb-cat-btn-primary lb-cat-card-cta"
                  >
                    Ver detalle
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <p className="lb-cat-footnote">
        Rentabilidades objetivo expresadas en base anual referencial; no constituyen promesa ni
        garantía de rendimiento. La plataforma no recibe ni guarda dinero: los aportes y abonos se
        realizan a través de las cuentas bancarias de cada fondo.
      </p>
    </div>
  );
}
