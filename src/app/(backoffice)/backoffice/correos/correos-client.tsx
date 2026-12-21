"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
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
  EnvioCorreoDTO,
  EstadoEnvioCorreoCodigo,
  PanelCorreosRespuesta,
  PlantillaCorreoCodigo,
  ResumenPlantillaCorreoDTO,
} from "@/lib/correo";

interface VistaPreviaCorreo {
  plantilla: PlantillaCorreoCodigo;
  titulo: string;
  asunto: string;
  html: string;
  texto: string;
}

interface DetalleEnvioRespuesta {
  envio: EnvioCorreoDTO;
  html: string | null;
  texto: string | null;
}

interface CorreosClientProps {
  panelInicial: PanelCorreosRespuesta;
  vistaPreviaInicial: VistaPreviaCorreo;
  correoUsuarioActual: string;
}

function formatearFechaHora(iso: string | null): string {
  if (!iso) {
    return "Sin envíos";
  }
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(iso))
    .replace(/\./g, "");
}

function formatearFechaCorta(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
  })
    .format(new Date(iso))
    .replace(/\./g, "");
}

function varianteEstadoEnvio(estado: EstadoEnvioCorreoCodigo): LbBadgeVariant {
  switch (estado) {
    case "ENVIADO":
      return "success";
    case "FALLIDO":
      return "danger";
    case "OMITIDO":
      return "warning";
  }
}

function etiquetaEstadoEnvio(estado: EstadoEnvioCorreoCodigo): string {
  switch (estado) {
    case "ENVIADO":
      return "Enviado";
    case "FALLIDO":
      return "Fallido";
    case "OMITIDO":
      return "Omitido";
  }
}

