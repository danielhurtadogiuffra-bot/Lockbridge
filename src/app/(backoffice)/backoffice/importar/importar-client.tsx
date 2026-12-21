"use client";

import Link from "next/link";
import { type ChangeEvent, type DragEvent, useId, useState } from "react";
import type { MonedaCodigo } from "@/lib/fondos/types";
import type {
  CampoImportacion,
  ResultadoImportacionDTO,
  VistaPreviaImportacionDTO,
} from "@/server/importacion/types";

interface ColumnaGuia {
  campo: CampoImportacion;
  etiqueta: string;
  requerido: boolean;
  descripcion: string;
  ejemplo: string;
  variantes: string[];
}

interface FondoDisponible {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
}

interface ImportarClientProps {
  rolLabel: string;
  fondosPermitidos: FondoDisponible[];
  esAdmin: boolean;
  columnasGuia: ColumnaGuia[];
  tamanoMaximoMb: number;
}

type PasoImportacion = "cargar" | "vista_previa" | "resultado";

function formatearTamano(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function etiquetaCampo(campo: CampoImportacion, columnasGuia: ColumnaGuia[]): string {
  return columnasGuia.find((item) => item.campo === campo)?.etiqueta ?? campo;
}

function etiquetaTipoPersona(tipo: "NATURAL" | "JURIDICA"): string {
  return tipo === "JURIDICA" ? "Persona jurídica" : "Persona natural";
}

function formatearFechaHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(fecha);
}

