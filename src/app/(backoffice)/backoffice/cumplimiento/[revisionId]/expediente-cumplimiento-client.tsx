"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { LbAlert, LbBadge, LbButton, LbField, type LbBadgeVariant } from "@/components/ui";
import {
  type DecisionCumplimiento,
  type DetalleExpedienteCumplimientoDTO,
  ETIQUETA_ORIGEN_FONDOS_RESUMEN,
  type NivelRiesgoPlaft,
  OPCIONES_LISTAS_CONTROL,
  OPCIONES_NIVEL_RIESGO,
  type ResultadoIdentidad,
  type ResultadoListasControl,
  formatearFechaHoraCumplimiento,
  formatearTamanoArchivo,
} from "@/lib/cumplimiento";

interface ExpedienteCumplimientoClientProps {
  expedienteInicial: DetalleExpedienteCumplimientoDTO;
}

function varianteDecision(decision: DecisionCumplimiento): LbBadgeVariant {
  switch (decision) {
    case "APROBADO":
      return "success";
    case "OBSERVADO":
      return "warning";
    case "RECHAZADO":
      return "danger";
    case "PENDIENTE":
      return "info";
  }
}

function varianteIdentidad(resultado: ResultadoIdentidad): LbBadgeVariant {
  switch (resultado) {
    case "VERIFICADA":
      return "success";
    case "OBSERVADA":
      return "warning";
    case "RECHAZADA":
      return "danger";
    case "PENDIENTE":
      return "neutral";
  }
}

