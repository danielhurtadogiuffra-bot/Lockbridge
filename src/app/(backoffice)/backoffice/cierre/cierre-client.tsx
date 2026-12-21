"use client";

import { type FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ETIQUETA_MONEDA,
  SIMBOLO_MONEDA,
  formatearDecimal,
  formatearFechaCorta,
  formatearMesCorto,
  formatearMonto,
  formatearPorcentaje,
} from "@/components/backoffice";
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
import type {
  CierreMensualVista,
  DatosInicialesCierreVista,
  EstadoCierreMensualCodigo,
  FlujoMensualVista,
  FondoResumenCierre,
} from "@/lib/cierre/types";
import { FlujoRealProyectadoChart } from "./FlujoRealProyectadoChart";
import "./cierre.css";

const ETIQUETA_ESTADO: Record<EstadoCierreMensualCodigo, string> = {
  BORRADOR: "Borrador",
  APROBADO: "Aprobado",
  AJUSTE: "Ajuste",
};

const VARIANTE_ESTADO: Record<EstadoCierreMensualCodigo, LbBadgeVariant> = {
  BORRADOR: "warning",
  APROBADO: "success",
  AJUSTE: "info",
};

const PATRON_DECIMAL = /^[+-]?\d+(?:\.\d+)?$/;

function dividirDecimalExacto(numeradorStr: string, denominadorStr: string): string | null {
  const numLimpio = numeradorStr.trim().replace(/\s+/g, "").replace(/,/g, "");
  const denLimpio = denominadorStr.trim().replace(/\s+/g, "").replace(/,/g, "");
  if (!PATRON_DECIMAL.test(numLimpio) || !PATRON_DECIMAL.test(denLimpio)) {
    return null;
  }
  if (numLimpio.startsWith("-") || denLimpio.startsWith("-")) {
    return null;
  }

  const [nEnt = "0", nFrac = ""] = numLimpio.replace(/^\+/, "").split(".");
  const [dEnt = "0", dFrac = ""] = denLimpio.replace(/^\+/, "").split(".");
  if (nFrac.length > 2 || dFrac.length > 8) {
    return null;
  }

  const numEscala = BigInt(nEnt) * 100n + BigInt(nFrac.padEnd(2, "0"));
  const denEscala = BigInt(dEnt) * 100_000_000n + BigInt(dFrac.padEnd(8, "0"));
  if (denEscala <= 0n) {
    return null;
  }

  // valorCuota = (numEscala / 10^2) / (denEscala / 10^8) = numEscala * 10^6 / denEscala
  // Escalado a 8 decimales: numEscala * 10^14 / denEscala
  const escalado = numEscala * 100_000_000_000_000n;
  const cociente = escalado / denEscala;
  const resto = escalado % denEscala;
  const redondeado = resto * 2n >= denEscala ? cociente + 1n : cociente;

  const entero = redondeado / 100_000_000n;
  const fraccion = String(redondeado % 100_000_000n).padStart(8, "0");
  return `${entero.toString()}.${fraccion}`;
}

export interface CierreMensualClientProps {
  fondos: readonly FondoResumenCierre[];
  datos: DatosInicialesCierreVista;
}

