"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { formatearFechaCorta, formatearMonto, formatearPorcentaje } from "@/components/backoffice";
import {
  LbAlert,
  LbBadge,
  type LbBadgeVariant,
  LbButton,
  LbField,
  LbSectionHeader,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
} from "@/components/ui";
import {
  ETIQUETA_ESTADO_CORRIDA,
  ETIQUETA_TIPO_CUENTA,
  TASA_RETENCION_IR_DEFECTO,
  type EstadoCorridaPagosCodigo,
  type MonedaCodigo,
  type TipoCuentaBancariaCodigo,
} from "@/lib/abonos";
import {
  ModalCuentaParticipe,
  type ParticipeActualizadoPayload,
  type ParticipeModalObjetivo,
} from "./modal-cuenta-participe";

export interface FondoAbonosCliente {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
}

export interface CorridaResumenCliente {
  id: string;
  fondoId: string;
  fondo: FondoAbonosCliente;
  fechaPago: string;
  concepto: string;
  moneda: MonedaCodigo;
  tasaRetencionIr: string;
  estado: EstadoCorridaPagosCodigo;
  totalBruto: string;
  totalRetencionIr: string;
  totalNeto: string;
  cantidadItems: number;
  cantidadBanco: number;
  cantidadManuales: number;
  preparadoPorNombre: string;
  aprobadoPorNombre: string | null;
  archivoNombre: string | null;
}

export interface GrupoVencimientoCliente {
  fondoId: string;
  fondoCodigo: string;
  fondoNombre: string;
  moneda: MonedaCodigo;
  fechaProgramada: string;
  cantidadAbonos: number;
  cantidadParticipes: number;
  totalBruto: string;
  cantidadSinCuenta: number;
}

export interface ParticipeCuentaCliente {
  id: string;
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
  bancoAbono: string | null;
  tipoCuentaAbono: TipoCuentaBancariaCodigo | null;
  monedaCuentaAbono: MonedaCodigo | null;
  cuentaEnmascarada: string | null;
  fondosIds: string[];
  tieneAbonosProgramados: boolean;
}

interface PreviewItemCliente {
  abonoId: string;
  participeId: string;
  participeNombre: string;
  participeDocumento: string;
  moneda: MonedaCodigo;
  aporte: string;
  rendimientoBruto: string;
  retencionIr: string;
  netoAPagar: string;
  cuentaEnmascarada: string | null;
  bancoDestino: string | null;
  tipoCuentaDestino: TipoCuentaBancariaCodigo | null;
  monedaCuentaDestino: MonedaCodigo | null;
  cuentaLista: boolean;
  motivoCuenta: string | null;
}

interface PreviewCorridaCliente {
  fondo: FondoAbonosCliente;
  fechaPago: string;
  tasaRetencionIr: string;
  moneda: MonedaCodigo;
  items: PreviewItemCliente[];
  totalBruto: string;
  totalRetencionIr: string;
  totalNeto: string;
  cantidadSinCuentaValida: number;
}

interface AbonosClientProps {
  fondos: FondoAbonosCliente[];
  corridasIniciales: CorridaResumenCliente[];
  gruposVencimientoIniciales: GrupoVencimientoCliente[];
  participesIniciales: ParticipeCuentaCliente[];
}

const VARIANTE_ESTADO_CORRIDA: Record<EstadoCorridaPagosCodigo, LbBadgeVariant> = {
  POR_APROBAR: "warning",
  ENVIADO_BANCO: "info",
  PAGADA_PARCIAL: "info",
  PAGADA: "success",
  ANULADA: "neutral",
};

function sugerirConcepto(fechaIso: string): string {
  const fechaLabel = formatearFechaCorta(fechaIso);
  return `Abono de rendimientos · ${fechaLabel}`;
}

