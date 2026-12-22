"use client";

import { useMemo, useState, type FormEvent } from "react";
import { LbAlert, LbBadge, LbButton, type LbBadgeVariant } from "@/components/ui";
import {
  ETIQUETA_ESTADO_FONDO_SUSCRIPCION,
  ETIQUETA_ESTADO_SOLICITUD,
  ETIQUETA_PROVEEDOR_FIRMA,
  ETIQUETA_TIPO_DOCUMENTO_SUSCRIPCION,
  ETIQUETA_TIPO_RENTA_SUSCRIPCION,
  formatearFechaCortaSuscripcion,
  formatearMontoSuscripcion,
  formatearPorcentajeSuscripcion,
  nombreMonedaSuscripcion,
  type EstadoSolicitudSuscripcion,
} from "@/lib/suscripcion";
import type {
  DetalleSolicitudInversionistaDTO,
  FondoDisponibleDTO,
  ResumenPortalSuscripcionDTO,
  SolicitudSuscripcionDTO,
} from "@/server/suscripcion/types";

interface SuscribirClientProps {
  resumenInicial: ResumenPortalSuscripcionDTO;
  fondoPreseleccionado: string | null;
  detalleInicial: DetalleSolicitudInversionistaDTO | null;
}

type PasoSuscripcion = 1 | 2 | 3 | 4;

const PASOS: readonly { numero: PasoSuscripcion; etiqueta: string }[] = [
  { numero: 1, etiqueta: "Elegir fondo y monto" },
  { numero: 2, etiqueta: "Revisa y firma tus documentos" },
  { numero: 3, etiqueta: "Realiza tu aporte" },
  { numero: 4, etiqueta: "Tu inversión está registrada" },
];

function varianteEstado(estado: EstadoSolicitudSuscripcion): LbBadgeVariant {
  switch (estado) {
    case "CONFIRMADA":
      return "success";
    case "PENDIENTE_APORTE":
      return "info";
    case "PENDIENTE_FIRMA":
    case "BORRADOR_DOCUMENTOS":
      return "warning";
    case "OBSERVADA":
    case "ANULADA":
      return "danger";
  }
}

function pasoParaEstado(estado: EstadoSolicitudSuscripcion): PasoSuscripcion {
  if (estado === "PENDIENTE_APORTE") {
    return 3;
  }
  if (estado === "CONFIRMADA" || estado === "OBSERVADA" || estado === "ANULADA") {
    return 4;
  }
  return 2;
}

