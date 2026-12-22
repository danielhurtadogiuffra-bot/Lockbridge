"use client";

import {
  ETIQUETA_ESTADO_ABONO,
  ETIQUETA_ESTADO_OPERACION,
  ETIQUETA_TIPO_ABONO,
  ETIQUETA_TIPO_OPERACION,
  ETIQUETA_TIPO_PERSONA,
  VARIANTE_ESTADO_ABONO,
  VARIANTE_ESTADO_OPERACION,
  formatearDecimal,
  formatearFechaCorta,
  formatearMesCorto,
  formatearMonto,
  formatearPorcentaje,
} from "@/components/backoffice";
import {
  LbAlert,
  LbBadge,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
  LbTabs,
  type LbTabItem,
} from "@/components/ui";
import type {
  EstadoAbonoCodigo,
  EstadoOperacionCodigo,
  MonedaCodigo,
  TipoAbonoCodigo,
  TipoOperacionCodigo,
  TipoPersonaCodigo,
} from "@/lib/fondos";
import type { FichaPublicaBackofficeDTO } from "@/server/catalogo/types";
import { FichaPublicaEditor } from "./ficha-publica-editor";

export interface FondoVistaSerializada {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tasaObjetivo: string;
  plazoMeses: number;
  patrimonioActual: string;
  cuotasTotales: string;
  cantidadParticipes: number;
  cantidadOperaciones: number;
  ultimoValorCuota: {
    fechaIso: string;
    valor: string;
    moneda: MonedaCodigo;
  } | null;
  cuentasBancarias: {
    id: string;
    banco: string;
    moneda: MonedaCodigo;
    numeroEnmascarado: string;
  }[];
  operaciones: {
    id: string;
    nombre: string;
    tipo: TipoOperacionCodigo;
    monto: string;
    moneda: MonedaCodigo;
    estado: EstadoOperacionCodigo;
  }[];
  suscripciones: {
    id: string;
    fechaIso: string;
    moneda: MonedaCodigo;
    montoComprometido: string;
    aportado: string;
    valorActual: string;
    cuotas: string;
    participeNombre: string;
    participeTipoPersona: TipoPersonaCodigo;
    participeDocumento: string;
    participeCorreo: string;
    cantidadAportes: number;
    cantidadAbonos: number;
  }[];
  totalesParticipes: {
    comprometido: string;
    aportado: string;
    valorActual: string;
  };
  valoresCuota: {
    id: string;
    fechaIso: string;
    moneda: MonedaCodigo;
    valor: string;
    variacionMensualPct: string | null;
    variacionAcumuladaPct: string;
    alturaBarraPct: number;
  }[];
  abonos: {
    id: string;
    fechaProgramadaIso: string;
    fechaPagadaIso: string | null;
    participeNombre: string;
    participeDocumento: string;
    tipo: TipoAbonoCodigo;
    estado: EstadoAbonoCodigo;
    monto: string;
    moneda: MonedaCodigo;
  }[];
  resumenAbonos: {
    pagadosCantidad: number;
    pagadosMonto: string;
    programadosCantidad: number;
    programadosMonto: string;
    anuladosCantidad: number;
    anuladosMonto: string;
  };
  movimientos: {
    id: string;
    fechaIso: string;
    descripcion: string;
    monto: string;
    esPositivo: boolean;
    moneda: MonedaCodigo;
    conciliado: boolean;
    vinculo: string;
    cuentaEtiqueta: string;
  }[];
  resumenMovimientos: {
    total: number;
    conciliados: number;
    pendientes: number;
  };
}

export interface FondoTabsViewProps {
  fondo: FondoVistaSerializada;
  fichaPublicaInicial?: FichaPublicaBackofficeDTO | null;
}