export function AbonosClient({
  fondos,
  corridasIniciales,
  gruposVencimientoIniciales,
  participesIniciales,
}: AbonosClientProps) {
  const router = useRouter();
  const [tabActiva, setTabActiva] = useState<"corridas" | "vencimientos" | "cuentas">("corridas");
  const [corridas] = useState<CorridaResumenCliente[]>(corridasIniciales);
  const [grupos] = useState<GrupoVencimientoCliente[]>(gruposVencimientoIniciales);
  const [participes, setParticipes] = useState<ParticipeCuentaCliente[]>(participesIniciales);

  const primerGrupo = gruposVencimientoIniciales[0];
  const [fondoId, setFondoId] = useState<string>(primerGrupo?.fondoId ?? fondos[0]?.id ?? "");
  const [fecha, setFecha] = useState<string>(primerGrupo?.fechaProgramada ?? "2026-12-31");
  const [concepto, setConcepto] = useState<string>(
    primerGrupo ? sugerirConcepto(primerGrupo.fechaProgramada) : "Abono de rendimientos",
  );
  const [tasaRetencionIr, setTasaRetencionIr] = useState<string>(TASA_RETENCION_IR_DEFECTO);

  const [preview, setPreview] = useState<PreviewCorridaCliente | null>(null);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [errorPreview, setErrorPreview] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [filtroParticipes, setFiltroParticipes] = useState("");
  const [soloSinCuenta, setSoloSinCuenta] = useState(false);
  const [participeEditando, setParticipeEditando] = useState<ParticipeModalObjetivo | null>(null);
  const [monedaModalSugerida, setMonedaModalSugerida] = useState<MonedaCodigo | undefined>(
    undefined,
  );
  const [recargaPreviewToken, setRecargaPreviewToken] = useState(0);

  const fondoSeleccionado = useMemo(
    () => fondos.find((fondo) => fondo.id === fondoId) ?? null,
    [fondos, fondoId],
  );

  const fechasDisponiblesDelFondo = useMemo(
    () => grupos.filter((grupo) => grupo.fondoId === fondoId),
    [grupos, fondoId],
  );

  const participesFiltrados = useMemo(() => {
    const termino = filtroParticipes.trim().toLowerCase();
    return participes.filter((participe) => {
      if (soloSinCuenta && participe.cuentaEnmascarada) {
        return false;
      }
      if (!termino) {
        return true;
      }
      return (
        participe.nombre.toLowerCase().includes(termino) ||
        participe.documentoEnmascarado.toLowerCase().includes(termino) ||
        participe.correo.toLowerCase().includes(termino)
      );
    });
  }, [participes, filtroParticipes, soloSinCuenta]);

  useEffect(() => {
    if (!fondoId || !fecha) {
      return;
    }

    const controlador = new AbortController();
    let activo = true;

    async function cargarPreview() {
      setCargandoPreview(true);
      setErrorPreview(null);
      try {
        const params = new URLSearchParams({
          fondoId,
          fecha,
          tasaRetencionIr,
        });
        const respuesta = await fetch(`/backoffice/abonos/api/previsualizar?${params.toString()}`, {
          cache: "no-store",
          signal: controlador.signal,
        });
        const data = (await respuesta.json().catch(() => ({}))) as PreviewCorridaCliente & {
          error?: string;
        };
        if (!activo) {
          return;
        }
        if (!respuesta.ok) {
          setPreview(null);
          setErrorPreview(data.error ?? "No se pudo calcular la vista previa.");
          return;
        }
        setPreview(data);
      } catch (error) {
        if ((error as { name?: string }).name === "AbortError") {
          return;
        }
        if (activo) {
          setPreview(null);
          setErrorPreview("No se pudo conectar para calcular la vista previa.");
        }
      } finally {
        if (activo) {
          setCargandoPreview(false);
        }
      }
    }

    void cargarPreview();
    return () => {
      activo = false;
      controlador.abort();
    };
  }, [fondoId, fecha, tasaRetencionIr, recargaPreviewToken]);

  async function manejarPrepararCorrida(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeError(null);
    setMensajeExito(null);
    setPreparando(true);

    try {
      const respuesta = await fetch("/backoffice/abonos/api/corridas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoId,
          fecha,
          concepto,
          tasaRetencionIr,
        }),
      });
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: { id: string };
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudo preparar la corrida de pagos.");
        return;
      }

      router.push(`/backoffice/abonos/${data.corrida.id}`);
      router.refresh();
    } catch {
      setMensajeError("Ocurrió un error de conexión al preparar la corrida.");
    } finally {
      setPreparando(false);
    }
  }

  function cargarGrupoEnFormulario(grupo: GrupoVencimientoCliente) {
    setFondoId(grupo.fondoId);
    setFecha(grupo.fechaProgramada);
    setConcepto(sugerirConcepto(grupo.fechaProgramada));
    setTabActiva("corridas");
    setMensajeError(null);
    setMensajeExito(null);
  }

  function manejarCuentaActualizada(actualizado: ParticipeActualizadoPayload) {
    setParticipes((previos) =>
      previos.map((item) => (item.id === actualizado.id ? actualizado : item)),
    );
    setParticipeEditando(null);
    setMensajeExito(
      `Cuenta bancaria actualizada para ${actualizado.nombre} (${actualizado.cuentaEnmascarada}).`,
    );
    setRecargaPreviewToken((prev) => prev + 1);
    router.refresh();
  }

  const corridasPorAprobar = corridas.filter((c) => c.estado === "POR_APROBAR").length;
  const corridasEnviadas = corridas.filter(
    (c) => c.estado === "ENVIADO_BANCO" || c.estado === "PAGADA_PARCIAL",
  ).length;
  const abonosSinCorrida = grupos.reduce((acc, g) => acc + g.cantidadAbonos, 0);
  const participesSinCuentaConProgramado = participes.filter(
    (p) => p.tieneAbonosProgramados && !p.cuentaEnmascarada,
  ).length;

  return (
    <div className="lb-bo-stack">
      <LbSectionHeader
        eyebrow="Backoffice · Tesorería"
        title="Abonos programados"
        description="Prepara corridas de pago por fondo y fecha, aplica retención de IR y genera el archivo preliminar para Interbank."
      />

      <LbAlert variant="info" title="Instrucciones para el banco con doble control">
        La plataforma nunca recibe ni custodia dinero: solo genera instrucciones para las cuentas
        bancarias del fondo. Cada archivo agrupa una sola moneda (PEN o USD) y requiere aprobación
        de un usuario distinto al que preparó la corrida.
      </LbAlert>

      {mensajeError ? (
        <LbAlert variant="danger" title="No se pudo completar la operación">
          {mensajeError}
        </LbAlert>
      ) : null}

      {mensajeExito ? (
        <LbAlert variant="success" title="Actualización registrada">
          {mensajeExito}
        </LbAlert>
      ) : null}

      <section className="lb-bo-kpi-grid" aria-label="Resumen de abonos programados">
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Corridas por aprobar</span>
          <span className="lb-bo-kpi-value">{corridasPorAprobar}</span>
          <span className="lb-bo-kpi-meta">Pendientes de doble control</span>
        </div>
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Enviadas al banco</span>
          <span className="lb-bo-kpi-value">{corridasEnviadas}</span>
          <span className="lb-bo-kpi-meta">En proceso o pago parcial</span>
        </div>
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Abonos sin corrida</span>
          <span className="lb-bo-kpi-value">{abonosSinCorrida}</span>
          <span className="lb-bo-kpi-meta">Programados listos para preparar</span>
        </div>
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Sin cuenta de abono</span>
          <span className="lb-bo-kpi-value">{participesSinCuentaConProgramado}</span>
          <span className="lb-bo-kpi-meta">Partícipes con abono programado</span>
        </div>
      </section>

      <div className="lb-tabs">
        <div role="tablist" aria-label="Secciones de abonos programados" className="lb-tablist">
          <button
            type="button"
            role="tab"
            id="abonos-tab-corridas"
            aria-controls="abonos-panel-corridas"
            aria-selected={tabActiva === "corridas"}
            className="lb-tab"
            onClick={() => setTabActiva("corridas")}
          >
            Corridas de pagos
          </button>
          <button
            type="button"
            role="tab"
            id="abonos-tab-vencimientos"
            aria-controls="abonos-panel-vencimientos"
            aria-selected={tabActiva === "vencimientos"}
            className="lb-tab"
            onClick={() => setTabActiva("vencimientos")}
          >
            {`Próximos vencimientos (${grupos.length})`}
          </button>
          <button
            type="button"
            role="tab"
            id="abonos-tab-cuentas"
            aria-controls="abonos-panel-cuentas"
            aria-selected={tabActiva === "cuentas"}
            className="lb-tab"
            onClick={() => setTabActiva("cuentas")}
          >
            {`Cuentas de abono (${participes.length})`}
          </button>
        </div>

        {tabActiva === "corridas" ? (
          <div
            role="tabpanel"
            id="abonos-panel-corridas"
            aria-labelledby="abonos-tab-corridas"
            className="lb-tabpanel lb-bo-stack"
          >
            {fondos.length === 0 ? (
              <LbAlert variant="info" title="Sin fondos asignados">
                Aún no tienes fondos asignados para preparar corridas de pago.
              </LbAlert>
            ) : (
              <section className="lb-bo-card" aria-labelledby="preparar-corrida-titulo">
                <div>
                  <h2 id="preparar-corrida-titulo" className="lb-bo-card-title">
                    Preparar corrida de pagos
                  </h2>
                  <p className="lb-abn-empty-text">
                    Selecciona el fondo, la fecha programada y la tasa de retención de IR. Solo se
                    incluyen abonos programados que no formen parte de otra corrida activa.
                  </p>
                </div>

                <form className="lb-bo-stack" onSubmit={manejarPrepararCorrida}>
                  <div className="lb-abn-form-grid">
                    <LbField id="abn-fondo" label="Fondo" required>
                      <select
                        id="abn-fondo"
                        className="lb-field-control"
                        value={fondoId}
                        onChange={(evento) => {
                          const nuevoFondoId = evento.target.value;
                          setFondoId(nuevoFondoId);
                          const siguienteGrupo = grupos.find((g) => g.fondoId === nuevoFondoId);
                          if (siguienteGrupo) {
                            setFecha(siguienteGrupo.fechaProgramada);
                            setConcepto(sugerirConcepto(siguienteGrupo.fechaProgramada));
                          }
                        }}
                        required
                      >
                        {fondos.map((fondo) => (
                          <option key={fondo.id} value={fondo.id}>
                            {fondo.nombre} ({fondo.moneda})
                          </option>
                        ))}
                      </select>
                    </LbField>

                    <LbField id="abn-fecha" label="Fecha programada" required>
                      <input
                        id="abn-fecha"
                        type="date"
                        className="lb-field-control"
                        value={fecha}
                        onChange={(evento) => setFecha(evento.target.value)}
                        required
                      />
                    </LbField>

                    <LbField
                      id="abn-tasa-ir"
                      label="Retención IR (%)"
                      required
                      hint="5.00 % por defecto"
                    >
                      <input
                        id="abn-tasa-ir"
                        type="number"
                        step="0.01"
                        min="0"
                        max="30"
                        className="lb-field-control"
                        value={tasaRetencionIr}
                        onChange={(evento) => setTasaRetencionIr(evento.target.value)}
                        required
                      />
                    </LbField>

                    <div className="lb-abn-field-wide">
                      <LbField id="abn-concepto" label="Concepto de la corrida" required>
                        <input
                          id="abn-concepto"
                          className="lb-field-control"
                          value={concepto}
                          onChange={(evento) => setConcepto(evento.target.value)}
                          placeholder="Ej. Rendimiento trimestral dic 2026"
                          required
                        />
                      </LbField>
                    </div>
                  </div>

                  {fechasDisponiblesDelFondo.length > 0 ? (
                    <div className="lb-abn-chips-row">
                      <span className="lb-abn-chips-label">Fechas con abonos programados:</span>
                      {fechasDisponiblesDelFondo.map((grupo) => (
                        <button
                          key={`${grupo.fondoId}-${grupo.fechaProgramada}`}
                          type="button"
                          className={
                            fecha === grupo.fechaProgramada
                              ? "lb-abn-chip lb-abn-chip--active"
                              : "lb-abn-chip"
                          }
                          onClick={() => {
                            setFecha(grupo.fechaProgramada);
                            setConcepto(sugerirConcepto(grupo.fechaProgramada));
                          }}
                        >
                          {formatearFechaCorta(grupo.fechaProgramada)} · {grupo.cantidadAbonos}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="lb-abn-preview-box">
                    <div className="lb-abn-preview-header">
                      <h3 className="lb-abn-preview-title">Vista previa de la corrida</h3>
                      {preview ? (
                        <div className="lb-abn-actions">
                          <LbBadge variant="info">{preview.moneda}</LbBadge>
                          <span className="lb-abn-chips-label">
                            {preview.items.length} {preview.items.length === 1 ? "abono" : "abonos"}{" "}
                            · IR {formatearPorcentaje(preview.tasaRetencionIr)}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {cargandoPreview ? (
                      <p className="lb-abn-empty-text">
                        Calculando montos e impuesto a la renta...
                      </p>
                    ) : errorPreview ? (
                      <LbAlert variant="warning">{errorPreview}</LbAlert>
                    ) : !preview || preview.items.length === 0 ? (
                      <p className="lb-abn-empty-text">
                        No hay abonos programados pendientes para{" "}
                        {fondoSeleccionado?.nombre ?? "este fondo"} en la fecha seleccionada.
                      </p>
                    ) : (
                      <>
                        {preview.cantidadSinCuentaValida > 0 ? (
                          <LbAlert variant="warning" title="Cuentas de abono por completar">
                            {preview.cantidadSinCuentaValida}{" "}
                            {preview.cantidadSinCuentaValida === 1
                              ? "partícipe aún no tiene cuenta válida en la moneda del fondo."
                              : "partícipes aún no tienen cuenta válida en la moneda del fondo."}{" "}
                            Puedes preparar la corrida ahora y registrar las cuentas o usar la
                            opción &quot;Pasar a manual&quot; antes de aprobar.
                          </LbAlert>
                        ) : null}

                        <LbTable
                          className="lb-abn-table"
                          caption="Vista previa de abonos incluidos en la corrida"
                          footer={`Total bruto: ${formatearMonto(preview.totalBruto, preview.moneda)} · Retención IR: ${formatearMonto(preview.totalRetencionIr, preview.moneda)} · Neto a pagar: ${formatearMonto(preview.totalNeto, preview.moneda)}`}
                        >
                          <LbTableHead>
                            <LbTableRow>
                              <LbTableHeaderCell>Partícipe</LbTableHeaderCell>
                              <LbTableHeaderCell align="right">Aporte</LbTableHeaderCell>
                              <LbTableHeaderCell align="right">Bruto</LbTableHeaderCell>
                              <LbTableHeaderCell align="right">Retención IR</LbTableHeaderCell>
                              <LbTableHeaderCell align="right">Neto a pagar</LbTableHeaderCell>
                              <LbTableHeaderCell>Cuenta destino</LbTableHeaderCell>
                            </LbTableRow>
                          </LbTableHead>
                          <LbTableBody>
                            {preview.items.map((item) => (
                              <LbTableRow key={item.abonoId}>
                                <LbTableCell className="lb-abn-participe-cell">
                                  <strong>{item.participeNombre}</strong>
                                  <span className="lb-bo-cell-sub">{item.participeDocumento}</span>
                                </LbTableCell>
                                <LbTableCell align="right">
                                  {formatearMonto(item.aporte, item.moneda)}
                                </LbTableCell>
                                <LbTableCell align="right">
                                  {formatearMonto(item.rendimientoBruto, item.moneda)}
                                </LbTableCell>
                                <LbTableCell align="right">
                                  {formatearMonto(item.retencionIr, item.moneda)}
                                </LbTableCell>
                                <LbTableCell align="right" strong>
                                  {formatearMonto(item.netoAPagar, item.moneda)}
                                </LbTableCell>
                                <LbTableCell className="lb-abn-account-cell">
                                  {item.cuentaLista && item.cuentaEnmascarada ? (
                                    <span>
                                      {item.cuentaEnmascarada}
                                      <span className="lb-bo-cell-sub">
                                        {item.monedaCuentaDestino}
                                        {item.tipoCuentaDestino
                                          ? ` · ${ETIQUETA_TIPO_CUENTA[item.tipoCuentaDestino]}`
                                          : ""}
                                      </span>
                                    </span>
                                  ) : (
                                    <div className="lb-abn-missing-cell">
                                      <span className="lb-abn-missing-text">
                                        {item.monedaCuentaDestino &&
                                        item.monedaCuentaDestino !== preview.moneda
                                          ? `Cuenta en ${item.monedaCuentaDestino}`
                                          : "Sin cuenta registrada"}
                                      </span>
                                      <LbButton
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          setMonedaModalSugerida(preview.moneda);
                                          setParticipeEditando({
                                            id: item.participeId,
                                            nombre: item.participeNombre,
                                            documentoEnmascarado: item.participeDocumento,
                                            bancoAbono: item.bancoDestino,
                                            tipoCuentaAbono: item.tipoCuentaDestino,
                                            monedaCuentaAbono: item.monedaCuentaDestino,
                                            cuentaEnmascarada: item.cuentaEnmascarada,
                                          });
                                        }}
                                      >
                                        Registrar cuenta
                                      </LbButton>
                                    </div>
                                  )}
                                </LbTableCell>
                              </LbTableRow>
                            ))}
                          </LbTableBody>
                        </LbTable>
                      </>
                    )}
                  </div>

                  <div className="lb-abn-actions">
                    <LbButton
                      type="submit"
                      variant="primary"
                      disabled={preparando || !preview || preview.items.length === 0}
                    >
                      {preparando ? "Preparando corrida..." : "Preparar corrida"}
                    </LbButton>
                  </div>
                </form>
              </section>
            )}

            <LbTable
              title="Abonos programados a partícipes"
              meta={`${corridas.length} ${corridas.length === 1 ? "corrida" : "corridas"}`}
              caption="Historial de corridas de pagos preparadas, enviadas al banco y pagadas"
              footer="Cada corrida conserva el detalle exacto de montos, retención IR y trazabilidad de aprobación."
            >
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Fecha</LbTableHeaderCell>
                  <LbTableHeaderCell>Fondo</LbTableHeaderCell>
                  <LbTableHeaderCell>Concepto</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Partícipes</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Bruto</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Retención IR</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Neto a abonar</LbTableHeaderCell>
                  <LbTableHeaderCell>Estado</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {corridas.length === 0 ? (
                  <LbTableRow>
                    <LbTableCell colSpan={9} wrap>
                      Aún no hay corridas de pagos registradas. Prepara la primera usando el
                      formulario superior.
                    </LbTableCell>
                  </LbTableRow>
                ) : (
                  corridas.map((corrida) => (
                    <LbTableRow key={corrida.id}>
                      <LbTableCell>{formatearFechaCorta(corrida.fechaPago)}</LbTableCell>
                      <LbTableCell wrap>
                        <Link href={`/backoffice/abonos/${corrida.id}`} className="lb-bo-fund-link">
                          {corrida.fondo.nombre}
                        </Link>
                        <span className="lb-bo-cell-sub">
                          {corrida.fondo.codigo} · {corrida.moneda}
                        </span>
                      </LbTableCell>
                      <LbTableCell wrap>
                        <span>{corrida.concepto}</span>
                        <span className="lb-bo-cell-sub">
                          Preparó: {corrida.preparadoPorNombre}
                          {corrida.aprobadoPorNombre
                            ? ` · Aprobó: ${corrida.aprobadoPorNombre}`
                            : ""}
                        </span>
                      </LbTableCell>
                      <LbTableCell align="right">{corrida.cantidadItems}</LbTableCell>
                      <LbTableCell align="right">
                        {formatearMonto(corrida.totalBruto, corrida.moneda)}
                      </LbTableCell>
                      <LbTableCell align="right">
                        {formatearMonto(corrida.totalRetencionIr, corrida.moneda)}
                      </LbTableCell>
                      <LbTableCell align="right" strong>
                        {formatearMonto(corrida.totalNeto, corrida.moneda)}
                      </LbTableCell>
                      <LbTableCell>
                        <LbBadge variant={VARIANTE_ESTADO_CORRIDA[corrida.estado]}>
                          {ETIQUETA_ESTADO_CORRIDA[corrida.estado]}
                        </LbBadge>
                      </LbTableCell>
                      <LbTableCell align="right">
                        <LbButton
                          href={`/backoffice/abonos/${corrida.id}`}
                          variant="ghost"
                          size="sm"
                        >
                          {corrida.estado === "POR_APROBAR" ? "Revisar" : "Ver detalle"}
                        </LbButton>
                      </LbTableCell>
                    </LbTableRow>
                  ))
                )}
              </LbTableBody>
            </LbTable>
          </div>
        ) : null}

        {tabActiva === "vencimientos" ? (
          <div
            role="tabpanel"
            id="abonos-panel-vencimientos"
            aria-labelledby="abonos-tab-vencimientos"
            className="lb-tabpanel"
          >
            <LbTable
              title="Próximos vencimientos sin corrida"
              meta={`${grupos.length} ${grupos.length === 1 ? "fecha" : "fechas"}`}
              caption="Abonos en estado programado agrupados por fondo y fecha"
              footer="Selecciona un grupo para cargarlo en el formulario de preparación de corrida."
            >
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Fecha</LbTableHeaderCell>
                  <LbTableHeaderCell>Fondo</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Partícipes</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Abonos</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Total bruto</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Sin cuenta</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {grupos.length === 0 ? (
                  <LbTableRow>
                    <LbTableCell colSpan={7} wrap>
                      No hay abonos programados pendientes de incluir en una corrida.
                    </LbTableCell>
                  </LbTableRow>
                ) : (
                  grupos.map((grupo) => (
                    <LbTableRow key={`${grupo.fondoId}-${grupo.fechaProgramada}`}>
                      <LbTableCell>{formatearFechaCorta(grupo.fechaProgramada)}</LbTableCell>
                      <LbTableCell wrap>
                        <strong>{grupo.fondoNombre}</strong>
                        <span className="lb-bo-cell-sub">
                          {grupo.fondoCodigo} · {grupo.moneda}
                        </span>
                      </LbTableCell>
                      <LbTableCell align="right">{grupo.cantidadParticipes}</LbTableCell>
                      <LbTableCell align="right">{grupo.cantidadAbonos}</LbTableCell>
                      <LbTableCell align="right" strong>
                        {formatearMonto(grupo.totalBruto, grupo.moneda)}
                      </LbTableCell>
                      <LbTableCell align="right">
                        {grupo.cantidadSinCuenta > 0 ? (
                          <LbBadge variant="warning">{grupo.cantidadSinCuenta}</LbBadge>
                        ) : (
                          <LbBadge variant="success">0</LbBadge>
                        )}
                      </LbTableCell>
                      <LbTableCell align="right">
                        <LbButton
                          variant="secondary"
                          size="sm"
                          onClick={() => cargarGrupoEnFormulario(grupo)}
                        >
                          Preparar fecha
                        </LbButton>
                      </LbTableCell>
                    </LbTableRow>
                  ))
                )}
              </LbTableBody>
            </LbTable>
          </div>
        ) : null}

        {tabActiva === "cuentas" ? (
          <div
            role="tabpanel"
            id="abonos-panel-cuentas"
            aria-labelledby="abonos-tab-cuentas"
            className="lb-tabpanel lb-bo-stack"
          >
            <div className="lb-bo-card">
              <div className="lb-abn-filter-row">
                <div className="lb-abn-filter-input">
                  <LbField id="filtro-participe" label="Buscar partícipe">
                    <input
                      id="filtro-participe"
                      className="lb-field-control"
                      value={filtroParticipes}
                      onChange={(evento) => setFiltroParticipes(evento.target.value)}
                      placeholder="Nombre, documento o correo"
                    />
                  </LbField>
                </div>
                <LbButton
                  variant={soloSinCuenta ? "accent" : "secondary"}
                  size="sm"
                  onClick={() => setSoloSinCuenta((prev) => !prev)}
                >
                  {soloSinCuenta ? "Mostrando sin cuenta" : "Filtrar sin cuenta"}
                </LbButton>
              </div>
            </div>

            <LbTable
              title="Cuentas bancarias de abono"
              meta={`${participesFiltrados.length} ${participesFiltrados.length === 1 ? "partícipe" : "partícipes"}`}
              caption="Cuentas registradas para generar archivos de pagos masivos"
              footer="En pantalla solo se muestra la cuenta enmascarada. Cada cambio queda registrado en auditoría."
            >
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Partícipe</LbTableHeaderCell>
                  <LbTableHeaderCell>Cuenta de abono</LbTableHeaderCell>
                  <LbTableHeaderCell>Tipo</LbTableHeaderCell>
                  <LbTableHeaderCell>Moneda</LbTableHeaderCell>
                  <LbTableHeaderCell>Abonos programados</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {participesFiltrados.length === 0 ? (
                  <LbTableRow>
                    <LbTableCell colSpan={6} wrap>
                      No se encontraron partícipes con los filtros actuales.
                    </LbTableCell>
                  </LbTableRow>
                ) : (
                  participesFiltrados.map((participe) => (
                    <LbTableRow key={participe.id}>
                      <LbTableCell wrap>
                        <strong>{participe.nombre}</strong>
                        <span className="lb-bo-cell-sub">{participe.documentoEnmascarado}</span>
                      </LbTableCell>
                      <LbTableCell>
                        {participe.cuentaEnmascarada ? (
                          participe.cuentaEnmascarada
                        ) : (
                          <LbBadge variant="warning">Sin registrar</LbBadge>
                        )}
                      </LbTableCell>
                      <LbTableCell>
                        {participe.tipoCuentaAbono
                          ? ETIQUETA_TIPO_CUENTA[participe.tipoCuentaAbono]
                          : "—"}
                      </LbTableCell>
                      <LbTableCell>{participe.monedaCuentaAbono ?? "—"}</LbTableCell>
                      <LbTableCell>
                        {participe.tieneAbonosProgramados ? (
                          <LbBadge variant="info">Con abonos</LbBadge>
                        ) : (
                          <span className="lb-abn-empty-text">Sin pendientes</span>
                        )}
                      </LbTableCell>
                      <LbTableCell align="right">
                        <LbButton
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setMonedaModalSugerida(participe.monedaCuentaAbono ?? "PEN");
                            setParticipeEditando({
                              id: participe.id,
                              nombre: participe.nombre,
                              documentoEnmascarado: participe.documentoEnmascarado,
                              bancoAbono: participe.bancoAbono,
                              tipoCuentaAbono: participe.tipoCuentaAbono,
                              monedaCuentaAbono: participe.monedaCuentaAbono,
                              cuentaEnmascarada: participe.cuentaEnmascarada,
                            });
                          }}
                        >
                          {participe.cuentaEnmascarada ? "Editar cuenta" : "Registrar cuenta"}
                        </LbButton>
                      </LbTableCell>
                    </LbTableRow>
                  ))
                )}
              </LbTableBody>
            </LbTable>
          </div>
        ) : null}
      </div>

      {participeEditando ? (
        <ModalCuentaParticipe
          participe={participeEditando}
          monedaSugerida={monedaModalSugerida}
          onCerrar={() => setParticipeEditando(null)}
          onGuardado={manejarCuentaActualizada}
        />
      ) : null}
    </div>
  );
}