export function SuscribirClient({
  resumenInicial,
  fondoPreseleccionado,
  detalleInicial,
}: SuscribirClientProps) {
  const [resumen, setResumen] = useState<ResumenPortalSuscripcionDTO>(resumenInicial);
  const [detalleActivo, setDetalleActivo] = useState<DetalleSolicitudInversionistaDTO | null>(
    detalleInicial,
  );
  const [paso, setPaso] = useState<PasoSuscripcion>(
    detalleInicial ? pasoParaEstado(detalleInicial.estado) : 1,
  );

  const fondoInicial = useMemo(() => {
    if (fondoPreseleccionado) {
      const encontrado = resumenInicial.fondosDisponibles.find(
        (f) => f.codigo.toLowerCase() === fondoPreseleccionado.toLowerCase(),
      );
      if (encontrado) {
        return encontrado.codigo;
      }
    }
    return resumenInicial.fondosDisponibles[0]?.codigo ?? "";
  }, [fondoPreseleccionado, resumenInicial.fondosDisponibles]);

  const [fondoCodigo, setFondoCodigo] = useState<string>(fondoInicial);
  const [montoTexto, setMontoTexto] = useState<string>("");
  const [aceptaDocumentos, setAceptaDocumentos] = useState<boolean>(false);
  const [cargando, setCargando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [copiadoRef, setCopiadoRef] = useState<boolean>(false);

  const fondoSeleccionado: FondoDisponibleDTO | null =
    resumen.fondosDisponibles.find((f) => f.codigo === fondoCodigo) ?? null;

  async function refrescarResumen(): Promise<void> {
    const resp = await fetch("/inversionista/suscribir/api", { cache: "no-store" });
    if (!resp.ok) {
      return;
    }
    const json = (await resp.json()) as { ok?: boolean; datos?: ResumenPortalSuscripcionDTO };
    if (json.ok && json.datos) {
      setResumen(json.datos);
    }
  }

  async function manejarCrearSolicitud(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setMensajeOk(null);

    if (!fondoSeleccionado) {
      setError("Selecciona un fondo abierto para continuar.");
      return;
    }

    const limpio = montoTexto.trim().replaceAll(",", "").replace(/\s+/g, "");
    if (!limpio) {
      setError(
        `Ingresa un monto igual o mayor a ${formatearMontoSuscripcion(fondoSeleccionado.montoMinimo, fondoSeleccionado.moneda)}.`,
      );
      return;
    }

    setCargando(true);
    try {
      const resp = await fetch("/inversionista/suscribir/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fondoCodigo: fondoSeleccionado.codigo,
          monto: limpio,
          moneda: fondoSeleccionado.moneda,
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        datos?: DetalleSolicitudInversionistaDTO;
        error?: string;
      };
      if (!resp.ok || !json.ok || !json.datos) {
        setError(json.error ?? "No se pudo crear tu solicitud de suscripción.");
        return;
      }

      setDetalleActivo(json.datos);
      setResumen((prev) => ({
        ...prev,
        solicitudes: [
          json.datos!,
          ...prev.solicitudes.filter((item) => item.id !== json.datos!.id),
        ],
      }));
      setAceptaDocumentos(false);
      setPaso(2);
      setMensajeOk("Documentos generados con tus datos. Revísalos antes de firmar.");
      await refrescarResumen();
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarFirmarDocumentos() {
    if (!detalleActivo) {
      return;
    }
    setError(null);
    setMensajeOk(null);

    if (!aceptaDocumentos) {
      setError("Marca la casilla de conformidad tras revisar los tres documentos.");
      return;
    }

    setCargando(true);
    try {
      const resp = await fetch(
        `/inversionista/suscribir/api/${encodeURIComponent(detalleActivo.id)}/firmar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ aceptaDocumentos: true }),
        },
      );
      const json = (await resp.json()) as {
        ok?: boolean;
        datos?: DetalleSolicitudInversionistaDTO;
        error?: string;
      };
      if (!resp.ok || !json.ok || !json.datos) {
        setError(json.error ?? "No se pudo completar la firma electrónica.");
        return;
      }

      setDetalleActivo(json.datos);
      setResumen((prev) => ({
        ...prev,
        solicitudes: prev.solicitudes.map((item) =>
          item.id === json.datos!.id ? json.datos! : item,
        ),
      }));
      setPaso(3);
      setMensajeOk(
        "Documentos firmados electrónicamente. Sigue las instrucciones bancarias para realizar tu aporte.",
      );
      await refrescarResumen();
    } catch {
      setError("No se pudo conectar con el servidor para registrar la firma.");
    } finally {
      setCargando(false);
    }
  }

  async function abrirSolicitudExistente(solicitud: SolicitudSuscripcionDTO) {
    setError(null);
    setMensajeOk(null);
    setCargando(true);
    try {
      const resp = await fetch(`/inversionista/suscribir/api/${encodeURIComponent(solicitud.id)}`, {
        cache: "no-store",
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        datos?: DetalleSolicitudInversionistaDTO;
        error?: string;
      };
      if (!resp.ok || !json.ok || !json.datos) {
        setError(json.error ?? "No se pudo abrir la solicitud seleccionada.");
        return;
      }
      setDetalleActivo(json.datos);
      setAceptaDocumentos(false);
      setPaso(pasoParaEstado(json.datos.estado));
    } catch {
      setError("No se pudo recuperar el detalle de la solicitud.");
    } finally {
      setCargando(false);
    }
  }

  function iniciarNuevaSuscripcion() {
    setDetalleActivo(null);
    setMontoTexto("");
    setAceptaDocumentos(false);
    setError(null);
    setMensajeOk(null);
    setCopiadoRef(false);
    setPaso(1);
  }

  async function copiarReferencia(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiadoRef(true);
      setTimeout(() => setCopiadoRef(false), 2500);
    } catch {
      setCopiadoRef(false);
    }
  }

  return (
    <div className="lb-sub-page">
      <header className="lb-sub-header">
        <div>
          <span className="lb-sub-eyebrow">Portal del inversionista · Suscripciones</span>
          <h1 className="lb-sub-title">Suscripción en línea</h1>
          <p className="lb-sub-lead">
            Elige un fondo abierto, revisa y firma tus documentos electrónicamente y transfiere
            directamente a la cuenta bancaria del fondo. Puedes repetir este proceso en distintos
            fondos o cuando decidas ampliar tu participación.
          </p>
        </div>
        {paso !== 1 ? (
          <LbButton variant="secondary" size="sm" onClick={iniciarNuevaSuscripcion}>
            Iniciar nueva suscripción
          </LbButton>
        ) : null}
      </header>

      <nav className="lb-sub-stepper" aria-label="Pasos de suscripción">
        {PASOS.map((item) => {
          const activo = paso === item.numero;
          const completado = paso > item.numero;
          return (
            <div
              key={item.numero}
              className={
                activo
                  ? "lb-sub-step lb-sub-step--active"
                  : completado
                    ? "lb-sub-step lb-sub-step--done"
                    : "lb-sub-step"
              }
              aria-current={activo ? "step" : undefined}
            >
              <span className="lb-sub-step-dot">{completado ? "✓" : item.numero}</span>
              <span className="lb-sub-step-text">{item.etiqueta}</span>
            </div>
          );
        })}
      </nav>

      {error ? (
        <LbAlert variant="danger" title="Revisa esta información">
          {error}
        </LbAlert>
      ) : null}

      {mensajeOk ? (
        <LbAlert variant="success" title="Actualización de tu solicitud">
          {mensajeOk}
        </LbAlert>
      ) : null}

      {!resumen.habilitado ? (
        <section className="lb-sub-card lb-sub-card--hero" aria-labelledby="sub-gate-title">
          <h2 id="sub-gate-title" className="lb-sub-card-title">
            {resumen.motivoBloqueo === "ALTA_PENDIENTE"
              ? "Completa tu alta para suscribir en un fondo"
              : "Tu cuenta aún no está vinculada como partícipe"}
          </h2>
          <p className="lb-sub-card-subtitle">
            {resumen.motivoBloqueo === "ALTA_PENDIENTE"
              ? "Primero necesitamos aprobar tu ficha de registro, validación de identidad y revisión de cumplimiento. Una vez aprobada tu cuenta podrás suscribir tantas veces como desees."
              : "Comunícate con nuestro equipo para vincular tu ficha de partícipe antes de iniciar una solicitud de suscripción."}
          </p>
          <div className="lb-sub-actions-group">
            <LbButton variant="primary" href="/inversionista/identidad">
              Ir a validación de identidad
            </LbButton>
            <LbButton variant="secondary" href="/inversionista/mis-datos">
              Revisar mis datos y ficha
            </LbButton>
          </div>
        </section>
      ) : null}

      {resumen.habilitado && paso === 1 ? (
        <form className="lb-sub-card lb-sub-card--hero" onSubmit={manejarCrearSolicitud}>
          <div>
            <h2 className="lb-sub-card-title">Elige fondo y monto</h2>
            <p className="lb-sub-card-subtitle">
              Solo mostramos fondos abiertos con ficha publicada. La plataforma nunca recibe ni
              guarda dinero: los aportes van directamente a la cuenta bancaria del fondo.
            </p>
          </div>

          {resumen.fondosDisponibles.length === 0 ? (
            <LbAlert variant="info" title="Sin fondos abiertos por el momento">
              En este momento no hay fondos abiertos con ficha publicada para nuevas suscripciones.
              Revisa el catálogo en Nuevas inversiones para seguir futuras aperturas.
            </LbAlert>
          ) : (
            <>
              <div className="lb-sub-funds-grid" role="radiogroup" aria-label="Fondos disponibles">
                {resumen.fondosDisponibles.map((fondo) => {
                  const seleccionado = fondo.codigo === fondoCodigo;
                  const esVariable = fondo.tipoRenta === "VARIABLE";
                  return (
                    <button
                      key={fondo.id}
                      type="button"
                      role="radio"
                      aria-checked={seleccionado}
                      className={
                        seleccionado
                          ? "lb-sub-fund-option lb-sub-fund-option--selected"
                          : "lb-sub-fund-option"
                      }
                      onClick={() => {
                        setFondoCodigo(fondo.codigo);
                        setError(null);
                      }}
                    >
                      <div
                        className={
                          esVariable
                            ? "lb-sub-fund-band lb-sub-fund-band--variable"
                            : "lb-sub-fund-band"
                        }
                      >
                        <div className="lb-sub-fund-band-top">
                          <span className="lb-sub-fund-meta">
                            {ETIQUETA_TIPO_RENTA_SUSCRIPCION[fondo.tipoRenta]} · {fondo.moneda}
                          </span>
                          <span className="lb-sub-fund-state">
                            {ETIQUETA_ESTADO_FONDO_SUSCRIPCION[fondo.estado]}
                          </span>
                        </div>
                        <span className="lb-sub-fund-name">{fondo.nombre}</span>
                      </div>

                      <div className="lb-sub-fund-body">
                        <div>
                          <span className="lb-sub-mini-label">Rentabilidad objetivo</span>
                          <span className="lb-sub-mini-value">
                            {formatearPorcentajeSuscripcion(fondo.rentabilidadObjetivoPct, 1)} anual
                          </span>
                        </div>
                        <div>
                          <span className="lb-sub-mini-label">Plazo</span>
                          <span className="lb-sub-mini-value">{fondo.plazoMeses} meses</span>
                        </div>
                        <div>
                          <span className="lb-sub-mini-label">Monto mínimo</span>
                          <span className="lb-sub-mini-value">
                            {formatearMontoSuscripcion(fondo.montoMinimo, fondo.moneda, 0)}
                          </span>
                        </div>
                        <div>
                          <span className="lb-sub-mini-label">Frecuencia</span>
                          <span className="lb-sub-mini-value">
                            {fondo.frecuenciaPagos ?? "Según reglamento"}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {fondoSeleccionado ? (
                <div className="lb-sub-form-grid">
                  <label className="lb-sub-field" htmlFor="monto-suscripcion">
                    Monto a suscribir ({fondoSeleccionado.moneda})
                    <input
                      id="monto-suscripcion"
                      name="monto"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className="lb-sub-input"
                      placeholder={fondoSeleccionado.montoMinimo}
                      value={montoTexto}
                      onChange={(e) => setMontoTexto(e.target.value)}
                      required
                    />
                    <span className="lb-sub-field-hint">
                      Mínimo{" "}
                      {formatearMontoSuscripcion(
                        fondoSeleccionado.montoMinimo,
                        fondoSeleccionado.moneda,
                      )}{" "}
                      en {nombreMonedaSuscripcion(fondoSeleccionado.moneda)}.
                    </span>
                  </label>

                  <div className="lb-sub-summary-box" aria-label="Resumen de la selección">
                    <div className="lb-sub-summary-row">
                      <span>Fondo seleccionado</span>
                      <strong>{fondoSeleccionado.nombre}</strong>
                    </div>
                    <div className="lb-sub-summary-row">
                      <span>Modalidad</span>
                      <strong>
                        {ETIQUETA_TIPO_RENTA_SUSCRIPCION[fondoSeleccionado.tipoRenta]} ·{" "}
                        {fondoSeleccionado.moneda}
                      </strong>
                    </div>
                    <div className="lb-sub-summary-row">
                      <span>Rentabilidad objetivo</span>
                      <strong>
                        {formatearPorcentajeSuscripcion(
                          fondoSeleccionado.rentabilidadObjetivoPct,
                          1,
                        )}{" "}
                        anual
                      </strong>
                    </div>
                    <div className="lb-sub-summary-row">
                      <span>Cuenta bancaria del fondo</span>
                      <strong>
                        {fondoSeleccionado.cuentaDestino
                          ? fondoSeleccionado.cuentaDestino.numeroEnmascarado
                              .toLowerCase()
                              .startsWith(fondoSeleccionado.cuentaDestino.banco.toLowerCase())
                            ? fondoSeleccionado.cuentaDestino.numeroEnmascarado
                            : `${fondoSeleccionado.cuentaDestino.banco} · ${fondoSeleccionado.cuentaDestino.numeroEnmascarado}`
                          : "Pendiente de configurar"}
                      </strong>
                    </div>
                    <div className="lb-sub-summary-row">
                      <span>Proveedor de firma</span>
                      <strong>{ETIQUETA_PROVEEDOR_FIRMA[resumen.proveedorFirmaActivo]}</strong>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="lb-sub-actions">
                <p className="lb-sub-note">
                  La rentabilidad objetivo es referencial y no implica promesa de resultado. Todas
                  las operaciones están respaldadas por garantías según la estructura de cada fondo.
                </p>
                <LbButton
                  type="submit"
                  variant="primary"
                  disabled={cargando || !fondoSeleccionado?.cuentaDestino}
                >
                  {cargando ? "Generando documentos..." : "Continuar a firma de documentos"}
                </LbButton>
              </div>
            </>
          )}
        </form>
      ) : null}

      {paso === 2 && detalleActivo ? (
        <section className="lb-sub-card lb-sub-card--hero" aria-labelledby="paso2-titulo">
          <div>
            <span className="lb-sub-eyebrow">
              Paso 2 de 4 · {detalleActivo.fondoNombre} · Ref.{" "}
              {detalleActivo.codigoReferenciaAporte}
            </span>
            <h2 id="paso2-titulo" className="lb-sub-card-title">
              Revisa y firma tus documentos
            </h2>
            <p className="lb-sub-card-subtitle">
              Generamos los tres documentos con tus datos registrados para una suscripción de{" "}
              <strong>
                {formatearMontoSuscripcion(detalleActivo.monto, detalleActivo.moneda)}
              </strong>
              . Ábrelos para revisar cada cláusula antes de firmar.
            </p>
          </div>

          <div className="lb-sub-docs-stack">
            {detalleActivo.documentosGenerados.map((doc, indice) => (
              <details key={doc.tipo} className="lb-sub-doc-card" open={indice === 0}>
                <summary className="lb-sub-doc-summary">
                  <div className="lb-sub-doc-head">
                    <span className="lb-sub-doc-title">{doc.titulo}</span>
                    <span className="lb-sub-doc-sub">
                      {doc.codigoDocumento} · {doc.fechaTextoLegal}
                    </span>
                  </div>
                  <span className="lb-sub-doc-toggle">Ver / ocultar</span>
                </summary>
                <div className="lb-sub-doc-preview">
                  {doc.secciones.map((seccion, sIdx) => (
                    <div key={`${doc.tipo}-${sIdx}`}>
                      <h3 className="lb-sub-doc-section-title">{seccion.encabezado}</h3>
                      {seccion.parrafos.map((parrafo, pIdx) => (
                        <p key={`${doc.tipo}-${sIdx}-${pIdx}`} className="lb-sub-doc-paragraph">
                          {parrafo}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>

          <label className="lb-sub-check-row" htmlFor="acepta-documentos">
            <input
              id="acepta-documentos"
              type="checkbox"
              checked={aceptaDocumentos}
              onChange={(e) => setAceptaDocumentos(e.target.checked)}
            />
            <span>
              Declaro que revisé y acepto el Contrato de suscripción, la Declaración jurada de
              partícipe y la Constancia de recepción del reglamento generados con mis datos.
              Entiendo que esta firma se realiza mediante el adaptador simulado de entorno de
              desarrollo.
            </span>
          </label>

          <div className="lb-sub-actions">
            <LbButton variant="secondary" onClick={iniciarNuevaSuscripcion} disabled={cargando}>
              Elegir otro monto o fondo
            </LbButton>
            <LbButton
              variant="accent"
              onClick={manejarFirmarDocumentos}
              disabled={cargando || !aceptaDocumentos}
            >
              {cargando ? "Registrando firma..." : "Firmar documentos electrónicamente"}
            </LbButton>
          </div>
        </section>
      ) : null}

      {paso === 3 && detalleActivo ? (
        <section className="lb-sub-card lb-sub-card--hero" aria-labelledby="paso3-titulo">
          <div>
            <span className="lb-sub-eyebrow">
              Paso 3 de 4 · {ETIQUETA_ESTADO_SOLICITUD[detalleActivo.estado]}
            </span>
            <h2 id="paso3-titulo" className="lb-sub-card-title">
              Realiza tu aporte
            </h2>
            <p className="lb-sub-card-subtitle">
              Tus tres documentos quedaron firmados electrónicamente y guardados con hash de
              integridad. Realiza la transferencia desde una cuenta bancaria a tu nombre utilizando
              estos datos.
            </p>
          </div>

          <LbAlert variant="info" title="Importante sobre la custodia de fondos">
            La plataforma nunca recibe ni guarda dinero. Transfiere directamente a la cuenta
            bancaria del fondo. Backoffice confirmará la recepción del abono bancario y recién
            entonces se emitirán tus cuotas de participación.
          </LbAlert>

          <div className="lb-sub-bank-grid" aria-label="Instrucciones de transferencia bancaria">
            <div className="lb-sub-bank-item">
              <span className="lb-sub-bank-label">Banco</span>
              <span className="lb-sub-bank-value">
                {detalleActivo.cuentaDestino?.banco ?? "Por asignar"}
              </span>
            </div>
            <div className="lb-sub-bank-item">
              <span className="lb-sub-bank-label">Titular</span>
              <span className="lb-sub-bank-value">{detalleActivo.fondoNombre}</span>
            </div>
            <div className="lb-sub-bank-item">
              <span className="lb-sub-bank-label">Cuenta ({detalleActivo.moneda})</span>
              <span className="lb-sub-bank-value">
                {detalleActivo.cuentaDestino?.numeroEnmascarado ?? "Por asignar"}
              </span>
            </div>
            <div className="lb-sub-bank-item">
              <span className="lb-sub-bank-label">Monto exacto</span>
              <span className="lb-sub-bank-value">
                {formatearMontoSuscripcion(detalleActivo.monto, detalleActivo.moneda)}
              </span>
            </div>
          </div>

          <div className="lb-sub-summary-box">
            <span className="lb-sub-bank-label">
              Código único de referencia para tu transferencia
            </span>
            <div className="lb-sub-ref-row">
              <span className="lb-sub-ref-code">{detalleActivo.codigoReferenciaAporte}</span>
              <LbButton
                variant="secondary"
                size="sm"
                onClick={() => copiarReferencia(detalleActivo.codigoReferenciaAporte)}
              >
                {copiadoRef ? "Referencia copiada" : "Copiar referencia"}
              </LbButton>
            </div>
            <span className="lb-sub-note">
              Incluye este código en la glosa o concepto de tu transferencia para agilizar la
              verificación de tesorería.
            </span>
          </div>

          <div>
            <h3 className="lb-sub-section-title">Tus documentos firmados</h3>
            <div className="lb-sub-signed-list">
              {detalleActivo.documentosFirmados.map((doc) => (
                <div key={doc.id} className="lb-sub-signed-row">
                  <div className="lb-sub-signed-info">
                    <span className="lb-sub-signed-name">
                      {ETIQUETA_TIPO_DOCUMENTO_SUSCRIPCION[doc.tipo]}
                    </span>
                    <span className="lb-sub-signed-meta">
                      Ref. {doc.referenciaExterna} · SHA-256 {doc.hashSha256.slice(0, 16)}... ·{" "}
                      {formatearFechaCortaSuscripcion(doc.firmadoEnIso)}
                    </span>
                  </div>
                  <a
                    href={`/inversionista/suscribir/api/documentos/${encodeURIComponent(doc.id)}`}
                    className="lb-sub-link-btn"
                  >
                    Descargar PDF
                  </a>
                </div>
              ))}
            </div>
          </div>

          <div className="lb-sub-actions">
            <LbButton variant="secondary" onClick={iniciarNuevaSuscripcion}>
              Iniciar nueva suscripción
            </LbButton>
            <LbButton variant="primary" onClick={() => setPaso(4)}>
              Ver estado de mi solicitud
            </LbButton>
          </div>
        </section>
      ) : null}

      {paso === 4 && detalleActivo ? (
        <section className="lb-sub-card lb-sub-card--hero" aria-labelledby="paso4-titulo">
          <div>
            <span className="lb-sub-eyebrow">
              Paso 4 de 4 · {ETIQUETA_ESTADO_SOLICITUD[detalleActivo.estado]}
            </span>
            <h2 id="paso4-titulo" className="lb-sub-card-title">
              {detalleActivo.estado === "CONFIRMADA"
                ? `Tu inversión en ${detalleActivo.fondoNombre} está registrada`
                : `Estado de tu solicitud en ${detalleActivo.fondoNombre}`}
            </h2>
            <p className="lb-sub-card-subtitle">
              {detalleActivo.estado === "CONFIRMADA"
                ? "Backoffice confirmó tu aporte en la cuenta bancaria del fondo y emitió tus cuotas de participación. Ya puedes seguir la evolución en Mi cartera."
                : detalleActivo.estado === "PENDIENTE_APORTE"
                  ? "Tus documentos están firmados. Una vez que realices la transferencia y backoffice la verifique, tu inversión aparecerá en Mi cartera."
                  : detalleActivo.observacionBackoffice ||
                    "Revisa el estado de esta solicitud con nuestro equipo."}
            </p>
          </div>

          <div className="lb-sub-summary-box">
            <div className="lb-sub-summary-row">
              <span>Estado</span>
              <LbBadge variant={varianteEstado(detalleActivo.estado)}>
                {ETIQUETA_ESTADO_SOLICITUD[detalleActivo.estado]}
              </LbBadge>
            </div>
            <div className="lb-sub-summary-row">
              <span>Monto</span>
              <strong>
                {formatearMontoSuscripcion(detalleActivo.monto, detalleActivo.moneda)}
              </strong>
            </div>
            <div className="lb-sub-summary-row">
              <span>Referencia bancaria</span>
              <strong>{detalleActivo.codigoReferenciaAporte}</strong>
            </div>
            {detalleActivo.confirmadoEnIso ? (
              <div className="lb-sub-summary-row">
                <span>Aporte confirmado</span>
                <strong>{formatearFechaCortaSuscripcion(detalleActivo.confirmadoEnIso)}</strong>
              </div>
            ) : null}
          </div>

          {detalleActivo.documentosFirmados.length > 0 ? (
            <div className="lb-sub-signed-list">
              {detalleActivo.documentosFirmados.map((doc) => (
                <div key={doc.id} className="lb-sub-signed-row">
                  <div className="lb-sub-signed-info">
                    <span className="lb-sub-signed-name">
                      {ETIQUETA_TIPO_DOCUMENTO_SUSCRIPCION[doc.tipo]}
                    </span>
                    <span className="lb-sub-signed-meta">
                      {doc.referenciaExterna} · {formatearFechaCortaSuscripcion(doc.firmadoEnIso)}
                    </span>
                  </div>
                  <a
                    href={`/inversionista/suscribir/api/documentos/${encodeURIComponent(doc.id)}`}
                    className="lb-sub-link-btn"
                  >
                    Descargar PDF
                  </a>
                </div>
              ))}
            </div>
          ) : null}

          <div className="lb-sub-actions">
            <div className="lb-sub-actions-group">
              <LbButton variant="secondary" onClick={iniciarNuevaSuscripcion}>
                Iniciar nueva suscripción
              </LbButton>
              {detalleActivo.estado === "PENDIENTE_APORTE" ? (
                <LbButton variant="secondary" onClick={() => setPaso(3)}>
                  Ver instrucciones de aporte
                </LbButton>
              ) : null}
            </div>
            <LbButton variant="primary" href="/inversionista">
              Ir a mi cartera
            </LbButton>
          </div>
        </section>
      ) : null}

      <section className="lb-sub-card" aria-labelledby="mis-solicitudes-titulo">
        <div>
          <h2 id="mis-solicitudes-titulo" className="lb-sub-section-title">
            Mis solicitudes
          </h2>
          <p className="lb-sub-card-subtitle">
            Seguimiento de tus suscripciones iniciadas, documentos firmados y aportes confirmados.
          </p>
        </div>

        {resumen.solicitudes.length === 0 ? (
          <p className="lb-sub-note">
            Aún no registras solicitudes de suscripción. Elige un fondo abierto para iniciar la
            primera.
          </p>
        ) : (
          <div className="lb-sub-history-list">
            {resumen.solicitudes.map((sol) => (
              <article key={sol.id} className="lb-sub-history-item">
                <div className="lb-sub-history-main">
                  <div className="lb-sub-history-top">
                    <span className="lb-sub-history-title">{sol.fondoNombre}</span>
                    <LbBadge variant={varianteEstado(sol.estado)}>
                      {ETIQUETA_ESTADO_SOLICITUD[sol.estado]}
                    </LbBadge>
                  </div>
                  <span className="lb-sub-history-meta">
                    {formatearMontoSuscripcion(sol.monto, sol.moneda)} · Ref.{" "}
                    {sol.codigoReferenciaAporte} ·{" "}
                    {formatearFechaCortaSuscripcion(sol.createdAtIso)}
                  </span>
                  {sol.observacionBackoffice ? (
                    <span className="lb-sub-note">Observación: {sol.observacionBackoffice}</span>
                  ) : null}
                </div>

                <div className="lb-sub-actions-group">
                  <LbButton
                    variant="secondary"
                    size="sm"
                    onClick={() => abrirSolicitudExistente(sol)}
                    disabled={cargando}
                  >
                    {sol.estado === "PENDIENTE_FIRMA"
                      ? "Continuar firma"
                      : sol.estado === "PENDIENTE_APORTE"
                        ? "Ver instrucciones"
                        : "Ver detalle"}
                  </LbButton>
                  {sol.estado === "CONFIRMADA" ? (
                    <LbButton variant="primary" size="sm" href="/inversionista">
                      Ver en cartera
                    </LbButton>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