export function ImportarClient({
  rolLabel,
  fondosPermitidos,
  esAdmin,
  columnasGuia,
  tamanoMaximoMb,
}: ImportarClientProps) {
  const inputId = useId();
  const [paso, setPaso] = useState<PasoImportacion>("cargar");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<VistaPreviaImportacionDTO | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacionDTO | null>(null);

  function seleccionarArchivo(candidato: File | null) {
    setErrorGeneral(null);
    if (!candidato) {
      setArchivo(null);
      return;
    }
    if (!candidato.name.toLowerCase().endsWith(".xlsx")) {
      setArchivo(null);
      setErrorGeneral("Solo se admiten archivos Excel en formato .xlsx.");
      return;
    }
    setArchivo(candidato);
  }

  function manejarCambioInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    seleccionarArchivo(file);
  }

  function manejarDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setArrastrando(true);
  }

  function manejarDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setArrastrando(false);
  }

  function manejarDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setArrastrando(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    seleccionarArchivo(file);
  }

  async function manejarPrevisualizar() {
    if (!archivo) {
      setErrorGeneral("Selecciona un archivo .xlsx antes de continuar.");
      return;
    }

    setCargando(true);
    setErrorGeneral(null);

    try {
      const formData = new FormData();
      formData.append("archivo", archivo);

      const respuesta = await fetch("/backoffice/importar/api/previsualizar", {
        method: "POST",
        body: formData,
      });

      const payload = (await respuesta.json()) as VistaPreviaImportacionDTO & {
        error?: string;
      };

      if (!respuesta.ok) {
        setErrorGeneral(payload.error ?? "No se pudo previsualizar el archivo.");
        return;
      }

      setVistaPrevia(payload);
      setPaso("vista_previa");
    } catch {
      setErrorGeneral("No se pudo conectar con el servidor para validar el archivo.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarConfirmar() {
    if (!archivo || !vistaPrevia) {
      return;
    }

    setCargando(true);
    setErrorGeneral(null);

    try {
      const formData = new FormData();
      formData.append("archivo", archivo);

      const respuesta = await fetch("/backoffice/importar/api/confirmar", {
        method: "POST",
        body: formData,
      });

      const payload = (await respuesta.json()) as ResultadoImportacionDTO & {
        error?: string;
        vistaPrevia?: VistaPreviaImportacionDTO;
      };

      if (!respuesta.ok) {
        if (payload.vistaPrevia) {
          setVistaPrevia(payload.vistaPrevia);
        }
        setErrorGeneral(
          payload.error ?? "No se pudo confirmar la importación. No se guardó ningún registro.",
        );
        return;
      }

      setResultado(payload);
      setPaso("resultado");
    } catch {
      setErrorGeneral("No se pudo completar la confirmación. Verifica la conexión y reintenta.");
    } finally {
      setCargando(false);
    }
  }

  function reiniciarFlujo() {
    setArchivo(null);
    setVistaPrevia(null);
    setResultado(null);
    setErrorGeneral(null);
    setPaso("cargar");
  }

  const puedeConfirmar =
    vistaPrevia !== null &&
    vistaPrevia.columnasFaltantes.length === 0 &&
    vistaPrevia.resumen.totalConError === 0 &&
    vistaPrevia.resumen.totalValidas > 0 &&
    !cargando;

  return (
    <>
      <ol className="lb-imp-stepper" aria-label="Pasos de importación">
        <li
          className={`lb-imp-step ${
            paso === "cargar" ? "lb-imp-step--active" : "lb-imp-step--done"
          }`}
        >
          <span className="lb-imp-step-num" aria-hidden="true">
            1
          </span>
          <span>Cargar archivo Excel</span>
        </li>
        <li
          className={`lb-imp-step ${
            paso === "vista_previa"
              ? "lb-imp-step--active"
              : paso === "resultado"
                ? "lb-imp-step--done"
                : ""
          }`}
        >
          <span className="lb-imp-step-num" aria-hidden="true">
            2
          </span>
          <span>Vista previa y validación</span>
        </li>
        <li className={`lb-imp-step ${paso === "resultado" ? "lb-imp-step--active" : ""}`}>
          <span className="lb-imp-step-num" aria-hidden="true">
            3
          </span>
          <span>Resultado de la carga</span>
        </li>
      </ol>

      {!esAdmin && fondosPermitidos.length === 0 && (
        <div className="lb-imp-alert lb-imp-alert--warning" role="status">
          <strong>Sin fondos asignados.</strong> Tu cuenta ({rolLabel}) no tiene fondos habilitados
          para administración. Solicita la asignación a un administrador antes de confirmar una
          importación.
        </div>
      )}

      {errorGeneral && (
        <div className="lb-imp-alert lb-imp-alert--error" role="alert">
          {errorGeneral}
        </div>
      )}

      {paso === "cargar" && (
        <section className="lb-imp-card" aria-labelledby="titulo-carga">
          <div className="lb-imp-card-header">
            <div>
              <h2 id="titulo-carga" className="lb-imp-card-title">
                Paso 1 · Selecciona el archivo del tracker
              </h2>
              <p className="lb-imp-card-desc">
                Sube el libro en formato .xlsx (máximo {tamanoMaximoMb} MB). La validación no
                modifica ningún dato hasta que confirmes la carga.
              </p>
            </div>
            <span className="lb-imp-badge lb-imp-badge--info">{rolLabel}</span>
          </div>

          <div
            className={`lb-imp-dropzone ${arrastrando ? "lb-imp-dropzone--drag" : ""}`}
            onDragOver={manejarDragOver}
            onDragLeave={manejarDragLeave}
            onDrop={manejarDrop}
          >
            <label htmlFor={inputId} className="lb-imp-file-label">
              Archivo Excel (.xlsx)
            </label>
            <input
              id={inputId}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="lb-imp-file-input"
              onChange={manejarCambioInput}
              disabled={cargando}
            />
            {archivo ? (
              <span className="lb-imp-file-meta">
                Archivo listo: <strong>{archivo.name}</strong> ({formatearTamano(archivo.size)})
              </span>
            ) : (
              <span className="lb-imp-file-meta">
                Arrastra y suelta el archivo aquí o usa el selector superior.
              </span>
            )}
          </div>

          {fondosPermitidos.length > 0 && (
            <div>
              <p className="lb-imp-card-desc">Fondos habilitados para tu cuenta:</p>
              <div className="lb-imp-chips" style={{ marginTop: "var(--space-2)" }}>
                {fondosPermitidos.map((fondo) => (
                  <span key={fondo.id} className="lb-imp-chip">
                    {fondo.codigo} · {fondo.moneda}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="lb-imp-actions">
            <button
              type="button"
              className="lb-imp-btn"
              onClick={manejarPrevisualizar}
              disabled={!archivo || cargando}
            >
              {cargando ? "Validando archivo..." : "Previsualizar archivo"}
            </button>
            <Link href="/backoffice" className="lb-imp-btn lb-imp-btn--secondary">
              Volver a Backoffice
            </Link>
          </div>

          <details className="lb-imp-details">
            <summary className="lb-imp-summary">Ver columnas esperadas en el Excel</summary>
            <div className="lb-imp-details-body lb-imp-table-wrap">
              <table className="lb-imp-table">
                <thead>
                  <tr>
                    <th>Columna</th>
                    <th>Obligatoria</th>
                    <th>Descripción</th>
                    <th>Ejemplo</th>
                    <th>Encabezados aceptados</th>
                  </tr>
                </thead>
                <tbody>
                  {columnasGuia.map((col) => (
                    <tr key={col.campo}>
                      <td className="lb-imp-cell-nowrap">
                        <strong>{col.etiqueta}</strong>
                      </td>
                      <td>
                        <span
                          className={`lb-imp-badge ${
                            col.requerido ? "lb-imp-badge--info" : "lb-imp-badge--gold"
                          }`}
                        >
                          {col.requerido ? "Requerida" : "Opcional"}
                        </span>
                      </td>
                      <td>{col.descripcion}</td>
                      <td className="lb-imp-cell-nowrap">{col.ejemplo}</td>
                      <td>{col.variantes.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}

      {paso === "vista_previa" && vistaPrevia && (
        <section className="lb-imp-card" aria-labelledby="titulo-preview">
          <div className="lb-imp-card-header">
            <div>
              <h2 id="titulo-preview" className="lb-imp-card-title">
                Paso 2 · Vista previa de validación
              </h2>
              <p className="lb-imp-card-desc">
                Archivo: <strong>{vistaPrevia.nombreArchivo}</strong> · Hoja:{" "}
                <strong>{vistaPrevia.nombreHoja}</strong>
              </p>
            </div>
            <span className="lb-imp-badge lb-imp-badge--info">Sin cambios en base de datos</span>
          </div>

          <div className="lb-imp-kpi-grid">
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Total de filas</span>
              <span className="lb-imp-kpi-value">{vistaPrevia.resumen.totalFilas}</span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Filas válidas</span>
              <span className="lb-imp-kpi-value lb-imp-kpi-value--success">
                {vistaPrevia.resumen.totalValidas}
              </span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Filas con error</span>
              <span
                className={`lb-imp-kpi-value ${
                  vistaPrevia.resumen.totalConError > 0 ? "lb-imp-kpi-value--danger" : ""
                }`}
              >
                {vistaPrevia.resumen.totalConError}
              </span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Partícipes únicos</span>
              <span className="lb-imp-kpi-value">{vistaPrevia.resumen.participesUnicos}</span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Total aportes válidos</span>
              {vistaPrevia.resumen.montoTotalPorMoneda.length === 0 ? (
                <span className="lb-imp-kpi-sub">Sin aportes válidos</span>
              ) : (
                vistaPrevia.resumen.montoTotalPorMoneda.map((total) => (
                  <span key={total.moneda} className="lb-imp-kpi-sub">
                    <strong>
                      {total.moneda} {total.monto}
                    </strong>
                  </span>
                ))
              )}
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Cuotas totales</span>
              <span className="lb-imp-kpi-sub">
                <strong>{vistaPrevia.resumen.cuotasTotales}</strong>
              </span>
            </div>
          </div>

          {vistaPrevia.columnasFaltantes.length > 0 && (
            <div className="lb-imp-alert lb-imp-alert--error" role="alert">
              <strong>Columnas requeridas faltantes:</strong>{" "}
              {vistaPrevia.columnasFaltantes
                .map((campo) => etiquetaCampo(campo, columnasGuia))
                .join(", ")}
              . Corrige los encabezados del archivo y vuelve a cargarlo.
            </div>
          )}

          {vistaPrevia.resumen.totalConError > 0 ? (
            <div className="lb-imp-alert lb-imp-alert--error" role="alert">
              <strong>Carga bloqueada (todo o nada).</strong> Se detectaron{" "}
              {vistaPrevia.resumen.totalConError} fila(s) con observaciones. Corrige el archivo
              Excel y vuelve a cargarlo; no se insertará ningún registro mientras existan errores.
            </div>
          ) : vistaPrevia.resumen.totalValidas > 0 && vistaPrevia.columnasFaltantes.length === 0 ? (
            <div className="lb-imp-alert lb-imp-alert--success" role="status">
              <strong>Validación conforme.</strong> Todas las filas cumplen las reglas de formato,
              moneda y consistencia. Puedes confirmar la importación en una sola transacción.
            </div>
          ) : (
            <div className="lb-imp-alert lb-imp-alert--warning" role="status">
              El archivo no contiene filas de datos válidas para importar.
            </div>
          )}

          {vistaPrevia.filasConError.length > 0 && (
            <div>
              <h3 className="lb-imp-card-title" style={{ marginBottom: "var(--space-3)" }}>
                Filas con error ({vistaPrevia.filasConError.length})
              </h3>
              <div className="lb-imp-table-wrap">
                <table className="lb-imp-table">
                  <thead>
                    <tr>
                      <th>Fila</th>
                      <th>Código fondo</th>
                      <th>Correo</th>
                      <th>Estado</th>
                      <th>Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vistaPrevia.filasConError.map((fila) => (
                      <tr key={`err-${fila.numeroFila}`}>
                        <td className="lb-imp-cell-num">{fila.numeroFila}</td>
                        <td className="lb-imp-cell-nowrap">{fila.codigoFondo ?? "—"}</td>
                        <td className="lb-imp-cell-nowrap">{fila.correoParticipe ?? "—"}</td>
                        <td>
                          <span className="lb-imp-badge lb-imp-badge--err">Error</span>
                        </td>
                        <td className="lb-imp-cell-motivo">{fila.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {vistaPrevia.filasValidas.length > 0 && (
            <div>
              <h3 className="lb-imp-card-title" style={{ marginBottom: "var(--space-3)" }}>
                Filas válidas ({vistaPrevia.filasValidas.length})
              </h3>
              <div className="lb-imp-table-wrap">
                <table className="lb-imp-table">
                  <thead>
                    <tr>
                      <th>Fila</th>
                      <th>Fondo</th>
                      <th>Partícipe</th>
                      <th>Fecha</th>
                      <th>Moneda</th>
                      <th className="lb-imp-cell-num">Monto aporte</th>
                      <th className="lb-imp-cell-num">Valor cuota</th>
                      <th className="lb-imp-cell-num">Cuotas emitidas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vistaPrevia.filasValidas.map((fila) => (
                      <tr key={`ok-${fila.numeroFila}`}>
                        <td className="lb-imp-cell-num">{fila.numeroFila}</td>
                        <td className="lb-imp-cell-nowrap">
                          <strong>{fila.codigoFondo}</strong>
                          <span className="lb-imp-cell-sub">{fila.nombreFondo}</span>
                        </td>
                        <td>
                          <strong>{fila.nombreParticipe}</strong>
                          <span className="lb-imp-cell-sub">
                            {etiquetaTipoPersona(fila.tipoPersona)} · {fila.documentoEnmascarado}
                          </span>
                          <span className="lb-imp-cell-sub">{fila.correoParticipe}</span>
                        </td>
                        <td className="lb-imp-cell-nowrap">{fila.fechaIso}</td>
                        <td className="lb-imp-cell-nowrap">{fila.moneda}</td>
                        <td className="lb-imp-cell-num">{fila.montoAporte}</td>
                        <td className="lb-imp-cell-num">{fila.valorCuota}</td>
                        <td className="lb-imp-cell-num">
                          {fila.cuotasEmitidas}
                          {fila.cuotasCalculadas && (
                            <span className="lb-imp-cell-sub">
                              <span className="lb-imp-badge lb-imp-badge--gold">Calculada</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="lb-imp-actions">
            <button
              type="button"
              className="lb-imp-btn"
              onClick={manejarConfirmar}
              disabled={!puedeConfirmar}
            >
              {cargando ? "Confirmando importación..." : "Confirmar importación"}
            </button>
            <button
              type="button"
              className="lb-imp-btn lb-imp-btn--secondary"
              onClick={reiniciarFlujo}
              disabled={cargando}
            >
              Cambiar archivo
            </button>
          </div>
        </section>
      )}

      {paso === "resultado" && resultado && (
        <section className="lb-imp-card" aria-labelledby="titulo-resultado">
          <div className="lb-imp-card-header">
            <div>
              <h2 id="titulo-resultado" className="lb-imp-card-title">
                Paso 3 · Importación completada
              </h2>
              <p className="lb-imp-card-desc">
                La transacción finalizó correctamente y quedó registrada en auditoría.
              </p>
            </div>
            <span className="lb-imp-badge lb-imp-badge--ok">Confirmada</span>
          </div>

          <div className="lb-imp-alert lb-imp-alert--success" role="status">
            <strong>Registro de auditoría creado ({resultado.accionAuditoria}).</strong> Reimportar
            este mismo archivo no duplicará partícipes, suscripciones, valores cuota ni aportes.
          </div>

          <div className="lb-imp-kpi-grid">
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Filas procesadas</span>
              <span className="lb-imp-kpi-value">{resultado.conteos.filasProcesadas}</span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Partícipes</span>
              <span className="lb-imp-kpi-value">{resultado.conteos.participesCreados}</span>
              <span className="lb-imp-kpi-sub">
                creados · {resultado.conteos.participesActualizados} actualizados
              </span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Valores cuota</span>
              <span className="lb-imp-kpi-value">{resultado.conteos.valoresCuotaCreados}</span>
              <span className="lb-imp-kpi-sub">
                creados · {resultado.conteos.valoresCuotaActualizados} actualizados
              </span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Suscripciones</span>
              <span className="lb-imp-kpi-value">{resultado.conteos.suscripcionesCreadas}</span>
              <span className="lb-imp-kpi-sub">
                creadas · {resultado.conteos.suscripcionesActualizadas} actualizadas
              </span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Aportes creados</span>
              <span className="lb-imp-kpi-value lb-imp-kpi-value--success">
                {resultado.conteos.aportesCreados}
              </span>
            </div>
            <div className="lb-imp-kpi">
              <span className="lb-imp-kpi-label">Aportes omitidos</span>
              <span className="lb-imp-kpi-value">{resultado.conteos.aportesOmitidos}</span>
              <span className="lb-imp-kpi-sub">ya registrados previamente</span>
            </div>
          </div>

          <div className="lb-imp-meta-grid">
            <div className="lb-imp-meta-item">
              <span className="lb-imp-meta-label">Archivo procesado</span>
              <span className="lb-imp-meta-value">
                {resultado.nombreArchivo} (hoja {resultado.nombreHoja})
              </span>
            </div>
            <div className="lb-imp-meta-item">
              <span className="lb-imp-meta-label">Fondos incluidos</span>
              <span className="lb-imp-meta-value">{resultado.fondosProcesados.join(", ")}</span>
            </div>
            <div className="lb-imp-meta-item">
              <span className="lb-imp-meta-label">Fecha de proceso</span>
              <span className="lb-imp-meta-value">
                {formatearFechaHora(resultado.fechaProceso)}
              </span>
            </div>
          </div>

          <div className="lb-imp-actions">
            <button type="button" className="lb-imp-btn" onClick={reiniciarFlujo}>
              Importar otro archivo
            </button>
            <Link href="/backoffice" className="lb-imp-btn lb-imp-btn--secondary">
              Volver a Backoffice
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