export function ExpedienteCumplimientoClient({
  expedienteInicial,
}: ExpedienteCumplimientoClientProps) {
  const [expediente, setExpediente] = useState<DetalleExpedienteCumplimientoDTO>(expedienteInicial);

  const [listasControlResultado, setListasControlResultado] = useState<ResultadoListasControl>(
    expedienteInicial.evaluacion.listasControlResultado,
  );
  const [listasControlDetalle, setListasControlDetalle] = useState(
    expedienteInicial.evaluacion.listasControlDetalle ?? "",
  );
  const [esPepVerificado, setEsPepVerificado] = useState(
    expedienteInicial.evaluacion.esPepVerificado,
  );
  const [pepDetalleInterno, setPepDetalleInterno] = useState(
    expedienteInicial.evaluacion.pepDetalleInterno ?? "",
  );
  const [nivelRiesgo, setNivelRiesgo] = useState<NivelRiesgoPlaft>(
    expedienteInicial.evaluacion.nivelRiesgo,
  );
  const [notasInternas, setNotasInternas] = useState(
    expedienteInicial.evaluacion.notasInternas ?? "",
  );
  const [observacionPublica, setObservacionPublica] = useState(
    expedienteInicial.evaluacion.observacionPublica ?? "",
  );

  const [procesando, setProcesando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codigoError, setCodigoError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const expedienteCerrado =
    expediente.decision === "APROBADO" || expediente.decision === "RECHAZADO";
  const soloLecturaEvaluacion = expediente.decision === "APROBADO";

  function construirPayloadEvaluacion() {
    return {
      listasControlResultado,
      listasControlDetalle: listasControlDetalle.trim() || null,
      esPepVerificado,
      pepDetalleInterno: pepDetalleInterno.trim() || null,
      nivelRiesgo,
      notasInternas: notasInternas.trim() || null,
      observacionPublica: observacionPublica.trim() || null,
    };
  }

  async function manejarGuardarEvaluacion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setCodigoError(null);
    setExito(null);
    setProcesando("guardar");
    try {
      const respuesta = await fetch(
        `/backoffice/cumplimiento/api/${encodeURIComponent(expediente.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(construirPayloadEvaluacion()),
        },
      );
      const json = (await respuesta.json()) as {
        datos?: DetalleExpedienteCumplimientoDTO;
        error?: string;
        codigo?: string;
      };
      if (!respuesta.ok || !json.datos) {
        setError(json.error ?? "No se pudo guardar la evaluación PLAFT.");
        setCodigoError(json.codigo ?? null);
        return;
      }
      setExpediente(json.datos);
      setExito("Evaluación PLAFT actualizada en el expediente.");
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setProcesando(null);
    }
  }

  async function manejarDecision(decision: "APROBADO" | "OBSERVADO" | "RECHAZADO") {
    setError(null);
    setCodigoError(null);
    setExito(null);

    if ((decision === "OBSERVADO" || decision === "RECHAZADO") && !observacionPublica.trim()) {
      setError(
        "Ingresa una observación breve y sobria visible para el inversionista antes de continuar.",
      );
      return;
    }

    setProcesando(decision);
    try {
      const respuesta = await fetch(
        `/backoffice/cumplimiento/api/${encodeURIComponent(expediente.id)}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            ...construirPayloadEvaluacion(),
          }),
        },
      );
      const json = (await respuesta.json()) as {
        datos?: DetalleExpedienteCumplimientoDTO;
        error?: string;
        codigo?: string;
      };
      if (!respuesta.ok || !json.datos) {
        setError(json.error ?? "No se pudo registrar la decisión de cumplimiento.");
        setCodigoError(json.codigo ?? null);
        return;
      }
      setExpediente(json.datos);
      if (decision === "APROBADO") {
        setExito(
          "Alta aprobada. Se creó o actualizó la ficha de partícipe vinculada exclusivamente a esta cuenta.",
        );
      } else if (decision === "OBSERVADO") {
        setExito("Expediente marcado como observado. El inversionista verá tu observación.");
      } else {
        setExito("Expediente marcado como rechazado y registrado en auditoría.");
      }
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setProcesando(null);
    }
  }

  const { ficha, verificacion } = expediente;

  return (
    <div className="lb-cm-page">
      <nav className="lb-cm-breadcrumb" aria-label="Ruta de navegación">
        <Link href="/backoffice/cumplimiento" className="lb-cm-link">
          Cumplimiento
        </Link>
        <span aria-hidden="true">/</span>
        <span>Expediente {expediente.id.slice(0, 10)}</span>
      </nav>

      <section className="lb-cm-card">
        <div className="lb-cm-card-head">
          <div className="lb-cm-card-head-copy">
            <h2 className="lb-cm-card-title">{expediente.solicitanteNombre}</h2>
            <p className="lb-cm-card-sub">
              {expediente.solicitanteCorreo} · {ficha.tipoDocumento ?? "—"}{" "}
              {ficha.documentoEnmascarado} · {ficha.etiquetaEstadoAlta}
            </p>
          </div>
          <LbBadge variant={varianteDecision(expediente.decision)}>
            {expediente.etiquetaDecision}
          </LbBadge>
        </div>

        {expediente.participeCreadoId ? (
          <LbAlert variant="success" title="Partícipe creado y vinculado por usuario">
            Identificador de partícipe:{" "}
            <span className="lb-cm-mono">{expediente.participeCreadoId}</span>
            {expediente.revisorCorreo
              ? ` · Aprobado por ${expediente.revisorCorreo} (${formatearFechaHoraCumplimiento(expediente.revisadoEn)})`
              : null}
          </LbAlert>
        ) : expediente.revisadoEn && expediente.revisorCorreo ? (
          <LbAlert variant="neutral" title="Última revisión registrada">
            Revisado por {expediente.revisorCorreo} el{" "}
            {formatearFechaHoraCumplimiento(expediente.revisadoEn)}.
          </LbAlert>
        ) : null}
      </section>

      <div className="lb-cm-detail-grid">
        <section className="lb-cm-card" aria-labelledby="cm-ficha-titulo">
          <div className="lb-cm-card-head-copy">
            <h2 id="cm-ficha-titulo" className="lb-cm-card-title">
              Ficha de registro
            </h2>
            <p className="lb-cm-card-sub">
              Datos declarados por el solicitante (documento y cuenta enmascarados).
            </p>
          </div>
          <dl className="lb-cm-dl">
            <div className="lb-cm-dl-item">
              <dt>Documento</dt>
              <dd>
                {ficha.tipoDocumento ?? "—"} {ficha.documentoEnmascarado}
              </dd>
            </div>
            <div className="lb-cm-dl-item">
              <dt>Correo verificado</dt>
              <dd>{expediente.correoVerificado ? "Sí" : "No"}</dd>
            </div>
            <div className="lb-cm-dl-item">
              <dt>Celular</dt>
              <dd>{ficha.telefono ?? "—"}</dd>
            </div>
            <div className="lb-cm-dl-item">
              <dt>Ocupación</dt>
              <dd>{ficha.ocupacion ?? "—"}</dd>
            </div>
            <div className="lb-cm-dl-item lb-cm-dl-item--wide">
              <dt>Dirección</dt>
              <dd>
                {[ficha.direccionCompleta, ficha.distrito, ficha.ciudad]
                  .filter(Boolean)
                  .join(", ") || "—"}
              </dd>
            </div>
            <div className="lb-cm-dl-item">
              <dt>Origen de fondos</dt>
              <dd>
                {ficha.origenFondos
                  ? (ETIQUETA_ORIGEN_FONDOS_RESUMEN[ficha.origenFondos] ?? ficha.origenFondos)
                  : "—"}
              </dd>
            </div>
            <div className="lb-cm-dl-item">
              <dt>Declaración PEP</dt>
              <dd>{ficha.esPep ? "Declarado como PEP" : "No declarado"}</dd>
            </div>
            {ficha.pepDetalle ? (
              <div className="lb-cm-dl-item lb-cm-dl-item--wide">
                <dt>Detalle PEP declarado</dt>
                <dd>{ficha.pepDetalle}</dd>
              </div>
            ) : null}
            <div className="lb-cm-dl-item lb-cm-dl-item--wide">
              <dt>Cuenta de abono</dt>
              <dd>
                {ficha.bancoPago
                  ? `${ficha.bancoPago} · ${ficha.monedaCuentaPago ?? ""} ${ficha.cuentaEnmascarada}`
                  : "Pendiente de registro"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="lb-cm-card" aria-labelledby="cm-verif-titulo">
          <div className="lb-cm-card-head">
            <div className="lb-cm-card-head-copy">
              <h2 id="cm-verif-titulo" className="lb-cm-card-title">
                Verificación de identidad
              </h2>
              <p className="lb-cm-card-sub">
                Resultado técnico interno del proveedor biométrico y documental.
              </p>
            </div>
            {verificacion ? (
              <LbBadge variant={varianteIdentidad(verificacion.resultado)}>
                {verificacion.etiquetaResultado}
              </LbBadge>
            ) : (
              <LbBadge variant="neutral">Sin envío</LbBadge>
            )}
          </div>

          {!verificacion ? (
            <LbAlert variant="info" title="Sin evidencias cargadas">
              El solicitante aún no envió su documento ni su selfie con prueba de vida.
            </LbAlert>
          ) : (
            <dl className="lb-cm-dl">
              <div className="lb-cm-dl-item">
                <dt>Proveedor</dt>
                <dd>{verificacion.etiquetaProveedor}</dd>
              </div>
              <div className="lb-cm-dl-item">
                <dt>Puntaje de coincidencia</dt>
                <dd>
                  {verificacion.puntajeCoincidencia !== null
                    ? `${verificacion.puntajeCoincidencia} %`
                    : "—"}
                </dd>
              </div>
              <div className="lb-cm-dl-item">
                <dt>Documento vigente</dt>
                <dd>
                  {verificacion.documentoVigente === null
                    ? "—"
                    : verificacion.documentoVigente
                      ? "Sí"
                      : "No"}
                </dd>
              </div>
              <div className="lb-cm-dl-item">
                <dt>Fecha de validación</dt>
                <dd>{formatearFechaHoraCumplimiento(verificacion.fechaValidacion)}</dd>
              </div>
              <div className="lb-cm-dl-item lb-cm-dl-item--wide">
                <dt>Referencia externa</dt>
                <dd className="lb-cm-mono">{verificacion.referenciaExterna}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>

      <section className="lb-cm-card" aria-labelledby="cm-evidencias-titulo">
        <div className="lb-cm-card-head-copy">
          <h2 id="cm-evidencias-titulo" className="lb-cm-card-title">
            Evidencias privadas
          </h2>
          <p className="lb-cm-card-sub">
            Acceso exclusivo para Administración y Backoffice. Cada vista previa o descarga queda
            registrada en auditoría.
          </p>
        </div>

        {!verificacion || verificacion.evidencias.length === 0 ? (
          <LbAlert variant="info" title="Sin archivos adjuntos">
            No existen evidencias asociadas a este expediente.
          </LbAlert>
        ) : (
          <div className="lb-cm-evidencias-grid">
            {verificacion.evidencias.map((ev) => (
              <article key={ev.id} className="lb-cm-ev-card">
                <div className="lb-cm-ev-preview">
                  {ev.urlVistaPrevia ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={ev.urlVistaPrevia} alt={ev.etiqueta} className="lb-cm-ev-img" />
                  ) : (
                    <span className="lb-cm-ev-placeholder">
                      Archivo {ev.mimeType} · usa la descarga segura
                    </span>
                  )}
                </div>
                <div className="lb-cm-ev-body">
                  <span className="lb-cm-ev-title">{ev.etiqueta}</span>
                  <span className="lb-cm-ev-meta">
                    {ev.nombreArchivo} · {formatearTamanoArchivo(ev.tamanoBytes)}
                  </span>
                  <span className="lb-cm-ev-hash" title={ev.hashSha256}>
                    SHA-256: {ev.hashSha256.slice(0, 16)}…
                  </span>
                  <a href={ev.urlDescarga} className="lb-btn lb-btn--secondary lb-btn--sm">
                    Descargar evidencia
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="lb-cm-card" aria-labelledby="cm-eval-titulo">
        <div className="lb-cm-card-head-copy">
          <h2 id="cm-eval-titulo" className="lb-cm-card-title">
            Evaluación PLAFT y decisión
          </h2>
          <p className="lb-cm-card-sub">
            Los controles internos nunca se muestran al inversionista. Solo la observación pública
            se comparte cuando el expediente se observa o se rechaza.
          </p>
        </div>

        <form onSubmit={manejarGuardarEvaluacion} className="lb-cm-form" noValidate>
          <div className="lb-cm-form-grid">
            <LbField id="cm-listas" label="Listas de control (OFAC, ONU, locales)" required>
              <select
                id="cm-listas"
                className="lb-field-control"
                value={listasControlResultado}
                disabled={soloLecturaEvaluacion || procesando !== null}
                onChange={(e) =>
                  setListasControlResultado(e.target.value as ResultadoListasControl)
                }
              >
                {OPCIONES_LISTAS_CONTROL.map((op) => (
                  <option key={op.valor} value={op.valor}>
                    {op.etiqueta}
                  </option>
                ))}
              </select>
            </LbField>

            <LbField id="cm-riesgo" label="Nivel de riesgo PLAFT" required>
              <select
                id="cm-riesgo"
                className="lb-field-control"
                value={nivelRiesgo}
                disabled={soloLecturaEvaluacion || procesando !== null}
                onChange={(e) => setNivelRiesgo(e.target.value as NivelRiesgoPlaft)}
              >
                {OPCIONES_NIVEL_RIESGO.map((op) => (
                  <option key={op.valor} value={op.valor}>
                    {op.etiqueta}
                  </option>
                ))}
              </select>
            </LbField>
          </div>

          <LbField
            id="cm-listas-detalle"
            label="Detalle interno de listas de control"
            hint="Solo visible para Administración y Backoffice."
          >
            <textarea
              id="cm-listas-detalle"
              className="lb-cm-textarea"
              value={listasControlDetalle}
              disabled={soloLecturaEvaluacion || procesando !== null}
              onChange={(e) => setListasControlDetalle(e.target.value)}
              placeholder="Referencia de búsqueda interna o descarte de homonimia."
            />
          </LbField>

          <label className="lb-cm-check-row" htmlFor="cm-pep-check">
            <input
              id="cm-pep-check"
              type="checkbox"
              className="lb-cm-checkbox"
              checked={esPepVerificado}
              disabled={soloLecturaEvaluacion || procesando !== null}
              onChange={(e) => setEsPepVerificado(e.target.checked)}
            />
            <span>
              <strong>Condición PEP confirmada en verificación interna</strong>
              <span className="lb-cm-cell-sub">
                Aplica debida diligencia reforzada según el manual PLAFT.
              </span>
            </span>
          </label>

          {esPepVerificado ? (
            <LbField
              id="cm-pep-detalle"
              label="Detalle interno PEP"
              hint="No se expone al inversionista."
            >
              <textarea
                id="cm-pep-detalle"
                className="lb-cm-textarea"
                value={pepDetalleInterno}
                disabled={soloLecturaEvaluacion || procesando !== null}
                onChange={(e) => setPepDetalleInterno(e.target.value)}
                placeholder="Cargo, entidad o vínculo verificado."
              />
            </LbField>
          ) : null}

          <LbField
            id="cm-notas-internas"
            label="Notas internas de cumplimiento"
            hint="Confidenciales. Nunca se envían al portal del inversionista."
          >
            <textarea
              id="cm-notas-internas"
              className="lb-cm-textarea"
              value={notasInternas}
              disabled={soloLecturaEvaluacion || procesando !== null}
              onChange={(e) => setNotasInternas(e.target.value)}
              placeholder="Sustento interno del análisis."
            />
          </LbField>

          <LbField
            id="cm-observacion-publica"
            label="Observación visible para el inversionista"
            hint="Requerida solo para observar o rechazar. Redacta sin puntajes ni resultados de listas internas."
          >
            <textarea
              id="cm-observacion-publica"
              className="lb-cm-textarea"
              value={observacionPublica}
              disabled={expedienteCerrado || procesando !== null}
              onChange={(e) => setObservacionPublica(e.target.value)}
              placeholder="Por ejemplo: Vuelve a cargar el reverso de tu documento con mayor iluminación."
            />
          </LbField>

          {error ? (
            <LbAlert variant="danger" title="No se completó la acción">
              <p>{error}</p>
              {codigoError === "CONFLICTO_PARTICIPE_CORREO" ? (
                <div className="lb-cm-actions">
                  <LbButton href="/backoffice/usuarios" variant="secondary" size="sm">
                    Ir a Usuarios para vincular manualmente
                  </LbButton>
                </div>
              ) : null}
            </LbAlert>
          ) : null}

          {exito ? (
            <LbAlert variant="success" title="Actualización registrada">
              {exito}
            </LbAlert>
          ) : null}

          {!soloLecturaEvaluacion ? (
            <div className="lb-cm-actions">
              <LbButton type="submit" variant="secondary" disabled={procesando !== null}>
                {procesando === "guardar" ? "Guardando..." : "Guardar evaluación"}
              </LbButton>
              {!expedienteCerrado ? (
                <>
                  <LbButton
                    type="button"
                    variant="accent"
                    disabled={procesando !== null}
                    onClick={() => void manejarDecision("APROBADO")}
                  >
                    {procesando === "APROBADO" ? "Aprobando..." : "Aprobar y crear partícipe"}
                  </LbButton>
                  <LbButton
                    type="button"
                    variant="secondary"
                    disabled={procesando !== null}
                    onClick={() => void manejarDecision("OBSERVADO")}
                  >
                    {procesando === "OBSERVADO" ? "Observando..." : "Observar expediente"}
                  </LbButton>
                  <LbButton
                    type="button"
                    variant="secondary"
                    className="lb-cm-btn-danger"
                    disabled={procesando !== null}
                    onClick={() => void manejarDecision("RECHAZADO")}
                  >
                    {procesando === "RECHAZADO" ? "Rechazando..." : "Rechazar alta"}
                  </LbButton>
                </>
              ) : null}
            </div>
          ) : null}
        </form>
      </section>
    </div>
  );
}