export function FondoTabsView({ fondo, fichaPublicaInicial }: FondoTabsViewProps) {
  const pestanas: LbTabItem[] = [
    {
      id: "resumen",
      label: "Resumen",
      content: (
        <div className="lb-bo-stack">
          <section className="lb-bo-kpi-grid" aria-label="Indicadores principales del fondo">
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Patrimonio actual</span>
              <span className="lb-bo-kpi-value">
                {formatearMonto(fondo.patrimonioActual, fondo.moneda)}
              </span>
              <span className="lb-bo-kpi-meta">Calculado con el último valor cuota</span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Cuotas totales</span>
              <span className="lb-bo-kpi-value">{formatearDecimal(fondo.cuotasTotales, 4)}</span>
              <span className="lb-bo-kpi-meta">Cuotas emitidas vigentes</span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Partícipes</span>
              <span className="lb-bo-kpi-value">{fondo.cantidadParticipes}</span>
              <span className="lb-bo-kpi-meta">
                {fondo.suscripciones.length}{" "}
                {fondo.suscripciones.length === 1 ? "suscripción" : "suscripciones"}
              </span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Último valor cuota</span>
              <span className="lb-bo-kpi-value">
                {fondo.ultimoValorCuota ? formatearDecimal(fondo.ultimoValorCuota.valor, 4) : "—"}
              </span>
              <span className="lb-bo-kpi-meta">
                {fondo.ultimoValorCuota
                  ? `Al ${formatearFechaCorta(fondo.ultimoValorCuota.fechaIso)}`
                  : "Sin cierres registrados"}
              </span>
            </div>
          </section>

          <section className="lb-bo-card" aria-labelledby="cuentas-fondo-heading">
            <div className="lb-bo-summary-row" style={{ justifyContent: "space-between" }}>
              <h2 id="cuentas-fondo-heading" className="lb-bo-card-title">
                Cuentas bancarias del fondo
              </h2>
              <span className="lb-table-card-meta">
                {fondo.cuentasBancarias.length}{" "}
                {fondo.cuentasBancarias.length === 1 ? "cuenta" : "cuentas"}
              </span>
            </div>
            {fondo.cuentasBancarias.length === 0 ? (
              <LbAlert variant="neutral">
                No hay cuentas bancarias registradas para este fondo.
              </LbAlert>
            ) : (
              <div className="lb-bo-accounts-grid">
                {fondo.cuentasBancarias.map((cuenta) => (
                  <div key={cuenta.id} className="lb-bo-account-item">
                    <span className="lb-bo-account-bank">{cuenta.banco}</span>
                    <div className="lb-bo-account-meta">
                      <span>{cuenta.numeroEnmascarado}</span>
                      <LbBadge variant="neutral">{cuenta.moneda}</LbBadge>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="lb-bo-footnote">
              La plataforma no recibe ni guarda dinero. Todos los aportes y abonos se realizan a
              través de las cuentas bancarias del fondo.
            </p>
          </section>

          <LbTable
            title="Operaciones del fondo"
            meta={`${fondo.operaciones.length} ${fondo.operaciones.length === 1 ? "operación" : "operaciones"}`}
            caption={`Operaciones registradas en ${fondo.nombre}`}
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Operación</LbTableHeaderCell>
                <LbTableHeaderCell>Tipo</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Monto</LbTableHeaderCell>
                <LbTableHeaderCell>Estado</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {fondo.operaciones.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={4} className="lb-table-empty">
                    No hay operaciones registradas para este fondo.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                fondo.operaciones.map((operacion) => (
                  <LbTableRow key={operacion.id}>
                    <LbTableCell strong wrap>
                      {operacion.nombre}
                    </LbTableCell>
                    <LbTableCell>{ETIQUETA_TIPO_OPERACION[operacion.tipo]}</LbTableCell>
                    <LbTableCell align="right" strong>
                      {formatearMonto(operacion.monto, operacion.moneda)}
                    </LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={VARIANTE_ESTADO_OPERACION[operacion.estado]}>
                        {ETIQUETA_ESTADO_OPERACION[operacion.estado]}
                      </LbBadge>
                    </LbTableCell>
                  </LbTableRow>
                ))
              )}
            </LbTableBody>
          </LbTable>
        </div>
      ),
    },
    {
      id: "participes",
      label: "Partícipes",
      content: (
        <div className="lb-bo-stack">
          <section className="lb-bo-kpi-grid" aria-label="Totales de suscripciones">
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Suscripciones</span>
              <span className="lb-bo-kpi-value">{fondo.suscripciones.length}</span>
              <span className="lb-bo-kpi-meta">{fondo.cantidadParticipes} partícipes únicos</span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Monto comprometido</span>
              <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
                {formatearMonto(fondo.totalesParticipes.comprometido, fondo.moneda)}
              </span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Total aportado</span>
              <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
                {formatearMonto(fondo.totalesParticipes.aportado, fondo.moneda)}
              </span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Valor actual</span>
              <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
                {formatearMonto(fondo.totalesParticipes.valorActual, fondo.moneda)}
              </span>
            </div>
          </section>

          <LbTable
            title="Suscripciones y partícipes"
            meta={`${fondo.suscripciones.length} registros`}
            caption={`Partícipes suscritos a ${fondo.nombre}`}
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Partícipe</LbTableHeaderCell>
                <LbTableHeaderCell>Suscripción</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Cuotas</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Comprometido</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Aportado</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Valor actual</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {fondo.suscripciones.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={6} className="lb-table-empty">
                    No hay suscripciones registradas en este fondo.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                fondo.suscripciones.map((suscripcion) => (
                  <LbTableRow key={suscripcion.id}>
                    <LbTableCell wrap>
                      <strong>{suscripcion.participeNombre}</strong>
                      <span className="lb-bo-cell-sub">
                        {ETIQUETA_TIPO_PERSONA[suscripcion.participeTipoPersona]} ·{" "}
                        {suscripcion.participeDocumento}
                      </span>
                      <span className="lb-bo-cell-sub">{suscripcion.participeCorreo}</span>
                    </LbTableCell>
                    <LbTableCell>
                      {formatearFechaCorta(suscripcion.fechaIso)}
                      <span className="lb-bo-cell-sub">
                        {suscripcion.cantidadAportes}{" "}
                        {suscripcion.cantidadAportes === 1 ? "aporte" : "aportes"} ·{" "}
                        {suscripcion.cantidadAbonos}{" "}
                        {suscripcion.cantidadAbonos === 1 ? "abono" : "abonos"}
                      </span>
                    </LbTableCell>
                    <LbTableCell align="right" title={suscripcion.cuotas}>
                      {formatearDecimal(suscripcion.cuotas, 4)}
                    </LbTableCell>
                    <LbTableCell align="right">
                      {formatearMonto(suscripcion.montoComprometido, suscripcion.moneda)}
                    </LbTableCell>
                    <LbTableCell align="right">
                      {formatearMonto(suscripcion.aportado, suscripcion.moneda)}
                    </LbTableCell>
                    <LbTableCell align="right" strong>
                      {formatearMonto(suscripcion.valorActual, suscripcion.moneda)}
                    </LbTableCell>
                  </LbTableRow>
                ))
              )}
            </LbTableBody>
          </LbTable>
        </div>
      ),
    },
    {
      id: "valor-cuota",
      label: "Valor cuota",
      content: (
        <div className="lb-bo-stack">
          {fondo.valoresCuota.length > 0 ? (
            <section className="lb-bo-card" aria-label="Evolución de 12 meses del valor cuota">
              <div className="lb-bo-summary-row" style={{ justifyContent: "space-between" }}>
                <h2 className="lb-bo-card-title">Evolución histórica del valor cuota</h2>
                <span className="lb-table-card-meta">
                  {fondo.valoresCuota.length} cierres mensuales · {fondo.moneda}
                </span>
              </div>
              <div
                className="lb-bo-chart-bars"
                role="img"
                aria-label={`Serie de ${fondo.valoresCuota.length} cierres mensuales del valor cuota en ${fondo.moneda}`}
              >
                {fondo.valoresCuota.map((punto) => (
                  <div key={punto.id} className="lb-bo-chart-col">
                    <div
                      className="lb-bo-chart-bar"
                      style={{ height: `${punto.alturaBarraPct}%` }}
                      title={`${formatearFechaCorta(punto.fechaIso)}: ${formatearDecimal(punto.valor, 4)}`}
                    />
                  </div>
                ))}
              </div>
              <div className="lb-bo-chart-labels" aria-hidden="true">
                {fondo.valoresCuota.map((punto) => (
                  <span key={punto.id} className="lb-bo-chart-label">
                    {formatearMesCorto(punto.fechaIso)}
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          <LbTable
            title="Serie histórica de valor cuota"
            meta={`${fondo.valoresCuota.length} meses`}
            caption={`Valores cuota mensuales de ${fondo.nombre}`}
            footer="El valor cuota se calcula al cierre de cada mes (patrimonio neto dividido entre cuotas totales). Las rentabilidades pasadas no garantizan resultados futuros."
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Fecha de cierre</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Valor cuota</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Var. mensual</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Var. acumulada</LbTableHeaderCell>
                <LbTableHeaderCell>Moneda</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {fondo.valoresCuota.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={5} className="lb-table-empty">
                    Aún no se registran cierres de valor cuota para este fondo.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                fondo.valoresCuota.map((punto) => {
                  const varMesNegativa = punto.variacionMensualPct?.startsWith("-") ?? false;
                  const varAcumNegativa = punto.variacionAcumuladaPct.startsWith("-");

                  return (
                    <LbTableRow key={punto.id}>
                      <LbTableCell>{formatearFechaCorta(punto.fechaIso)}</LbTableCell>
                      <LbTableCell align="right" strong title={punto.valor}>
                        {formatearDecimal(punto.valor, 4)}
                      </LbTableCell>
                      <LbTableCell
                        align="right"
                        className={
                          punto.variacionMensualPct === null
                            ? "lb-table-cell--muted"
                            : varMesNegativa
                              ? "lb-bo-variation--negative"
                              : "lb-bo-variation--positive"
                        }
                      >
                        {punto.variacionMensualPct === null
                          ? "—"
                          : formatearPorcentaje(punto.variacionMensualPct, {
                              mostrarSigno: true,
                            })}
                      </LbTableCell>
                      <LbTableCell
                        align="right"
                        className={
                          varAcumNegativa
                            ? "lb-bo-variation--negative"
                            : "lb-bo-variation--positive"
                        }
                      >
                        {formatearPorcentaje(punto.variacionAcumuladaPct, {
                          mostrarSigno: true,
                        })}
                      </LbTableCell>
                      <LbTableCell>{punto.moneda}</LbTableCell>
                    </LbTableRow>
                  );
                })
              )}
            </LbTableBody>
          </LbTable>
        </div>
      ),
    },
    {
      id: "abonos",
      label: "Abonos",
      content: (
        <div className="lb-bo-stack">
          <section className="lb-bo-kpi-grid" aria-label="Resumen de abonos del fondo">
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Abonos pagados</span>
              <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
                {formatearMonto(fondo.resumenAbonos.pagadosMonto, fondo.moneda)}
              </span>
              <span className="lb-bo-kpi-meta">
                {fondo.resumenAbonos.pagadosCantidad}{" "}
                {fondo.resumenAbonos.pagadosCantidad === 1 ? "registro" : "registros"}
              </span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Abonos programados</span>
              <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
                {formatearMonto(fondo.resumenAbonos.programadosMonto, fondo.moneda)}
              </span>
              <span className="lb-bo-kpi-meta">
                {fondo.resumenAbonos.programadosCantidad}{" "}
                {fondo.resumenAbonos.programadosCantidad === 1 ? "registro" : "registros"}
              </span>
            </div>
            <div className="lb-bo-kpi-card">
              <span className="lb-bo-kpi-label">Abonos anulados</span>
              <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
                {formatearMonto(fondo.resumenAbonos.anuladosMonto, fondo.moneda)}
              </span>
              <span className="lb-bo-kpi-meta">
                {fondo.resumenAbonos.anuladosCantidad}{" "}
                {fondo.resumenAbonos.anuladosCantidad === 1 ? "registro" : "registros"}
              </span>
            </div>
          </section>

          <LbTable
            title="Abonos programados y pagados"
            meta={`${fondo.abonos.length} abonos`}
            caption={`Abonos a partícipes de ${fondo.nombre}`}
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Fecha programada</LbTableHeaderCell>
                <LbTableHeaderCell>Fecha pagada</LbTableHeaderCell>
                <LbTableHeaderCell>Partícipe</LbTableHeaderCell>
                <LbTableHeaderCell>Tipo</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Monto</LbTableHeaderCell>
                <LbTableHeaderCell>Estado</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {fondo.abonos.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={6} className="lb-table-empty">
                    No hay abonos registrados para este fondo.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                fondo.abonos.map((abono) => (
                  <LbTableRow key={abono.id}>
                    <LbTableCell>{formatearFechaCorta(abono.fechaProgramadaIso)}</LbTableCell>
                    <LbTableCell muted={!abono.fechaPagadaIso}>
                      {abono.fechaPagadaIso ? formatearFechaCorta(abono.fechaPagadaIso) : "—"}
                    </LbTableCell>
                    <LbTableCell wrap>
                      <strong>{abono.participeNombre}</strong>
                      <span className="lb-bo-cell-sub">{abono.participeDocumento}</span>
                    </LbTableCell>
                    <LbTableCell>{ETIQUETA_TIPO_ABONO[abono.tipo]}</LbTableCell>
                    <LbTableCell align="right" strong>
                      {formatearMonto(abono.monto, abono.moneda)}
                    </LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={VARIANTE_ESTADO_ABONO[abono.estado]}>
                        {ETIQUETA_ESTADO_ABONO[abono.estado]}
                      </LbBadge>
                    </LbTableCell>
                  </LbTableRow>
                ))
              )}
            </LbTableBody>
          </LbTable>
        </div>
      ),
    },
    {
      id: "movimientos",
      label: "Movimientos",
      content: (
        <div className="lb-bo-stack">
          <div className="lb-bo-summary-row" aria-label="Estado de conciliación bancaria">
            <LbBadge variant="neutral">{fondo.resumenMovimientos.total} movimientos</LbBadge>
            <LbBadge variant="success">{fondo.resumenMovimientos.conciliados} conciliados</LbBadge>
            <LbBadge variant="warning">{fondo.resumenMovimientos.pendientes} pendientes</LbBadge>
          </div>

          <LbTable
            title="Movimientos bancarios"
            meta={`${fondo.cuentasBancarias.length} ${fondo.cuentasBancarias.length === 1 ? "cuenta" : "cuentas"}`}
            caption={`Movimientos bancarios de las cuentas de ${fondo.nombre}`}
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Fecha</LbTableHeaderCell>
                <LbTableHeaderCell>Cuenta</LbTableHeaderCell>
                <LbTableHeaderCell>Descripción</LbTableHeaderCell>
                <LbTableHeaderCell>Vínculo</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Monto</LbTableHeaderCell>
                <LbTableHeaderCell>Estado</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {fondo.movimientos.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={6} className="lb-table-empty">
                    No hay movimientos bancarios registrados para las cuentas de este fondo.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                fondo.movimientos.map((movimiento) => (
                  <LbTableRow key={movimiento.id}>
                    <LbTableCell>{formatearFechaCorta(movimiento.fechaIso)}</LbTableCell>
                    <LbTableCell>{movimiento.cuentaEtiqueta}</LbTableCell>
                    <LbTableCell wrap>{movimiento.descripcion}</LbTableCell>
                    <LbTableCell muted={!movimiento.conciliado}>{movimiento.vinculo}</LbTableCell>
                    <LbTableCell
                      align="right"
                      className={
                        movimiento.esPositivo ? "lb-bo-amount--positive" : "lb-bo-amount--negative"
                      }
                    >
                      {formatearMonto(movimiento.monto, movimiento.moneda, {
                        mostrarSigno: true,
                      })}
                    </LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={movimiento.conciliado ? "success" : "warning"}>
                        {movimiento.conciliado ? "Conciliado" : "Pendiente"}
                      </LbBadge>
                    </LbTableCell>
                  </LbTableRow>
                ))
              )}
            </LbTableBody>
          </LbTable>
        </div>
      ),
    },
  ];

  if (fichaPublicaInicial) {
    pestanas.push({
      id: "ficha-publica",
      label: "Ficha pública",
      content: <FichaPublicaEditor fichaInicial={fichaPublicaInicial} />,
    });
  }

  return (
    <LbTabs items={pestanas} defaultTabId="resumen" ariaLabel={`Secciones de ${fondo.nombre}`} />
  );
}
