"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { formatearFechaCorta, formatearMonto, formatearPorcentaje } from "@/components/backoffice";
import {
  LbAlert,
  LbBadge,
  type LbBadgeVariant,
  LbButton,
  LbField,
  LbTable,
  LbTableBody,
  LbTableCell,
  LbTableHead,
  LbTableHeaderCell,
  LbTableRow,
} from "@/components/ui";
import {
  ETIQUETA_ESTADO_CORRIDA,
  ETIQUETA_ESTADO_ITEM_CORRIDA,
  ETIQUETA_TIPO_CUENTA,
  type EstadoCorridaPagosCodigo,
  type EstadoItemCorridaCodigo,
  type MonedaCodigo,
  type TipoCuentaBancariaCodigo,
} from "@/lib/abonos";
import {
  ModalCuentaParticipe,
  type ParticipeActualizadoPayload,
  type ParticipeModalObjetivo,
} from "../modal-cuenta-participe";

export interface ItemCorridaCliente {
  id: string;
  corridaId: string;
  abonoId: string;
  participeId: string;
  participeNombre: string;
  participeDocumento: string;
  tipoAbono: "INTERES" | "CAPITAL" | "DIVIDENDO";
  moneda: MonedaCodigo;
  aporte: string;
  rendimientoBruto: string;
  retencionIr: string;
  netoAPagar: string;
  bancoDestino: string | null;
  tipoCuentaDestino: TipoCuentaBancariaCodigo | null;
  monedaCuentaDestino: MonedaCodigo | null;
  cuentaDestinoEnmascarada: string | null;
  estado: EstadoItemCorridaCodigo;
  motivoManual: string | null;
  marcadoManualEn: string | null;
  fechaPagada: string | null;
  pagadoEn: string | null;
}

export interface CorridaDetalleCliente {
  id: string;
  fondoId: string;
  fondo: {
    id: string;
    codigo: string;
    nombre: string;
    moneda: MonedaCodigo;
  };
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
  bancoFormato: string;
  preparadoPorId: string;
  preparadoPorCorreo: string;
  preparadoPorNombre: string;
  aprobadoPorId: string | null;
  aprobadoPorCorreo: string | null;
  aprobadoPorNombre: string | null;
  aprobadoEn: string | null;
  archivoNombre: string | null;
  archivoHashSha256: string | null;
  archivoTamanoBytes: number | null;
  items: ItemCorridaCliente[];
}

interface CorridaDetalleClientProps {
  corridaInicial: CorridaDetalleCliente;
  usuarioActualId: string;
  fechaHoyIso: string;
}

const VARIANTE_CORRIDA: Record<EstadoCorridaPagosCodigo, LbBadgeVariant> = {
  POR_APROBAR: "warning",
  ENVIADO_BANCO: "info",
  PAGADA_PARCIAL: "info",
  PAGADA: "success",
  ANULADA: "neutral",
};

const VARIANTE_ITEM: Record<EstadoItemCorridaCodigo, LbBadgeVariant> = {
  PENDIENTE: "neutral",
  ENVIADO_BANCO: "info",
  PAGADO: "success",
  MANUAL: "warning",
};

function formatearTamanoBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function CorridaDetalleClient({
  corridaInicial,
  usuarioActualId,
  fechaHoyIso,
}: CorridaDetalleClientProps) {
  const router = useRouter();
  const [corrida, setCorrida] = useState<CorridaDetalleCliente>(corridaInicial);
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [fechaPagada, setFechaPagada] = useState<string>(fechaHoyIso);
  const [procesando, setProcesando] = useState(false);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [itemParaManual, setItemParaManual] = useState<ItemCorridaCliente | null>(null);
  const [motivoManual, setMotivoManual] = useState("");
  const [mostrarModalAnular, setMostrarModalAnular] = useState(false);
  const [motivoAnulacion, setMotivoAnulacion] = useState("");
  const [participeEditando, setParticipeEditando] = useState<ParticipeModalObjetivo | null>(null);

  const esPreparador = corrida.preparadoPorId === usuarioActualId;
  const estaPorAprobar = corrida.estado === "POR_APROBAR";
  const permitePagar = corrida.estado === "ENVIADO_BANCO" || corrida.estado === "PAGADA_PARCIAL";

  const itemsPagables = useMemo(
    () =>
      permitePagar
        ? corrida.items.filter(
            (item) => item.estado === "ENVIADO_BANCO" || item.estado === "MANUAL",
          )
        : [],
    [corrida.items, permitePagar],
  );

  const itemsBancoPendientes = useMemo(
    () => corrida.items.filter((item) => item.estado === "PENDIENTE"),
    [corrida.items],
  );

  const itemsConCuentaInvalida = useMemo(
    () =>
      itemsBancoPendientes.filter(
        (item) =>
          !item.cuentaDestinoEnmascarada ||
          !item.monedaCuentaDestino ||
          item.monedaCuentaDestino !== corrida.moneda,
      ),
    [itemsBancoPendientes, corrida.moneda],
  );

  const todosPagablesSeleccionados =
    itemsPagables.length > 0 && itemsPagables.every((item) => seleccionados.includes(item.id));

  const cantidadPagados = corrida.items.filter((i) => i.estado === "PAGADO").length;

  function sumarNetoDecimal(items: readonly ItemCorridaCliente[]): string {
    let total = BigInt(0);
    for (const item of items) {
      const [ent = "0", frac = "00"] = item.netoAPagar.split(".");
      const entero = BigInt(ent.replace(/[^0-9]/g, "") || "0");
      const fraccion = BigInt(
        frac
          .replace(/[^0-9]/g, "")
          .slice(0, 2)
          .padEnd(2, "0"),
      );
      total += entero * BigInt(100) + fraccion;
    }
    const enteroStr = (total / BigInt(100)).toString();
    const fraccionStr = (total % BigInt(100)).toString().padStart(2, "0");
    return `${enteroStr}.${fraccionStr}`;
  }

  const subtotalManual = useMemo(
    () => sumarNetoDecimal(corrida.items.filter((item) => item.estado === "MANUAL")),
    [corrida.items],
  );

  const subtotalBanco = useMemo(
    () => sumarNetoDecimal(corrida.items.filter((item) => item.estado !== "MANUAL")),
    [corrida.items],
  );

  function alternarSeleccion(itemId: string) {
    setSeleccionados((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
    );
  }

  function alternarSeleccionarTodos() {
    if (todosPagablesSeleccionados) {
      setSeleccionados([]);
    } else {
      setSeleccionados(itemsPagables.map((item) => item.id));
    }
  }

  async function manejarAprobar() {
    setMensajeError(null);
    setMensajeExito(null);
    setProcesando(true);
    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/aprobar`,
        { method: "POST" },
      );
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: CorridaDetalleCliente;
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudo aprobar la corrida de pagos.");
        return;
      }
      setCorrida(data.corrida);
      setMensajeExito(
        data.corrida.archivoNombre
          ? `Corrida aprobada. Se generó el archivo ${data.corrida.archivoNombre} y los abonos pasaron a Enviado al banco.`
          : "Corrida aprobada. Los abonos quedaron en modo manual para seguimiento de tesorería.",
      );
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al aprobar la corrida.");
    } finally {
      setProcesando(false);
    }
  }

  async function manejarPasarAManual(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!itemParaManual) return;
    setMensajeError(null);
    setMensajeExito(null);
    setProcesando(true);
    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/items/${encodeURIComponent(itemParaManual.id)}/manual`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ motivo: motivoManual }),
        },
      );
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: CorridaDetalleCliente;
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudo pasar el abono a manual.");
        return;
      }
      setCorrida(data.corrida);
      setMensajeExito(`El abono de ${itemParaManual.participeNombre} pasó a pago manual.`);
      setItemParaManual(null);
      setMotivoManual("");
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al pasar el abono a manual.");
    } finally {
      setProcesando(false);
    }
  }

  async function manejarRestaurarABanco(item: ItemCorridaCliente) {
    setMensajeError(null);
    setMensajeExito(null);
    setProcesando(true);
    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/items/${encodeURIComponent(item.id)}/manual`,
        { method: "DELETE" },
      );
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: CorridaDetalleCliente;
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudo devolver el abono al archivo bancario.");
        return;
      }
      setCorrida(data.corrida);
      setMensajeExito(
        `El abono de ${item.participeNombre} regresó al lote para el archivo del banco.`,
      );
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al actualizar el abono.");
    } finally {
      setProcesando(false);
    }
  }

  async function manejarMarcarPagadoUno(item: ItemCorridaCliente) {
    setMensajeError(null);
    setMensajeExito(null);
    setProcesando(true);
    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/items/${encodeURIComponent(item.id)}/pagar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fechaPagada }),
        },
      );
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: CorridaDetalleCliente;
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudo registrar el pago.");
        return;
      }
      setCorrida(data.corrida);
      setSeleccionados((prev) => prev.filter((id) => id !== item.id));
      setMensajeExito(`Pago confirmado para ${item.participeNombre}.`);
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al registrar el pago.");
    } finally {
      setProcesando(false);
    }
  }

  async function manejarMarcarPagadosBloque(itemIdsObjetivo: string[]) {
    if (itemIdsObjetivo.length === 0) return;
    setMensajeError(null);
    setMensajeExito(null);
    setProcesando(true);
    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/pagar-bloque`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemIds: itemIdsObjetivo, fechaPagada }),
        },
      );
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: CorridaDetalleCliente;
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudieron marcar los abonos como pagados.");
        return;
      }
      setCorrida(data.corrida);
      setSeleccionados([]);
      setMensajeExito(
        `${itemIdsObjetivo.length} ${itemIdsObjetivo.length === 1 ? "abono marcado" : "abonos marcados"} como pagados.`,
      );
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al registrar los pagos en bloque.");
    } finally {
      setProcesando(false);
    }
  }

  async function manejarAnularCorrida(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeError(null);
    setMensajeExito(null);
    setProcesando(true);
    try {
      const respuesta = await fetch(
        `/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/anular`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ motivo: motivoAnulacion }),
        },
      );
      const data = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        corrida?: CorridaDetalleCliente;
      };
      if (!respuesta.ok || !data.corrida) {
        setMensajeError(data.error ?? "No se pudo anular la corrida.");
        return;
      }
      setCorrida(data.corrida);
      setMostrarModalAnular(false);
      setMotivoAnulacion("");
      setMensajeExito(
        "Corrida anulada. Los abonos volvieron a estar disponibles para preparar otra.",
      );
      router.refresh();
    } catch {
      setMensajeError("Error de conexión al anular la corrida.");
    } finally {
      setProcesando(false);
    }
  }

  function manejarCuentaActualizada(actualizado: ParticipeActualizadoPayload) {
    setCorrida((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.participeId === actualizado.id && item.estado === "PENDIENTE"
          ? {
              ...item,
              bancoDestino: actualizado.bancoAbono,
              tipoCuentaDestino: actualizado.tipoCuentaAbono,
              monedaCuentaDestino: actualizado.monedaCuentaAbono,
              cuentaDestinoEnmascarada: actualizado.cuentaEnmascarada,
            }
          : item,
      ),
    }));
    setParticipeEditando(null);
    setMensajeExito(
      `Cuenta bancaria actualizada para ${actualizado.nombre} (${actualizado.cuentaEnmascarada}).`,
    );
    router.refresh();
  }

  return (
    <div className="lb-bo-stack">
      <nav aria-label="Ruta de navegación" className="lb-bo-breadcrumb">
        <Link href="/backoffice/abonos" className="lb-bo-breadcrumb-link">
          Abonos programados
        </Link>
        <span aria-hidden="true">›</span>
        <span>Corrida de pagos</span>
      </nav>

      <header className="lb-abn-header-card">
        <div className="lb-abn-header-top">
          <div className="lb-abn-header-info">
            <h1 className="lb-abn-title">
              {`Corrida de pagos · ${formatearFechaCorta(corrida.fechaPago)} · ${corrida.fondo.nombre}`}
            </h1>
            <p className="lb-abn-subtitle">
              {`${corrida.cantidadItems} ${corrida.cantidadItems === 1 ? "partícipe" : "partícipes"} · ${corrida.concepto} · Retención IR ${formatearPorcentaje(corrida.tasaRetencionIr)} · Moneda ${corrida.moneda}`}
            </p>
          </div>

          <div className="lb-abn-actions">
            <LbBadge variant={VARIANTE_CORRIDA[corrida.estado]}>
              {ETIQUETA_ESTADO_CORRIDA[corrida.estado]}
            </LbBadge>

            {estaPorAprobar ? (
              <>
                <LbButton
                  variant="accent"
                  disabled={procesando || esPreparador || itemsConCuentaInvalida.length > 0}
                  onClick={manejarAprobar}
                >
                  Aprobar y generar archivo del banco
                </LbButton>
                <LbButton
                  variant="secondary"
                  disabled={procesando}
                  onClick={() => setMostrarModalAnular(true)}
                >
                  Anular corrida
                </LbButton>
              </>
            ) : null}

            {corrida.archivoNombre ? (
              <a
                href={`/backoffice/abonos/api/corridas/${encodeURIComponent(corrida.id)}/archivo`}
                className="lb-btn lb-btn--primary"
              >
                Descargar archivo CSV
              </a>
            ) : null}
          </div>
        </div>

        <div className="lb-abn-trace-grid">
          <div className="lb-abn-trace-item">
            <span className="lb-abn-trace-label">Preparada por</span>
            <span className="lb-abn-trace-value">{corrida.preparadoPorNombre}</span>
            <span className="lb-abn-trace-sub">{corrida.preparadoPorCorreo}</span>
          </div>
          <div className="lb-abn-trace-item">
            <span className="lb-abn-trace-label">Aprobada por</span>
            <span className="lb-abn-trace-value">
              {corrida.aprobadoPorNombre ?? "Pendiente de aprobación"}
            </span>
            <span className="lb-abn-trace-sub">
              {corrida.aprobadoEn
                ? `${corrida.aprobadoPorCorreo} · ${formatearFechaCorta(corrida.aprobadoEn)}`
                : "Doble control requerido"}
            </span>
          </div>
          <div className="lb-abn-trace-item">
            <span className="lb-abn-trace-label">Archivo bancario</span>
            <span className="lb-abn-trace-value">{corrida.archivoNombre ?? "Sin generar"}</span>
            <span className="lb-abn-trace-sub">
              {corrida.archivoNombre
                ? `Interbank CSV preliminar · ${formatearTamanoBytes(corrida.archivoTamanoBytes)}`
                : `${corrida.cantidadBanco} en archivo · ${corrida.cantidadManuales} manuales`}
            </span>
          </div>
          <div className="lb-abn-trace-item">
            <span className="lb-abn-trace-label">Progreso de pagos</span>
            <span className="lb-abn-trace-value">
              {`${cantidadPagados} de ${corrida.cantidadItems} pagados`}
            </span>
            <span className="lb-abn-trace-sub">{`${corrida.cantidadManuales} en modo manual`}</span>
          </div>
        </div>
      </header>

      {mensajeError ? (
        <LbAlert variant="danger" title="No se pudo completar la operación">
          {mensajeError}
        </LbAlert>
      ) : null}

      {mensajeExito ? (
        <LbAlert variant="success" title="Operación registrada">
          {mensajeExito}
        </LbAlert>
      ) : null}

      {estaPorAprobar && esPreparador ? (
        <LbAlert variant="warning" title="Doble control activo">
          Preparaste esta corrida. Por control interno, otro usuario autorizado de Backoffice o
          Administración debe aprobarla y generar el archivo del banco.
        </LbAlert>
      ) : null}

      {estaPorAprobar && itemsConCuentaInvalida.length > 0 ? (
        <LbAlert variant="warning" title="Completa las cuentas destino antes de aprobar">
          {`${itemsConCuentaInvalida.length} ${itemsConCuentaInvalida.length === 1 ? "partícipe necesita" : "partícipes necesitan"} una cuenta bancaria válida en ${corrida.moneda} o pasar a pago manual para poder generar el archivo.`}
        </LbAlert>
      ) : null}

      {corrida.archivoNombre ? (
        <LbAlert variant="info" title="Archivo preliminar para Interbank">
          La plataforma solo genera instrucciones de pago; no debita ni custodia dinero. Valida el
          layout CSV generado con el formato oficial de Interbank antes de cargarlo en banca
          empresas.
        </LbAlert>
      ) : null}

      {permitePagar && itemsPagables.length > 0 ? (
        <section className="lb-abn-bulk-bar" aria-label="Confirmación de pagos en bloque">
          <div className="lb-abn-bulk-controls">
            <div className="lb-abn-compact-field">
              <LbField id="corrida-fecha-pagada" label="Fecha de pago efectivo">
                <input
                  id="corrida-fecha-pagada"
                  type="date"
                  className="lb-field-control"
                  value={fechaPagada}
                  onChange={(evento) => setFechaPagada(evento.target.value)}
                />
              </LbField>
            </div>
            <LbButton variant="secondary" size="sm" onClick={alternarSeleccionarTodos}>
              {todosPagablesSeleccionados ? "Limpiar selección" : "Seleccionar pendientes"}
            </LbButton>
          </div>
          <div className="lb-abn-actions">
            <LbButton
              variant="primary"
              size="sm"
              disabled={procesando || seleccionados.length === 0}
              onClick={() => manejarMarcarPagadosBloque(seleccionados)}
            >
              {`Marcar seleccionados pagados (${seleccionados.length})`}
            </LbButton>
            <LbButton
              variant="accent"
              size="sm"
              disabled={procesando}
              onClick={() => manejarMarcarPagadosBloque(itemsPagables.map((i) => i.id))}
            >
              {`Marcar todos pagados (${itemsPagables.length})`}
            </LbButton>
          </div>
        </section>
      ) : null}

      <LbTable
        className="lb-abn-table"
        title="Detalle por partícipe"
        meta={`${corrida.cantidadItems} ${corrida.cantidadItems === 1 ? "registro" : "registros"} · ${corrida.moneda}`}
        caption="Detalle de abonos, retención IR, neto a pagar y cuenta destino"
        footer="Montos expresados en la moneda del fondo. Nunca se mezclan PEN y USD en una misma corrida ni archivo."
      >
        <LbTableHead>
          <LbTableRow>
            {permitePagar ? (
              <LbTableHeaderCell align="center">
                <span className="lb-sr-only">Seleccionar</span>
              </LbTableHeaderCell>
            ) : null}
            <LbTableHeaderCell>Partícipe</LbTableHeaderCell>
            <LbTableHeaderCell align="right">Aporte</LbTableHeaderCell>
            <LbTableHeaderCell align="right">Bruto</LbTableHeaderCell>
            <LbTableHeaderCell align="right">IR</LbTableHeaderCell>
            <LbTableHeaderCell align="right">Neto</LbTableHeaderCell>
            <LbTableHeaderCell>Cuenta</LbTableHeaderCell>
            <LbTableHeaderCell>Estado</LbTableHeaderCell>
            <LbTableHeaderCell align="right">Acciones</LbTableHeaderCell>
          </LbTableRow>
        </LbTableHead>
        <LbTableBody>
          {corrida.items.map((item) => {
            const pagable =
              permitePagar && (item.estado === "ENVIADO_BANCO" || item.estado === "MANUAL");
            const cuentaInvalida =
              item.estado === "PENDIENTE" &&
              (!item.cuentaDestinoEnmascarada ||
                !item.monedaCuentaDestino ||
                item.monedaCuentaDestino !== corrida.moneda);

            return (
              <LbTableRow key={item.id}>
                {permitePagar ? (
                  <LbTableCell align="center">
                    {pagable ? (
                      <input
                        type="checkbox"
                        className="lb-abn-checkbox"
                        aria-label={`Seleccionar abono de ${item.participeNombre}`}
                        checked={seleccionados.includes(item.id)}
                        onChange={() => alternarSeleccion(item.id)}
                      />
                    ) : (
                      "—"
                    )}
                  </LbTableCell>
                ) : null}
                <LbTableCell className="lb-abn-participe-cell">
                  <strong>{item.participeNombre}</strong>
                  <span className="lb-bo-cell-sub">{item.participeDocumento}</span>
                </LbTableCell>
                <LbTableCell align="right">{formatearMonto(item.aporte, item.moneda)}</LbTableCell>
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
                  {item.cuentaDestinoEnmascarada ? (
                    <span>
                      {item.cuentaDestinoEnmascarada}
                      <span className="lb-bo-cell-sub">
                        {item.monedaCuentaDestino}
                        {item.tipoCuentaDestino
                          ? ` · ${ETIQUETA_TIPO_CUENTA[item.tipoCuentaDestino]}`
                          : ""}
                        {item.monedaCuentaDestino && item.monedaCuentaDestino !== corrida.moneda
                          ? " · moneda distinta"
                          : ""}
                      </span>
                    </span>
                  ) : (
                    <span className="lb-abn-missing-text">Sin cuenta</span>
                  )}
                </LbTableCell>
                <LbTableCell className="lb-abn-status-cell">
                  <LbBadge variant={VARIANTE_ITEM[item.estado]}>
                    {ETIQUETA_ESTADO_ITEM_CORRIDA[item.estado]}
                  </LbBadge>
                  {item.motivoManual ? (
                    <span className="lb-bo-cell-sub lb-abn-wrap-text">{item.motivoManual}</span>
                  ) : null}
                  {item.fechaPagada ? (
                    <span className="lb-bo-cell-sub">
                      {`Pagado el ${formatearFechaCorta(item.fechaPagada)}`}
                    </span>
                  ) : null}
                </LbTableCell>
                <LbTableCell align="right">
                  <div className="lb-abn-row-actions">
                    {estaPorAprobar && item.estado === "PENDIENTE" ? (
                      <LbButton
                        variant={cuentaInvalida ? "accent" : "ghost"}
                        size="sm"
                        disabled={procesando}
                        onClick={() =>
                          setParticipeEditando({
                            id: item.participeId,
                            nombre: item.participeNombre,
                            documentoEnmascarado: item.participeDocumento,
                            bancoAbono: item.bancoDestino,
                            tipoCuentaAbono: item.tipoCuentaDestino,
                            monedaCuentaAbono: item.monedaCuentaDestino,
                            cuentaEnmascarada: item.cuentaDestinoEnmascarada,
                          })
                        }
                      >
                        {item.cuentaDestinoEnmascarada ? "Editar cuenta" : "Registrar cuenta"}
                      </LbButton>
                    ) : null}

                    {item.estado === "PENDIENTE" ||
                    (item.estado === "ENVIADO_BANCO" && permitePagar) ? (
                      <LbButton
                        variant="secondary"
                        size="sm"
                        disabled={procesando}
                        onClick={() => {
                          setItemParaManual(item);
                          setMotivoManual("");
                        }}
                      >
                        Pasar a manual
                      </LbButton>
                    ) : null}

                    {estaPorAprobar && item.estado === "MANUAL" ? (
                      <LbButton
                        variant="ghost"
                        size="sm"
                        disabled={procesando}
                        onClick={() => manejarRestaurarABanco(item)}
                      >
                        Volver a archivo
                      </LbButton>
                    ) : null}

                    {pagable ? (
                      <LbButton
                        variant="primary"
                        size="sm"
                        disabled={procesando}
                        onClick={() => manejarMarcarPagadoUno(item)}
                      >
                        Marcar pagado
                      </LbButton>
                    ) : null}
                  </div>
                </LbTableCell>
              </LbTableRow>
            );
          })}
        </LbTableBody>
      </LbTable>

      <section className="lb-bo-card" aria-label="Totales de la corrida">
        <div className="lb-abn-totals-grid">
          <div className="lb-abn-total-box">
            <span className="lb-abn-total-label">Total bruto</span>
            <span className="lb-abn-total-value">
              {formatearMonto(corrida.totalBruto, corrida.moneda)}
            </span>
          </div>
          <div className="lb-abn-total-box">
            <span className="lb-abn-total-label">
              {`Retención IR (${formatearPorcentaje(corrida.tasaRetencionIr)})`}
            </span>
            <span className="lb-abn-total-value">
              {formatearMonto(corrida.totalRetencionIr, corrida.moneda)}
            </span>
          </div>
          <div className="lb-abn-total-box">
            <span className="lb-abn-total-label">Neto archivo bancario</span>
            <span className="lb-abn-total-value">
              {formatearMonto(subtotalBanco, corrida.moneda)}
            </span>
          </div>
          <div className="lb-abn-total-box">
            <span className="lb-abn-total-label">Neto pago manual</span>
            <span className="lb-abn-total-value">
              {formatearMonto(subtotalManual, corrida.moneda)}
            </span>
          </div>
          <div className="lb-abn-total-box">
            <span className="lb-abn-total-label">Neto total corrida</span>
            <span className="lb-abn-total-value">
              {formatearMonto(corrida.totalNeto, corrida.moneda)}
            </span>
          </div>
        </div>
        {corrida.archivoHashSha256 ? (
          <p className="lb-abn-file-meta">
            {`SHA-256 del archivo generado: ${corrida.archivoHashSha256}`}
          </p>
        ) : null}
      </section>

      {itemParaManual ? (
        <div
          className="lb-abn-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-manual-titulo"
        >
          <div className="lb-abn-modal">
            <div className="lb-abn-modal-header">
              <div>
                <h2 id="modal-manual-titulo" className="lb-abn-modal-title">
                  Pasar abono a pago manual
                </h2>
                <p className="lb-abn-modal-sub">
                  {`${itemParaManual.participeNombre} · ${formatearMonto(itemParaManual.netoAPagar, itemParaManual.moneda)}`}
                </p>
              </div>
              <LbButton
                variant="ghost"
                size="sm"
                onClick={() => setItemParaManual(null)}
                disabled={procesando}
              >
                Cerrar
              </LbButton>
            </div>
            <form className="lb-abn-modal-form" onSubmit={manejarPasarAManual}>
              <LbField
                id="motivo-manual-input"
                label="Motivo del pago manual"
                required
                hint="Quedará registrado en auditoría junto con tu usuario y fecha."
              >
                <textarea
                  id="motivo-manual-input"
                  className="lb-field-control"
                  value={motivoManual}
                  onChange={(evento) => setMotivoManual(evento.target.value)}
                  placeholder="Ej. Cuenta en actualización; tesorería emitirá abono directo."
                  minLength={3}
                  maxLength={300}
                  required
                />
              </LbField>
              <div className="lb-abn-modal-footer">
                <LbButton
                  variant="secondary"
                  onClick={() => setItemParaManual(null)}
                  disabled={procesando}
                >
                  Cancelar
                </LbButton>
                <LbButton type="submit" variant="primary" disabled={procesando}>
                  {procesando ? "Guardando..." : "Confirmar pago manual"}
                </LbButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {mostrarModalAnular ? (
        <div
          className="lb-abn-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-anular-titulo"
        >
          <div className="lb-abn-modal">
            <div className="lb-abn-modal-header">
              <div>
                <h2 id="modal-anular-titulo" className="lb-abn-modal-title">
                  Anular corrida por aprobar
                </h2>
                <p className="lb-abn-modal-sub">
                  Los abonos volverán a estar disponibles para preparar una nueva corrida.
                </p>
              </div>
              <LbButton
                variant="ghost"
                size="sm"
                onClick={() => setMostrarModalAnular(false)}
                disabled={procesando}
              >
                Cerrar
              </LbButton>
            </div>
            <form className="lb-abn-modal-form" onSubmit={manejarAnularCorrida}>
              <LbField id="motivo-anular-input" label="Motivo de anulación" required>
                <textarea
                  id="motivo-anular-input"
                  className="lb-field-control"
                  value={motivoAnulacion}
                  onChange={(evento) => setMotivoAnulacion(evento.target.value)}
                  placeholder="Ej. Ajuste de tasa de retención IR antes de aprobar."
                  minLength={3}
                  maxLength={300}
                  required
                />
              </LbField>
              <div className="lb-abn-modal-footer">
                <LbButton
                  variant="secondary"
                  onClick={() => setMostrarModalAnular(false)}
                  disabled={procesando}
                >
                  Cancelar
                </LbButton>
                <LbButton type="submit" variant="primary" disabled={procesando}>
                  {procesando ? "Anulando..." : "Confirmar anulación"}
                </LbButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {participeEditando ? (
        <ModalCuentaParticipe
          participe={participeEditando}
          monedaSugerida={corrida.moneda}
          onCerrar={() => setParticipeEditando(null)}
          onGuardado={manejarCuentaActualizada}
        />
      ) : null}
    </div>
  );
}