export function CorreosClient({
  panelInicial,
  vistaPreviaInicial,
  correoUsuarioActual,
}: CorreosClientProps) {
  const router = useRouter();
  const plantillas = panelInicial.plantillas;
  const envios = panelInicial.enviosRecientes;

  const [seleccionada, setSeleccionada] = useState<PlantillaCorreoCodigo>(
    vistaPreviaInicial.plantilla,
  );
  const [vistaPrevia, setVistaPrevia] = useState<VistaPreviaCorreo>(vistaPreviaInicial);
  const [modoVista, setModoVista] = useState<"html" | "texto">("html");
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [actualizandoRegla, setActualizandoRegla] = useState<PlantillaCorreoCodigo | null>(null);
  const [destinatarioPrueba, setDestinatarioPrueba] = useState(correoUsuarioActual);
  const [enviandoPrueba, setEnviandoPrueba] = useState(false);
  const [abriendoEnvioId, setAbriendoEnvioId] = useState<string | null>(null);
  const [envioDetalle, setEnvioDetalle] = useState<DetalleEnvioRespuesta | null>(null);
  const [cargandoDetalleId, setCargandoDetalleId] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  const plantillasActivas = useMemo(
    () => plantillas.filter((item) => item.activa).length,
    [plantillas],
  );

  const resumenEnvios = useMemo(() => {
    const enviados = Math.max(
      panelInicial.totalEnviados,
      envios.filter((item) => item.estado === "ENVIADO").length,
    );
    const abiertos = Math.max(
      panelInicial.totalAbiertos,
      envios.filter((item) => item.estado === "ENVIADO" && item.abiertoEn).length,
    );
    const tasa = enviados > 0 ? Math.round((abiertos / enviados) * 100) : null;
    return { enviados, abiertos, tasa };
  }, [envios, panelInicial.totalAbiertos, panelInicial.totalEnviados]);

  async function seleccionarPlantilla(codigo: PlantillaCorreoCodigo) {
    setSeleccionada(codigo);
    setEnvioDetalle(null);
    setMensajeError(null);
    setCargandoPreview(true);
    try {
      const respuesta = await fetch(
        `/backoffice/correos/api/preview?plantilla=${encodeURIComponent(codigo)}`,
      );
      const data = (await respuesta.json()) as VistaPreviaCorreo & { error?: string };
      if (!respuesta.ok) {
        setMensajeError(data.error ?? "No se pudo cargar la vista previa.");
        return;
      }
      setVistaPrevia(data);
    } catch {
      setMensajeError("No se pudo conectar con el servidor para cargar la vista previa.");
    } finally {
      setCargandoPreview(false);
    }
  }

  async function alternarRegla(item: ResumenPlantillaCorreoDTO) {
    if (item.obligatoria) return;
    setMensajeError(null);
    setMensajeExito(null);
    setActualizandoRegla(item.codigo);
    try {
      const nuevoEstado = !item.activa;
      const respuesta = await fetch("/backoffice/correos/api/reglas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plantilla: item.codigo, activa: nuevoEstado }),
      });
      const data = (await respuesta.json()) as { error?: string; activa?: boolean };
      if (!respuesta.ok) {
        setMensajeError(data.error ?? "No se pudo actualizar la regla de envío.");
        return;
      }
      setMensajeExito(
        `Regla "${item.titulo}" ${nuevoEstado ? "activada" : "pausada"} correctamente.`,
      );
      router.refresh();
    } catch {
      setMensajeError("No se pudo conectar con el servidor.");
    } finally {
      setActualizandoRegla(null);
    }
  }

  async function manejarEnvioPrueba(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeError(null);
    setMensajeExito(null);
    setEnviandoPrueba(true);
    try {
      const respuesta = await fetch("/backoffice/correos/api/prueba", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plantilla: seleccionada,
          destinatario: destinatarioPrueba,
        }),
      });
      const data = (await respuesta.json()) as {
        estado?: string;
        proveedor?: string;
        error?: string | null;
      };
      if (!respuesta.ok || data.estado !== "ENVIADO") {
        setMensajeError(data.error ?? "No se pudo enviar el correo de prueba.");
        return;
      }
      const sufijo =
        data.proveedor === "SIMULADO"
          ? " Se guardó en modo simulado en el historial."
          : " Se entregó al proveedor configurado (Resend).";
      setMensajeExito(`Correo de prueba enviado a ${destinatarioPrueba}.${sufijo}`);
      router.refresh();
    } catch {
      setMensajeError("No se pudo conectar con el servidor para enviar la prueba.");
    } finally {
      setEnviandoPrueba(false);
    }
  }

  async function marcarAbiertoSimulado(envio: EnvioCorreoDTO) {
    setMensajeError(null);
    setMensajeExito(null);
    setAbriendoEnvioId(envio.id);
    try {
      const respuesta = await fetch(
        `/backoffice/correos/api/envios/${encodeURIComponent(envio.id)}/abrir`,
        { method: "POST" },
      );
      const data = (await respuesta.json()) as { envio?: EnvioCorreoDTO; error?: string };
      if (!respuesta.ok || !data.envio) {
        setMensajeError(data.error ?? "No se pudo registrar la apertura simulada.");
        return;
      }
      setMensajeExito("Apertura simulada registrada en el historial y auditoría.");
      router.refresh();
    } catch {
      setMensajeError("No se pudo conectar con el servidor.");
    } finally {
      setAbriendoEnvioId(null);
    }
  }

  async function verDetalleEnvio(envioId: string) {
    setMensajeError(null);
    setCargandoDetalleId(envioId);
    try {
      const respuesta = await fetch(
        `/backoffice/correos/api/envios/${encodeURIComponent(envioId)}`,
      );
      const data = (await respuesta.json()) as DetalleEnvioRespuesta & { error?: string };
      if (!respuesta.ok) {
        setMensajeError(data.error ?? "No se pudo cargar el contenido del correo.");
        return;
      }
      setEnvioDetalle(data);
    } catch {
      setMensajeError("No se pudo conectar con el servidor.");
    } finally {
      setCargandoDetalleId(null);
    }
  }

  return (
    <div className="lb-mail-page">
      <LbSectionHeader
        eyebrow="Backoffice · Operación"
        title="Correos automáticos"
        description="Se envían al correo registrado de cada partícipe y siempre invitan a entrar al portal. El remitente y el proveedor se controlan por variables de entorno."
        actions={
          <LbBadge variant={panelInicial.proveedorActivo === "RESEND" ? "success" : "info"}>
            Proveedor: {panelInicial.proveedorActivo === "RESEND" ? "Resend" : "Simulado"}
          </LbBadge>
        }
      />

      <div className="lb-mail-kpis" aria-label="Indicadores de correos automáticos">
        <div className="lb-mail-kpi-card">
          <span className="lb-mail-kpi-label">Plantillas activas</span>
          <span className="lb-mail-kpi-value">
            {plantillasActivas} / {plantillas.length}
          </span>
          <span className="lb-mail-kpi-sub">Remitente configurado en entorno</span>
        </div>
        <div className="lb-mail-kpi-card">
          <span className="lb-mail-kpi-label">Envíos registrados</span>
          <span className="lb-mail-kpi-value">{resumenEnvios.enviados}</span>
          <span className="lb-mail-kpi-sub">Incluye pruebas y avisos automáticos</span>
        </div>
        <div className="lb-mail-kpi-card">
          <span className="lb-mail-kpi-label">Apertura registrada</span>
          <span className="lb-mail-kpi-value">
            {resumenEnvios.tasa !== null ? `${resumenEnvios.tasa} %` : "—"}
          </span>
          <span className="lb-mail-kpi-sub">{resumenEnvios.abiertos} abiertos</span>
        </div>
      </div>

      {panelInicial.proveedorActivo === "SIMULADO" ? (
        <LbAlert variant="info" title="Modo simulado activo">
          Los correos no salen a destinatarios reales: se guardan en la base de datos y puedes
          inspeccionarlos aquí. Para activar el envío real configura{" "}
          <code>CORREO_PROVEEDOR=resend</code> y <code>RESEND_API_KEY</code> en el entorno.
        </LbAlert>
      ) : null}

      {mensajeError ? (
        <LbAlert variant="danger" title="No se completó la acción">
          {mensajeError}
        </LbAlert>
      ) : null}

      {mensajeExito ? (
        <LbAlert variant="success" title="Actualización registrada">
          {mensajeExito}
        </LbAlert>
      ) : null}

      <div className="lb-mail-grid">
        <section className="lb-mail-card" aria-labelledby="lb-mail-rules-title">
          <div className="lb-mail-card-head">
            <h2 id="lb-mail-rules-title" className="lb-mail-card-title">
              Correos automáticos a partícipes
            </h2>
            <p className="lb-mail-card-sub">
              Selecciona una plantilla para ver su diseño de marca o enviar una prueba.
            </p>
          </div>

          <div className="lb-mail-rules-list">
            {plantillas.map((item) => {
              const esSeleccionada = item.codigo === seleccionada;
              const cargando = actualizandoRegla === item.codigo;
              return (
                <div
                  key={item.codigo}
                  className={
                    esSeleccionada ? "lb-mail-rule lb-mail-rule--selected" : "lb-mail-rule"
                  }
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.activa}
                    aria-label={
                      item.obligatoria
                        ? `${item.titulo} (obligatorio, siempre activo)`
                        : `${item.activa ? "Pausar" : "Activar"} ${item.titulo}`
                    }
                    disabled={item.obligatoria || cargando}
                    onClick={() => alternarRegla(item)}
                    className={item.activa ? "lb-mail-switch lb-mail-switch--on" : "lb-mail-switch"}
                  >
                    <span className="lb-mail-switch-knob" aria-hidden="true" />
                  </button>

                  <div className="lb-mail-rule-body">
                    <div className="lb-mail-rule-title-row">
                      <button
                        type="button"
                        className="lb-mail-rule-select"
                        onClick={() => seleccionarPlantilla(item.codigo)}
                      >
                        {item.titulo}
                      </button>
                      {item.obligatoria ? <LbBadge variant="neutral">Obligatorio</LbBadge> : null}
                      {!item.activa && !item.obligatoria ? (
                        <LbBadge variant="warning">Pausado</LbBadge>
                      ) : null}
                    </div>
                    <p className="lb-mail-rule-desc">
                      {item.frecuencia} · {item.descripcion}
                    </p>
                  </div>

                  <div className="lb-mail-rule-meta">
                    <span>Último: {formatearFechaCorta(item.ultimoEnvioEn)}</span>
                    <span>
                      Apertura: {item.tasaAperturaPct !== null ? `${item.tasaAperturaPct} %` : "—"}
                    </span>
                    <button
                      type="button"
                      className="lb-mail-preview-link"
                      onClick={() => seleccionarPlantilla(item.codigo)}
                    >
                      Vista previa
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lb-mail-preview-card" aria-labelledby="lb-mail-preview-title">
          <div className="lb-mail-preview-head">
            <div className="lb-mail-preview-heading">
              <h2 id="lb-mail-preview-title" className="lb-mail-card-title">
                Vista previa · {vistaPrevia.titulo}
              </h2>
              <p className="lb-mail-preview-subject">Asunto: {vistaPrevia.asunto}</p>
            </div>
            <div className="lb-mail-mode-switch" role="group" aria-label="Formato de vista previa">
              <button
                type="button"
                aria-pressed={modoVista === "html"}
                onClick={() => setModoVista("html")}
                className={
                  modoVista === "html"
                    ? "lb-mail-mode-btn lb-mail-mode-btn--active"
                    : "lb-mail-mode-btn"
                }
              >
                HTML
              </button>
              <button
                type="button"
                aria-pressed={modoVista === "texto"}
                onClick={() => setModoVista("texto")}
                className={
                  modoVista === "texto"
                    ? "lb-mail-mode-btn lb-mail-mode-btn--active"
                    : "lb-mail-mode-btn"
                }
              >
                Texto
              </button>
            </div>
          </div>

          <div className="lb-mail-preview-frame-wrap">
            {cargandoPreview ? (
              <p className="lb-mail-preview-loading">Cargando vista previa...</p>
            ) : modoVista === "html" ? (
              <iframe
                title={`Vista previa HTML de ${vistaPrevia.titulo}`}
                srcDoc={vistaPrevia.html}
                sandbox=""
                className="lb-mail-iframe"
              />
            ) : (
              <pre className="lb-mail-plain-preview">{vistaPrevia.texto}</pre>
            )}
          </div>

          <form className="lb-mail-test-form" onSubmit={manejarEnvioPrueba}>
            <LbField
              id="lb-mail-test-dest"
              label="Enviar prueba"
              type="email"
              value={destinatarioPrueba}
              onChange={(evento) => setDestinatarioPrueba(evento.target.value)}
              placeholder="nombre@ejemplo.pe"
              hint={
                panelInicial.proveedorActivo === "SIMULADO"
                  ? "Se registrará en el historial sin enviar correos externos."
                  : "Se enviará mediante Resend al correo indicado."
              }
              required
            />
            <LbButton type="submit" variant="primary" size="sm" disabled={enviandoPrueba}>
              {enviandoPrueba ? "Enviando..." : "Enviar prueba"}
            </LbButton>
          </form>
        </section>
      </div>

      {envioDetalle ? (
        <section className="lb-mail-card" aria-labelledby="lb-mail-detail-title">
          <div className="lb-mail-detail-head">
            <div>
              <h2 id="lb-mail-detail-title" className="lb-mail-card-title">
                Detalle del envío · {envioDetalle.envio.plantillaTitulo}
              </h2>
              <p className="lb-mail-card-sub">
                Para: {envioDetalle.envio.destinatario} · {envioDetalle.envio.asunto}
              </p>
            </div>
            <LbButton variant="secondary" size="sm" onClick={() => setEnvioDetalle(null)}>
              Cerrar
            </LbButton>
          </div>
          {envioDetalle.html ? (
            <iframe
              title={`Contenido enviado a ${envioDetalle.envio.destinatario}`}
              srcDoc={envioDetalle.html}
              sandbox=""
              className="lb-mail-iframe lb-mail-iframe--compact"
            />
          ) : (
            <p className="lb-mail-card-sub">
              Este registro no almacena cuerpo HTML (
              {envioDetalle.envio.errorDetalle ?? "sin detalle"}).
            </p>
          )}
        </section>
      ) : null}

      <section aria-label="Historial de envíos">
        <LbTable title="Historial de envíos" meta={`${envios.length} registros recientes`}>
          <LbTableHead>
            <tr>
              <LbTableHeaderCell>Fecha</LbTableHeaderCell>
              <LbTableHeaderCell>Plantilla</LbTableHeaderCell>
              <LbTableHeaderCell>Destinatario</LbTableHeaderCell>
              <LbTableHeaderCell>Proveedor</LbTableHeaderCell>
              <LbTableHeaderCell>Estado</LbTableHeaderCell>
              <LbTableHeaderCell>Apertura</LbTableHeaderCell>
              <LbTableHeaderCell align="right">Acciones</LbTableHeaderCell>
            </tr>
          </LbTableHead>
          <LbTableBody>
            {envios.length === 0 ? (
              <tr>
                <td colSpan={7} className="lb-table-empty">
                  Aún no hay envíos registrados. Usa Enviar prueba para generar el primero.
                </td>
              </tr>
            ) : (
              envios.map((envio) => (
                <LbTableRow key={envio.id}>
                  <LbTableCell>
                    {formatearFechaHora(envio.enviadoEn ?? envio.createdAt)}
                  </LbTableCell>
                  <LbTableCell wrap>
                    <strong>{envio.plantillaTitulo}</strong>
                    {envio.esPrueba ? (
                      <span className="lb-mail-cell-sub">Envío de prueba</span>
                    ) : null}
                  </LbTableCell>
                  <LbTableCell>{envio.destinatario}</LbTableCell>
                  <LbTableCell>{envio.proveedor === "RESEND" ? "Resend" : "Simulado"}</LbTableCell>
                  <LbTableCell>
                    <LbBadge variant={varianteEstadoEnvio(envio.estado)}>
                      {etiquetaEstadoEnvio(envio.estado)}
                    </LbBadge>
                  </LbTableCell>
                  <LbTableCell>
                    {envio.abiertoEn ? formatearFechaHora(envio.abiertoEn) : "—"}
                  </LbTableCell>
                  <LbTableCell align="right">
                    <div className="lb-mail-row-actions">
                      {envio.tieneHtml ? (
                        <LbButton
                          variant="ghost"
                          size="sm"
                          disabled={cargandoDetalleId === envio.id}
                          onClick={() => verDetalleEnvio(envio.id)}
                        >
                          {cargandoDetalleId === envio.id ? "Cargando..." : "Ver"}
                        </LbButton>
                      ) : null}
                      {envio.proveedor === "SIMULADO" &&
                      envio.estado === "ENVIADO" &&
                      !envio.abiertoEn ? (
                        <LbButton
                          variant="secondary"
                          size="sm"
                          disabled={abriendoEnvioId === envio.id}
                          onClick={() => marcarAbiertoSimulado(envio)}
                        >
                          {abriendoEnvioId === envio.id ? "Guardando..." : "Marcar abierto"}
                        </LbButton>
                      ) : null}
                    </div>
                  </LbTableCell>
                </LbTableRow>
              ))
            )}
          </LbTableBody>
        </LbTable>
      </section>
    </div>
  );
}