export function CierreMensualClient({ fondos, datos }: CierreMensualClientProps) {
  const router = useRouter();
  const { fondo, mesSeleccionado } = datos;
  const simbolo = SIMBOLO_MONEDA[fondo.moneda];

  const [cierresVigentes, setCierresVigentes] = useState<CierreMensualVista[]>(
    datos.cierresVigentes,
  );
  const [historialCierres, setHistorialCierres] = useState<CierreMensualVista[]>(
    datos.historialCierres,
  );
  const [flujos, setFlujos] = useState<FlujoMensualVista[]>(datos.flujos);

  const cierreVigenteMes = useMemo(
    () => cierresVigentes.find((c) => c.mes === mesSeleccionado) ?? null,
    [cierresVigentes, mesSeleccionado],
  );
  const flujoMes = useMemo(
    () => flujos.find((f) => f.mes === mesSeleccionado) ?? null,
    [flujos, mesSeleccionado],
  );

  // Estado del formulario de borrador
  const [patrimonioInput, setPatrimonioInput] = useState(
    cierreVigenteMes?.patrimonioNeto ?? datos.patrimonioSugerido,
  );
  const [cuotasInput, setCuotasInput] = useState(
    cierreVigenteMes?.numeroCuotas ?? datos.cuotasSuscritasActuales,
  );
  const [observacionesInput, setObservacionesInput] = useState(
    cierreVigenteMes?.observaciones ?? "",
  );

  // Estado de confirmación para aprobar borrador
  const [confirmandoAprobacion, setConfirmandoAprobacion] = useState(false);

  // Estado del formulario de ajuste auditado
  const [mostrarFormAjuste, setMostrarFormAjuste] = useState(false);
  const [ajustePatrimonio, setAjustePatrimonio] = useState(cierreVigenteMes?.patrimonioNeto ?? "");
  const [ajusteCuotas, setAjusteCuotas] = useState(cierreVigenteMes?.numeroCuotas ?? "");
  const [ajusteMotivo, setAjusteMotivo] = useState("");
  const [ajusteObservaciones, setAjusteObservaciones] = useState("");

  // Estado del formulario de flujo mensual
  const [flujoProyectadoInput, setFlujoProyectadoInput] = useState(flujoMes?.flujoProyectado ?? "");
  const [flujoRealInput, setFlujoRealInput] = useState(flujoMes?.flujoReal ?? "");
  const [flujoComentarioInput, setFlujoComentarioInput] = useState(flujoMes?.comentario ?? "");

  // Estados de carga y retroalimentación
  const [cargando, setCargando] = useState<string | null>(null);
  const [errorCierre, setErrorCierre] = useState<string | null>(null);
  const [exitoCierre, setExitoCierre] = useState<string | null>(null);
  const [errorFlujo, setErrorFlujo] = useState<string | null>(null);
  const [exitoFlujo, setExitoFlujo] = useState<string | null>(null);
  const [enlaceOneSheet, setEnlaceOneSheet] = useState<string | null>(
    cierreVigenteMes?.oneSheetReporteId
      ? `/backoffice/one-sheet?fondoId=${encodeURIComponent(fondo.id)}&mes=${encodeURIComponent(mesSeleccionado)}`
      : null,
  );

  const valorCuotaPreview = useMemo(
    () => dividirDecimalExacto(patrimonioInput, cuotasInput),
    [patrimonioInput, cuotasInput],
  );
  const valorCuotaAjustePreview = useMemo(
    () => dividirDecimalExacto(ajustePatrimonio, ajusteCuotas),
    [ajustePatrimonio, ajusteCuotas],
  );

  const esCierreDefinitivo =
    cierreVigenteMes !== null &&
    (cierreVigenteMes.estado === "APROBADO" || cierreVigenteMes.estado === "AJUSTE");

  const historialDelMes = useMemo(
    () => historialCierres.filter((c) => c.mes === mesSeleccionado),
    [historialCierres, mesSeleccionado],
  );

  function navegar(nuevoFondoId: string, nuevoMes: string) {
    const params = new URLSearchParams({
      fondoId: nuevoFondoId,
      mes: nuevoMes,
    });
    router.push(`/backoffice/cierre?${params.toString()}`);
  }

  function aplicarCierreEnEstado(cierreActualizado: CierreMensualVista) {
    setHistorialCierres((prev) => {
      const sinPrev = prev.filter((c) => c.id !== cierreActualizado.id);
      return [cierreActualizado, ...sinPrev].sort((a, b) => {
        const diffMes = b.mes.localeCompare(a.mes);
        return diffMes !== 0 ? diffMes : b.version - a.version;
      });
    });

    setCierresVigentes((prev) => {
      const sinMes = prev.filter((c) => c.mes !== cierreActualizado.mes);
      return [cierreActualizado, ...sinMes].sort((a, b) => b.mes.localeCompare(a.mes));
    });
  }

  async function manejarGuardarBorrador(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorCierre(null);
    setExitoCierre(null);
    setCargando("borrador");
    try {
      const res = await fetch("/backoffice/cierre/api/borrador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoId: fondo.id,
          mes: mesSeleccionado,
          moneda: fondo.moneda,
          patrimonioNeto: patrimonioInput,
          numeroCuotas: cuotasInput,
          observaciones: observacionesInput,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        cierre?: CierreMensualVista;
      };
      if (!res.ok || !json.ok || !json.cierre) {
        setErrorCierre(json.error ?? "No se pudo guardar el borrador del cierre.");
        return;
      }
      aplicarCierreEnEstado(json.cierre);
      setExitoCierre(
        `Borrador de ${formatearMesCorto(json.cierre.mes)} guardado con valor cuota ${formatearDecimal(json.cierre.valorCuota, 4)}.`,
      );
      router.refresh();
    } catch {
      setErrorCierre("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(null);
    }
  }

  async function manejarAprobarCierre() {
    if (!cierreVigenteMes || cierreVigenteMes.estado !== "BORRADOR") {
      return;
    }
    setErrorCierre(null);
    setExitoCierre(null);
    setCargando("aprobar");
    try {
      const res = await fetch("/backoffice/cierre/api/aprobar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cierreId: cierreVigenteMes.id }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        cierre?: CierreMensualVista;
      };
      if (!res.ok || !json.ok || !json.cierre) {
        setErrorCierre(json.error ?? "No se pudo aprobar el cierre.");
        return;
      }
      setConfirmandoAprobacion(false);
      aplicarCierreEnEstado(json.cierre);
      setAjustePatrimonio(json.cierre.patrimonioNeto);
      setAjusteCuotas(json.cierre.numeroCuotas);
      setExitoCierre(
        `Cierre de ${formatearMesCorto(json.cierre.mes)} aprobado. Este registro quedó bloqueado para edición.`,
      );
      router.refresh();
    } catch {
      setErrorCierre("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(null);
    }
  }

  async function manejarRegistrarAjuste(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cierreVigenteMes || !esCierreDefinitivo) {
      return;
    }
    setErrorCierre(null);
    setExitoCierre(null);
    setCargando("ajuste");
    try {
      const res = await fetch("/backoffice/cierre/api/ajuste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cierreOrigenId: cierreVigenteMes.id,
          moneda: fondo.moneda,
          patrimonioNeto: ajustePatrimonio,
          numeroCuotas: ajusteCuotas,
          motivoAjuste: ajusteMotivo,
          observaciones: ajusteObservaciones,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        cierre?: CierreMensualVista;
      };
      if (!res.ok || !json.ok || !json.cierre) {
        setErrorCierre(json.error ?? "No se pudo registrar el ajuste auditado.");
        return;
      }
      aplicarCierreEnEstado(json.cierre);
      setMostrarFormAjuste(false);
      setAjusteMotivo("");
      setAjusteObservaciones("");
      setAjustePatrimonio(json.cierre.patrimonioNeto);
      setAjusteCuotas(json.cierre.numeroCuotas);
      setExitoCierre(
        `Ajuste v${json.cierre.version} registrado para ${formatearMesCorto(json.cierre.mes)}. El cierre aprobado original se conservó intacto.`,
      );
      router.refresh();
    } catch {
      setErrorCierre("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(null);
    }
  }

  async function manejarGenerarOneSheet() {
    if (!cierreVigenteMes) {
      return;
    }
    setErrorCierre(null);
    setExitoCierre(null);
    setCargando("onesheet");
    try {
      const res = await fetch("/backoffice/cierre/api/one-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cierreId: cierreVigenteMes.id }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        cierre?: CierreMensualVista;
        enlaceOneSheet?: string;
      };
      if (!res.ok || !json.ok || !json.cierre || !json.enlaceOneSheet) {
        setErrorCierre(json.error ?? "No se pudo generar el borrador del One Sheet.");
        return;
      }
      aplicarCierreEnEstado(json.cierre);
      setEnlaceOneSheet(json.enlaceOneSheet);
      setExitoCierre(
        `One Sheet de ${formatearMesCorto(json.cierre.mes)} generado en borrador con los datos del cierre. Queda en revisión antes de publicarse.`,
      );
      router.refresh();
    } catch {
      setErrorCierre("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(null);
    }
  }

  async function manejarGuardarFlujo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFlujo(null);
    setExitoFlujo(null);
    setCargando("flujo");
    try {
      const res = await fetch("/backoffice/cierre/api/flujo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoId: fondo.id,
          mes: mesSeleccionado,
          moneda: fondo.moneda,
          flujoProyectado: flujoProyectadoInput,
          flujoReal: flujoRealInput,
          comentario: flujoComentarioInput,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        flujo?: FlujoMensualVista;
      };
      if (!res.ok || !json.ok || !json.flujo) {
        setErrorFlujo(json.error ?? "No se pudo guardar el flujo mensual.");
        return;
      }
      const nuevoFlujo = json.flujo;
      setFlujos((prev) =>
        [...prev.filter((f) => f.mes !== nuevoFlujo.mes), nuevoFlujo].sort((a, b) =>
          a.mes.localeCompare(b.mes),
        ),
      );
      setExitoFlujo(`Flujo neto de ${formatearMesCorto(nuevoFlujo.mes)} guardado y auditado.`);
      router.refresh();
    } catch {
      setErrorFlujo("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(null);
    }
  }

  function renderVariacion(valor: string | null) {
    if (valor === null) {
      return <span className="lb-ci-var-flat">—</span>;
    }
    const esNegativo = valor.startsWith("-");
    const esCero = /^[-+]?0+(?:\.0+)?$/.test(valor);
    const clase = esCero ? "lb-ci-var-flat" : esNegativo ? "lb-ci-var-neg" : "lb-ci-var-pos";
    return (
      <span className={clase}>
        {formatearPorcentaje(valor, { decimales: 2, mostrarSigno: true })}
      </span>
    );
  }

  const ultimoValorCuotaTexto = cierreVigenteMes
    ? formatearDecimal(cierreVigenteMes.valorCuota, 4)
    : datos.valorCuotaSugerido
      ? formatearDecimal(datos.valorCuotaSugerido, 4)
      : "—";

  return (
    <div className="lb-bo-stack">
      <LbSectionHeader
        eyebrow="Backoffice · Cierre mensual"
        title="Cierre mensual"
        description={`${fondo.nombre} · ${ETIQUETA_MONEDA[fondo.moneda]} · periodo ${formatearMesCorto(mesSeleccionado)}`}
        actions={
          <LbButton
            href={`/backoffice/one-sheet?fondoId=${encodeURIComponent(fondo.id)}&mes=${encodeURIComponent(mesSeleccionado)}`}
            variant="secondary"
            size="sm"
          >
            Ir a One Sheet
          </LbButton>
        }
      />

      <section className="lb-ci-toolbar" aria-label="Filtros de fondo y mes">
        <div className="lb-ci-filters">
          <LbField id="cierre-fondo-select" label="Fondo" className="lb-ci-filter-fund">
            <select
              id="cierre-fondo-select"
              value={fondo.id}
              onChange={(e) => navegar(e.target.value, mesSeleccionado)}
            >
              {fondos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre} ({item.codigo} · {item.moneda})
                </option>
              ))}
            </select>
          </LbField>

          <LbField id="cierre-mes-input" label="Mes de cierre" className="lb-ci-filter-month">
            <input
              id="cierre-mes-input"
              type="month"
              value={mesSeleccionado}
              onChange={(e) => {
                if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) {
                  navegar(fondo.id, e.target.value);
                }
              }}
            />
          </LbField>
        </div>

        <div className="lb-ci-toolbar-meta">
          <LbBadge
            variant={cierreVigenteMes ? VARIANTE_ESTADO[cierreVigenteMes.estado] : "neutral"}
          >
            {cierreVigenteMes
              ? `${ETIQUETA_ESTADO[cierreVigenteMes.estado]} · v${cierreVigenteMes.version}`
              : "Sin cierre registrado"}
          </LbBadge>
          <span>Moneda del fondo: {fondo.moneda}</span>
        </div>
      </section>

      <section className="lb-bo-kpi-grid" aria-label="Indicadores del cierre mensual">
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Valor cuota del mes</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">{ultimoValorCuotaTexto}</span>
          <span className="lb-bo-kpi-meta">
            {cierreVigenteMes
              ? `Exacto: ${cierreVigenteMes.valorCuota}`
              : datos.fechaReferenciaSugerida
                ? `Referencia del ${formatearFechaCorta(datos.fechaReferenciaSugerida)}`
                : "Patrimonio neto ÷ número de cuotas"}
          </span>
        </div>
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Variación mensual</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
            {cierreVigenteMes ? renderVariacion(cierreVigenteMes.variacionMensualPorcentaje) : "—"}
          </span>
          <span className="lb-bo-kpi-meta">
            {cierreVigenteMes?.valorCuotaAnterior
              ? `Anterior: ${formatearDecimal(cierreVigenteMes.valorCuotaAnterior, 4)}`
              : "Respecto al cierre vigente anterior"}
          </span>
        </div>
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Patrimonio neto ({fondo.moneda})</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
            {cierreVigenteMes
              ? formatearMonto(cierreVigenteMes.patrimonioNeto, fondo.moneda)
              : formatearMonto(datos.patrimonioSugerido, fondo.moneda)}
          </span>
          <span className="lb-bo-kpi-meta">
            {cierreVigenteMes ? "Registrado en el cierre" : "Estimado según cuotas vigentes"}
          </span>
        </div>
        <div className="lb-bo-kpi-card">
          <span className="lb-bo-kpi-label">Número de cuotas</span>
          <span className="lb-bo-kpi-value lb-bo-kpi-value--sans">
            {cierreVigenteMes
              ? formatearDecimal(cierreVigenteMes.numeroCuotas, 4)
              : formatearDecimal(datos.cuotasSuscritasActuales, 4)}
          </span>
          <span className="lb-bo-kpi-meta">
            {cierreVigenteMes ? "Cuotas al cierre" : "Suscripciones registradas"}
          </span>
        </div>
      </section>

      <div className="lb-ci-main-grid">
        {/* Panel de gestión del cierre del mes */}
        <section className="lb-ci-card" aria-labelledby="titulo-gestion-cierre">
          <div className="lb-ci-card-header">
            <div className="lb-ci-card-heading">
              <h2 id="titulo-gestion-cierre" className="lb-ci-card-title">
                Gestión del cierre · {formatearMesCorto(mesSeleccionado)}
              </h2>
              <p className="lb-ci-card-subtitle">
                Patrimonio neto ÷ número de cuotas. Se calcula al cierre de cada mes.
              </p>
            </div>
            {cierreVigenteMes ? (
              <LbBadge variant={VARIANTE_ESTADO[cierreVigenteMes.estado]}>
                {ETIQUETA_ESTADO[cierreVigenteMes.estado]} · v{cierreVigenteMes.version}
              </LbBadge>
            ) : null}
          </div>

          {errorCierre ? (
            <LbAlert variant="danger" title="No se pudo completar la acción">
              {errorCierre}
            </LbAlert>
          ) : null}

          {exitoCierre ? (
            <LbAlert variant="success" title="Actualización registrada">
              {exitoCierre}{" "}
              {enlaceOneSheet ? (
                <Link href={enlaceOneSheet} className="lb-ci-inline-link">
                  Abrir One Sheet del mes →
                </Link>
              ) : null}
            </LbAlert>
          ) : null}

          {esCierreDefinitivo && cierreVigenteMes ? (
            <>
              <LbAlert variant="info" title="Cierre aprobado e inmutable">
                Este cierre no se edita ni se sobreescribe. Si necesitas corregir cifras, registra
                un ajuste auditado con el motivo obligatorio; el registro aprobado original se
                conserva intacto.
              </LbAlert>

              <div className="lb-ci-readonly-grid">
                <div className="lb-ci-readonly-item">
                  <span className="lb-ci-readonly-label">Patrimonio neto</span>
                  <span className="lb-ci-readonly-value">
                    {formatearMonto(cierreVigenteMes.patrimonioNeto, fondo.moneda)}
                  </span>
                </div>
                <div className="lb-ci-readonly-item">
                  <span className="lb-ci-readonly-label">Número de cuotas</span>
                  <span className="lb-ci-readonly-value">
                    {formatearDecimal(cierreVigenteMes.numeroCuotas, 8)}
                  </span>
                </div>
                <div className="lb-ci-readonly-item">
                  <span className="lb-ci-readonly-label">Valor cuota vigente</span>
                  <span className="lb-ci-readonly-value">{cierreVigenteMes.valorCuota}</span>
                </div>
                <div className="lb-ci-readonly-item">
                  <span className="lb-ci-readonly-label">Aprobado por</span>
                  <span className="lb-ci-readonly-value">
                    {cierreVigenteMes.aprobadoPorCorreo ?? "—"}
                  </span>
                  {cierreVigenteMes.aprobadoEn ? (
                    <span className="lb-ci-cell-sub">
                      {formatearFechaCorta(cierreVigenteMes.aprobadoEn)}
                    </span>
                  ) : null}
                </div>
              </div>

              {cierreVigenteMes.motivoAjuste ? (
                <p className="lb-ci-audit-note">
                  <strong>Motivo del último ajuste:</strong> {cierreVigenteMes.motivoAjuste}
                </p>
              ) : null}
              {cierreVigenteMes.observaciones ? (
                <p className="lb-ci-audit-note">
                  <strong>Observaciones:</strong> {cierreVigenteMes.observaciones}
                </p>
              ) : null}

              <div className="lb-ci-actions">
                <LbButton
                  variant="accent"
                  disabled={cargando !== null}
                  onClick={manejarGenerarOneSheet}
                >
                  {cargando === "onesheet" ? "Generando..." : "Generar One Sheet del mes"}
                </LbButton>
                <LbButton
                  variant="secondary"
                  disabled={cargando !== null}
                  onClick={() => {
                    setAjustePatrimonio(cierreVigenteMes.patrimonioNeto);
                    setAjusteCuotas(cierreVigenteMes.numeroCuotas);
                    setMostrarFormAjuste((prev) => !prev);
                  }}
                >
                  {mostrarFormAjuste ? "Cancelar ajuste" : "Registrar ajuste"}
                </LbButton>
                {enlaceOneSheet ? (
                  <LbButton href={enlaceOneSheet} variant="ghost" size="sm">
                    Ver One Sheet →
                  </LbButton>
                ) : null}
              </div>

              {mostrarFormAjuste ? (
                <form className="lb-ci-ajuste-panel" onSubmit={manejarRegistrarAjuste}>
                  <h3 className="lb-ci-card-title">Nuevo ajuste auditado</h3>
                  <div className="lb-ci-form-grid">
                    <LbField
                      id="ajuste-patrimonio"
                      label={`Patrimonio neto corregido (${simbolo})`}
                      required
                      value={ajustePatrimonio}
                      onChange={(e) => setAjustePatrimonio(e.target.value)}
                      inputMode="decimal"
                    />
                    <LbField
                      id="ajuste-cuotas"
                      label="Número de cuotas corregido"
                      required
                      value={ajusteCuotas}
                      onChange={(e) => setAjusteCuotas(e.target.value)}
                      inputMode="decimal"
                    />
                    <div className="lb-ci-preview-box lb-ci-form-span">
                      <div>
                        <span className="lb-ci-preview-label">Valor cuota del ajuste</span>
                        <p className="lb-ci-audit-note">
                          Se creará la versión v{cierreVigenteMes.version + 1} conservando v
                          {cierreVigenteMes.version} intacta.
                        </p>
                      </div>
                      <span className="lb-ci-preview-value">{valorCuotaAjustePreview ?? "—"}</span>
                    </div>
                    <LbField
                      id="ajuste-motivo"
                      label="Motivo del ajuste"
                      required
                      hint="Mínimo 10 caracteres. Queda registrado en el historial de auditoría."
                      className="lb-ci-form-span"
                    >
                      <textarea
                        id="ajuste-motivo"
                        required
                        minLength={10}
                        maxLength={1000}
                        value={ajusteMotivo}
                        onChange={(e) => setAjusteMotivo(e.target.value)}
                        placeholder="Describe el hallazgo o documento que origina el ajuste."
                      />
                    </LbField>
                    <LbField
                      id="ajuste-observaciones"
                      label="Observaciones adicionales"
                      className="lb-ci-form-span"
                    >
                      <textarea
                        id="ajuste-observaciones"
                        maxLength={1500}
                        value={ajusteObservaciones}
                        onChange={(e) => setAjusteObservaciones(e.target.value)}
                        placeholder="Detalle complementario opcional."
                      />
                    </LbField>
                  </div>
                  <div className="lb-ci-actions">
                    <LbButton type="submit" variant="primary" disabled={cargando !== null}>
                      {cargando === "ajuste"
                        ? "Registrando ajuste..."
                        : "Confirmar ajuste auditado"}
                    </LbButton>
                    <LbButton
                      variant="ghost"
                      disabled={cargando !== null}
                      onClick={() => setMostrarFormAjuste(false)}
                    >
                      Cerrar
                    </LbButton>
                  </div>
                </form>
              ) : null}
            </>
          ) : (
            <form onSubmit={manejarGuardarBorrador} className="lb-bo-stack">
              <div className="lb-ci-form-grid">
                <LbField
                  id="cierre-patrimonio"
                  label={`Patrimonio neto (${simbolo})`}
                  required
                  hint="Hasta 2 decimales, usa punto como separador."
                  value={patrimonioInput}
                  onChange={(e) => setPatrimonioInput(e.target.value)}
                  inputMode="decimal"
                />
                <LbField
                  id="cierre-cuotas"
                  label="Número de cuotas"
                  required
                  hint="Debe ser mayor a cero. Hasta 8 decimales."
                  value={cuotasInput}
                  onChange={(e) => setCuotasInput(e.target.value)}
                  inputMode="decimal"
                />

                <div className="lb-ci-preview-box lb-ci-form-span">
                  <div>
                    <span className="lb-ci-preview-label">Valor cuota calculado</span>
                    <div className="lb-ci-preview-sub">Patrimonio neto ÷ número de cuotas</div>
                  </div>
                  <div className="lb-ci-cell-stack lb-ci-preview-right">
                    <span className="lb-ci-preview-value">
                      {valorCuotaPreview ? formatearDecimal(valorCuotaPreview, 4) : "—"}
                    </span>
                    {valorCuotaPreview ? (
                      <span className="lb-ci-cell-sub">Exacto: {valorCuotaPreview}</span>
                    ) : null}
                  </div>
                </div>

                <LbField
                  id="cierre-observaciones"
                  label="Observaciones del cierre"
                  className="lb-ci-form-span"
                >
                  <textarea
                    id="cierre-observaciones"
                    maxLength={1500}
                    value={observacionesInput}
                    onChange={(e) => setObservacionesInput(e.target.value)}
                    placeholder="Notas internas de sustento o corte del mes (opcional)."
                  />
                </LbField>
              </div>

              {confirmandoAprobacion && cierreVigenteMes ? (
                <div className="lb-ci-confirm-bar" role="alert">
                  <p className="lb-ci-confirm-text">
                    Al aprobar el cierre de {formatearMesCorto(mesSeleccionado)} con valor cuota{" "}
                    <strong>{cierreVigenteMes.valorCuota}</strong>, el registro quedará bloqueado.
                    Para corregirlo después deberás crear un ajuste auditado con motivo.
                  </p>
                  <div className="lb-ci-actions">
                    <LbButton
                      variant="primary"
                      size="sm"
                      disabled={cargando !== null}
                      onClick={manejarAprobarCierre}
                    >
                      {cargando === "aprobar" ? "Aprobando..." : "Confirmar aprobación"}
                    </LbButton>
                    <LbButton
                      variant="secondary"
                      size="sm"
                      disabled={cargando !== null}
                      onClick={() => setConfirmandoAprobacion(false)}
                    >
                      Cancelar
                    </LbButton>
                  </div>
                </div>
              ) : null}

              <div className="lb-ci-actions">
                <LbButton type="submit" variant="primary" disabled={cargando !== null}>
                  {cargando === "borrador" ? "Guardando..." : "Guardar borrador"}
                </LbButton>
                {cierreVigenteMes && cierreVigenteMes.estado === "BORRADOR" ? (
                  <>
                    <LbButton
                      variant="secondary"
                      disabled={cargando !== null}
                      onClick={() => setConfirmandoAprobacion(true)}
                    >
                      Aprobar cierre
                    </LbButton>
                    <LbButton
                      variant="accent"
                      disabled={cargando !== null}
                      onClick={manejarGenerarOneSheet}
                    >
                      {cargando === "onesheet" ? "Generando..." : "Generar One Sheet del mes"}
                    </LbButton>
                  </>
                ) : null}
              </div>

              {datos.valorCuotaSugerido && !cierreVigenteMes ? (
                <p className="lb-ci-audit-note">
                  Valores iniciales sugeridos con{" "}
                  {formatearDecimal(datos.cuotasSuscritasActuales, 4)} cuotas suscritas y el valor
                  cuota de referencia {formatearDecimal(datos.valorCuotaSugerido, 4)}
                  {datos.fechaReferenciaSugerida
                    ? ` (${formatearFechaCorta(datos.fechaReferenciaSugerida)})`
                    : ""}
                  .
                </p>
              ) : null}
            </form>
          )}
        </section>

        {/* Tarjeta "Valor cuota del fondo" fiel al mockup */}
        <div className="lb-bo-stack">
          <LbTable
            title="Valor cuota del fondo"
            meta={
              cierresVigentes.length > 0
                ? `${cierresVigentes.length} ${cierresVigentes.length === 1 ? "cierre" : "cierres"}`
                : "Sin cierres aprobados aún"
            }
            caption="Cierres mensuales vigentes del fondo con valor cuota, variación mensual y cuotas"
            footer="Patrimonio neto ÷ número de cuotas. Se calcula al cierre de cada mes. Las rentabilidades pasadas no garantizan resultados futuros."
          >
            <LbTableHead>
              <LbTableRow>
                <LbTableHeaderCell>Cierre</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Valor cuota</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Var. mes</LbTableHeaderCell>
                <LbTableHeaderCell align="right">Cuotas</LbTableHeaderCell>
                <LbTableHeaderCell>Estado</LbTableHeaderCell>
              </LbTableRow>
            </LbTableHead>
            <LbTableBody>
              {cierresVigentes.length === 0 ? (
                <LbTableRow>
                  <LbTableCell colSpan={5} muted wrap>
                    Aún no hay cierres registrados para este fondo. Guarda el primer borrador en el
                    formulario.
                  </LbTableCell>
                </LbTableRow>
              ) : (
                cierresVigentes.map((cierre) => {
                  const esMesActual = cierre.mes === mesSeleccionado;
                  return (
                    <LbTableRow
                      key={cierre.id}
                      className={esMesActual ? "lb-ci-row-selected" : undefined}
                    >
                      <LbTableCell>
                        <button
                          type="button"
                          className="lb-ci-table-action"
                          onClick={() => navegar(fondo.id, cierre.mes)}
                        >
                          {formatearMesCorto(cierre.mes)}
                        </button>
                      </LbTableCell>
                      <LbTableCell align="right" strong>
                        <span className="lb-ci-cell-stack">
                          <span>{formatearDecimal(cierre.valorCuota, 4)}</span>
                          <span className="lb-ci-cell-sub">v{cierre.version}</span>
                        </span>
                      </LbTableCell>
                      <LbTableCell align="right">
                        {renderVariacion(cierre.variacionMensualPorcentaje)}
                      </LbTableCell>
                      <LbTableCell align="right">
                        {formatearDecimal(cierre.numeroCuotas, 2)}
                      </LbTableCell>
                      <LbTableCell>
                        <LbBadge variant={VARIANTE_ESTADO[cierre.estado]}>
                          {ETIQUETA_ESTADO[cierre.estado]}
                        </LbBadge>
                      </LbTableCell>
                    </LbTableRow>
                  );
                })
              )}
            </LbTableBody>
          </LbTable>

          {historialDelMes.length > 1 ? (
            <LbTable
              title={`Historial de versiones · ${formatearMesCorto(mesSeleccionado)}`}
              meta={`${historialDelMes.length} registros`}
              caption="Detalle de versiones y ajustes auditados del mes seleccionado"
              footer="Los cierres aprobados nunca se modifican; cada corrección genera un nuevo registro de ajuste."
            >
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Versión</LbTableHeaderCell>
                  <LbTableHeaderCell>Estado</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Valor cuota</LbTableHeaderCell>
                  <LbTableHeaderCell>Motivo / autor</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {historialDelMes.map((registro) => (
                  <LbTableRow key={registro.id}>
                    <LbTableCell strong>v{registro.version}</LbTableCell>
                    <LbTableCell>
                      <LbBadge variant={VARIANTE_ESTADO[registro.estado]}>
                        {ETIQUETA_ESTADO[registro.estado]}
                      </LbBadge>
                    </LbTableCell>
                    <LbTableCell align="right">{registro.valorCuota}</LbTableCell>
                    <LbTableCell wrap>
                      <span className="lb-ci-cell-stack">
                        <span>
                          {registro.motivoAjuste ??
                            (registro.estado === "APROBADO"
                              ? "Cierre original aprobado"
                              : "Borrador inicial")}
                        </span>
                        <span className="lb-ci-cell-sub">
                          {registro.aprobadoPorCorreo ?? registro.creadoPorCorreo ?? "Sistema"} ·{" "}
                          {formatearFechaCorta(registro.aprobadoEn ?? registro.createdAt)}
                        </span>
                      </span>
                    </LbTableCell>
                  </LbTableRow>
                ))}
              </LbTableBody>
            </LbTable>
          ) : null}

          {cierresVigentes.length === 0 && datos.serieReferencia.length > 0 ? (
            <LbTable
              title="Serie de referencia (valores cuota registrados)"
              meta="Solo referencia"
              caption="Valores cuota históricos registrados previamente en la plataforma"
              footer="Estos valores sirven como referencia hasta aprobar los cierres mensuales."
            >
              <LbTableHead>
                <LbTableRow>
                  <LbTableHeaderCell>Fecha</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Valor cuota</LbTableHeaderCell>
                  <LbTableHeaderCell align="right">Var. mes</LbTableHeaderCell>
                </LbTableRow>
              </LbTableHead>
              <LbTableBody>
                {datos.serieReferencia.slice(0, 6).map((item) => (
                  <LbTableRow key={item.fechaIso}>
                    <LbTableCell>{formatearFechaCorta(item.fechaIso)}</LbTableCell>
                    <LbTableCell align="right" strong>
                      {formatearDecimal(item.valor, 4)}
                    </LbTableCell>
                    <LbTableCell align="right">
                      {renderVariacion(item.variacionPorcentaje)}
                    </LbTableCell>
                  </LbTableRow>
                ))}
              </LbTableBody>
            </LbTable>
          ) : null}
        </div>
      </div>

      {/* Sección de flujo neto mensual: real contra proyectado */}
      <div className="lb-ci-flow-layout">
        <FlujoRealProyectadoChart
          fondoNombre={fondo.nombre}
          moneda={fondo.moneda}
          flujos={flujos}
          mesSeleccionado={mesSeleccionado}
        />

        <section className="lb-ci-card" aria-labelledby="titulo-registro-flujo">
          <div className="lb-ci-card-heading">
            <h2 id="titulo-registro-flujo" className="lb-ci-card-title">
              Flujo del mes · {formatearMesCorto(mesSeleccionado)}
            </h2>
            <p className="lb-ci-card-subtitle">
              Registra el flujo neto proyectado y el real en {ETIQUETA_MONEDA[fondo.moneda]}, con
              comentario de seguimiento.
            </p>
          </div>

          {errorFlujo ? (
            <LbAlert variant="danger" title="No se pudo guardar el flujo">
              {errorFlujo}
            </LbAlert>
          ) : null}

          {exitoFlujo ? (
            <LbAlert variant="success" title="Flujo registrado">
              {exitoFlujo}
            </LbAlert>
          ) : null}

          <form onSubmit={manejarGuardarFlujo} className="lb-bo-stack">
            <div className="lb-ci-form-grid">
              <LbField
                id="flujo-proyectado"
                label={`Flujo proyectado (${simbolo})`}
                required
                hint="Admite montos negativos si hay salida neta."
                value={flujoProyectadoInput}
                onChange={(e) => setFlujoProyectadoInput(e.target.value)}
                inputMode="decimal"
                placeholder="150000.00"
              />
              <LbField
                id="flujo-real"
                label={`Flujo real (${simbolo})`}
                required
                hint="Monto neto efectivamente registrado."
                value={flujoRealInput}
                onChange={(e) => setFlujoRealInput(e.target.value)}
                inputMode="decimal"
                placeholder="117000.00"
              />
              <LbField
                id="flujo-comentario"
                label="Comentario del mes"
                hint="Explica las variaciones relevantes frente a lo proyectado."
                className="lb-ci-form-span"
              >
                <textarea
                  id="flujo-comentario"
                  maxLength={1000}
                  value={flujoComentarioInput}
                  onChange={(e) => setFlujoComentarioInput(e.target.value)}
                  placeholder="Por ejemplo: menor preventa en el mes respecto al cronograma previsto."
                />
              </LbField>
            </div>
            <div className="lb-ci-actions">
              <LbButton type="submit" variant="primary" disabled={cargando !== null}>
                {cargando === "flujo" ? "Guardando flujo..." : "Guardar flujo del mes"}
              </LbButton>
            </div>
          </form>
        </section>
      </div>

      {flujos.length > 0 ? (
        <LbTable
          title="Detalle de flujo neto mensual"
          meta={`${flujos.length} ${flujos.length === 1 ? "mes" : "meses"}`}
          caption="Tabla de comparación de flujo neto proyectado y real por mes"
          className="lb-ci-table-compact"
          footer={`Montos expresados en ${ETIQUETA_MONEDA[fondo.moneda]}. Toda modificación queda registrada en Auditoría.`}
        >
          <LbTableHead>
            <LbTableRow>
              <LbTableHeaderCell>Mes</LbTableHeaderCell>
              <LbTableHeaderCell align="right">Proyectado</LbTableHeaderCell>
              <LbTableHeaderCell align="right">Real</LbTableHeaderCell>
              <LbTableHeaderCell align="right">Desviación</LbTableHeaderCell>
              <LbTableHeaderCell>Comentario</LbTableHeaderCell>
              <LbTableHeaderCell align="right">Acción</LbTableHeaderCell>
            </LbTableRow>
          </LbTableHead>
          <LbTableBody>
            {[...flujos].reverse().map((item) => (
              <LbTableRow
                key={item.id}
                className={item.mes === mesSeleccionado ? "lb-ci-row-selected" : undefined}
              >
                <LbTableCell strong>{formatearMesCorto(item.mes)}</LbTableCell>
                <LbTableCell align="right">
                  {formatearMonto(item.flujoProyectado, fondo.moneda)}
                </LbTableCell>
                <LbTableCell align="right" strong>
                  {formatearMonto(item.flujoReal, fondo.moneda)}
                </LbTableCell>
                <LbTableCell align="right">
                  {renderVariacion(item.desviacionPorcentaje)}
                </LbTableCell>
                <LbTableCell wrap className="lb-ci-comment-col">
                  {item.comentario ?? "—"}
                </LbTableCell>
                <LbTableCell align="right">
                  <button
                    type="button"
                    className="lb-ci-table-action"
                    onClick={() => navegar(fondo.id, item.mes)}
                  >
                    Seleccionar
                  </button>
                </LbTableCell>
              </LbTableRow>
            ))}
          </LbTableBody>
        </LbTable>
      ) : null}
    </div>
  );
}
