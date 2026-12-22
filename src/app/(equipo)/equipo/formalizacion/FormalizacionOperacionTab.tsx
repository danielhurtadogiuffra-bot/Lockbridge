"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatearFechaCorta,
  formatearMontoOriginacion,
  formatearTamanoArchivo,
  porcentajeSeguro,
} from "@/components/equipo";
import { LbAlert, LbBadge, LbButton, type LbBadgeVariant } from "@/components/ui";
import {
  ESTADOS_ITEM_FORMALIZACION,
  ETIQUETA_ESTADO_FORMALIZACION,
  ETIQUETA_TIPO_OPERACION_FORMALIZACION,
  ETIQUETA_VIA_FORMALIZACION,
  TEXTO_DESEMBOLSO_BLOQUEADO,
  TEXTO_EN_SUPERVISION,
  VIAS_FORMALIZACION,
  type EstadoItemFormalizacionCodigo,
  type ViaFormalizacionCodigo,
} from "@/lib/formalizacion";
import type {
  ItemFormalizacionDTO,
  VistaFormalizacionOperacionDTO,
} from "@/server/formalizacion/types";
import "./formalizacion.css";

export interface FormalizacionOperacionTabProps {
  operacionId: string;
  vistaInicial?: VistaFormalizacionOperacionDTO | null;
  onVistaActualizada?: (vista: VistaFormalizacionOperacionDTO) => void;
  onEtapaActualizada?: () => void;
}

function varianteEstadoItem(estado: EstadoItemFormalizacionCodigo): LbBadgeVariant {
  switch (estado) {
    case "FIRMADO":
      return "success";
    case "EN_FIRMA":
      return "warning";
    case "BORRADOR":
      return "info";
    case "PENDIENTE":
    case "NO_APLICA":
      return "neutral";
  }
}

function convertirIsoADateInput(iso: string | null | undefined): string {
  if (!iso) {
    return "2027-01-08";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "2027-01-08";
  }
  return fecha.toISOString().slice(0, 10);
}

function convertirIsoADateTimeLocalLima(iso: string | null | undefined): string {
  if (!iso) {
    return "";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "";
  }
  // Ajuste fijo America/Lima (UTC-5, sin horario de verano)
  const limaMs = fecha.getTime() - 5 * 60 * 60 * 1000;
  return new Date(limaMs).toISOString().slice(0, 16);
}

function formatearFechaHoraLima(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Lima",
  }).format(fecha);
}

function hoyLimaDateInput(): string {
  const limaMs = Date.now() - 5 * 60 * 60 * 1000;
  return new Date(limaMs).toISOString().slice(0, 10);
}

/**
 * Pestaña y panel reutilizable de formalización por tipo de operación:
 * checklist editable con adjuntos, cita en notaría y registro de desembolso.
 */
export function FormalizacionOperacionTab({
  operacionId,
  vistaInicial = null,
  onVistaActualizada,
  onEtapaActualizada,
}: FormalizacionOperacionTabProps) {
  const router = useRouter();
  const [vista, setVista] = useState<VistaFormalizacionOperacionDTO | null>(vistaInicial);
  const [cargando, setCargando] = useState(!vistaInicial);
  const [ocupado, setOcupado] = useState(false);
  const [subiendoItemId, setSubiendoItemId] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{
    tipo: "success" | "danger" | "warning" | "info";
    texto: string;
  } | null>(null);

  // Estado edición de ítem
  const [itemEditandoId, setItemEditandoId] = useState<string | null>(null);
  const [editEstado, setEditEstado] = useState<EstadoItemFormalizacionCodigo>("PENDIENTE");
  const [editVia, setEditVia] = useState<ViaFormalizacionCodigo>("FIRMA_ELECTRONICA");
  const [editFirmantes, setEditFirmantes] = useState("");
  const [editNotas, setEditNotas] = useState("");

  // Estado cita en notaría
  const [editandoNotaria, setEditandoNotaria] = useState(false);
  const [notariaNombre, setNotariaNombre] = useState(vistaInicial?.expediente?.notariaNombre ?? "");
  const [notariaFecha, setNotariaFecha] = useState(
    convertirIsoADateTimeLocalLima(vistaInicial?.expediente?.citaNotariaFecha),
  );
  const [notariaFirmantes, setNotariaFirmantes] = useState(
    vistaInicial?.expediente?.citaNotariaFirmantes ?? "",
  );
  const [notariaNotas, setNotariaNotas] = useState(
    vistaInicial?.expediente?.citaNotariaNotas ?? "",
  );

  // Estado formulario de desembolso
  const [desCuentaId, setDesCuentaId] = useState(() => {
    if (!vistaInicial) return "";
    const coincidente = vistaInicial.cuentasFondo.find(
      (c) => c.moneda === vistaInicial.operacion.moneda,
    );
    return coincidente?.id ?? vistaInicial.cuentasFondo[0]?.id ?? "";
  });
  const [desFecha, setDesFecha] = useState(hoyLimaDateInput);
  const [desMonto, setDesMonto] = useState(vistaInicial?.operacion.monto ?? "");
  const [desReferencia, setDesReferencia] = useState("");
  const [desNotas, setDesNotas] = useState("");

  const sincronizarFormularios = useCallback((nuevaVista: VistaFormalizacionOperacionDTO) => {
    setNotariaNombre(nuevaVista.expediente?.notariaNombre ?? "");
    setNotariaFecha(convertirIsoADateTimeLocalLima(nuevaVista.expediente?.citaNotariaFecha));
    setNotariaFirmantes(nuevaVista.expediente?.citaNotariaFirmantes ?? "");
    setNotariaNotas(nuevaVista.expediente?.citaNotariaNotas ?? "");
    setDesMonto((actual) => actual || nuevaVista.operacion.monto);
    setDesCuentaId((actual) => {
      if (actual && nuevaVista.cuentasFondo.some((c) => c.id === actual)) {
        return actual;
      }
      const coincidente = nuevaVista.cuentasFondo.find(
        (c) => c.moneda === nuevaVista.operacion.moneda,
      );
      return coincidente?.id ?? nuevaVista.cuentasFondo[0]?.id ?? "";
    });
  }, []);

  const aplicarVista = useCallback(
    (nuevaVista: VistaFormalizacionOperacionDTO) => {
      setVista(nuevaVista);
      sincronizarFormularios(nuevaVista);
      onVistaActualizada?.(nuevaVista);
    },
    [onVistaActualizada, sincronizarFormularios],
  );

  useEffect(() => {
    if (vistaInicial) {
      return;
    }
    let vigente = true;
    fetch(`/equipo/formalizacion/api/operaciones/${encodeURIComponent(operacionId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json();
        if (!vigente) {
          return;
        }
        if (!res.ok) {
          setMensaje({
            tipo: "danger",
            texto: data?.error ?? "No se pudo cargar la información de formalización.",
          });
          setVista(null);
          return;
        }
        const cargada = data as VistaFormalizacionOperacionDTO;
        setVista(cargada);
        sincronizarFormularios(cargada);
      })
      .catch(() => {
        if (!vigente) {
          return;
        }
        setMensaje({
          tipo: "danger",
          texto: "Error de conexión al consultar la formalización.",
        });
      })
      .finally(() => {
        if (vigente) {
          setCargando(false);
        }
      });

    return () => {
      vigente = false;
    };
  }, [operacionId, vistaInicial, sincronizarFormularios]);

  function abrirEditorItem(item: ItemFormalizacionDTO) {
    setMensaje(null);
    setItemEditandoId(item.id);
    setEditEstado(item.estado);
    setEditVia(item.via);
    setEditFirmantes(item.firmantes);
    setEditNotas(item.notas ?? "");
  }

  async function guardarItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!itemEditandoId) {
      return;
    }
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/formalizacion/api/items/${encodeURIComponent(itemEditandoId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            estado: editEstado,
            via: editVia,
            firmantes: editFirmantes,
            notas: editNotas,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo actualizar el ítem de formalización.",
        });
        return;
      }
      aplicarVista(data as VistaFormalizacionOperacionDTO);
      setItemEditandoId(null);
      setMensaje({ tipo: "success", texto: "Ítem de formalización actualizado." });
      router.refresh();
    } catch {
      setMensaje({
        tipo: "danger",
        texto: "Error de conexión al guardar el ítem de formalización.",
      });
    } finally {
      setOcupado(false);
    }
  }

  async function subirDocumentoItem(item: ItemFormalizacionDTO, archivo: File | null) {
    if (!archivo) {
      return;
    }
    setMensaje(null);
    setSubiendoItemId(item.id);
    try {
      const fd = new FormData();
      fd.set("archivo", archivo);
      const res = await fetch(
        `/equipo/formalizacion/api/items/${encodeURIComponent(item.id)}/documento`,
        {
          method: "POST",
          body: fd,
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo subir el documento de respaldo.",
        });
        return;
      }
      aplicarVista(data as VistaFormalizacionOperacionDTO);
      setMensaje({
        tipo: "success",
        texto: `Documento adjuntado en "${item.nombre}".`,
      });
      router.refresh();
    } catch {
      setMensaje({
        tipo: "danger",
        texto: "Error de conexión al adjuntar el documento.",
      });
    } finally {
      setSubiendoItemId(null);
    }
  }

  async function guardarNotaria(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/formalizacion/api/operaciones/${encodeURIComponent(operacionId)}/notaria`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notariaNombre,
            citaNotariaFecha: notariaFecha,
            citaNotariaFirmantes: notariaFirmantes,
            citaNotariaNotas: notariaNotas,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo guardar la cita en notaría.",
        });
        return;
      }
      aplicarVista(data as VistaFormalizacionOperacionDTO);
      setEditandoNotaria(false);
      setMensaje({ tipo: "success", texto: "Cita en notaría guardada." });
      router.refresh();
    } catch {
      setMensaje({
        tipo: "danger",
        texto: "Error de conexión al guardar la cita en notaría.",
      });
    } finally {
      setOcupado(false);
    }
  }

  async function registrarDesembolso(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vista) {
      return;
    }
    setMensaje(null);
    setOcupado(true);
    try {
      const res = await fetch(
        `/equipo/formalizacion/api/operaciones/${encodeURIComponent(operacionId)}/desembolso`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cuentaFondoId: desCuentaId,
            fecha: desFecha,
            monto: desMonto,
            moneda: vista.operacion.moneda,
            referenciaBancaria: desReferencia,
            notas: desNotas,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setMensaje({
          tipo: "danger",
          texto: data?.error ?? "No se pudo registrar el desembolso.",
        });
        return;
      }
      aplicarVista(data as VistaFormalizacionOperacionDTO);
      setDesReferencia("");
      setDesNotas("");
      setMensaje({
        tipo: "success",
        texto: "Desembolso registrado. La operación pasó a En supervisión.",
      });
      onEtapaActualizada?.();
      router.refresh();
    } catch {
      setMensaje({
        tipo: "danger",
        texto: "Error de conexión al registrar el desembolso.",
      });
    } finally {
      setOcupado(false);
    }
  }

  if (cargando) {
    return (
      <div className="lb-fm-card">
        <p className="lb-fm-card-sub">Cargando checklist de formalización...</p>
      </div>
    );
  }

  if (!vista) {
    return (
      <LbAlert variant="danger" title="Formalización no disponible">
        {mensaje?.texto ?? "No se pudo consultar la formalización de esta operación."}
      </LbAlert>
    );
  }

  const itemEditando = itemEditandoId
    ? (vista.items.find((item) => item.id === itemEditandoId) ?? null)
    : null;
  const pct = porcentajeSeguro(vista.progreso.completos, vista.progreso.total);
  const cuentasMismaMoneda = vista.cuentasFondo.filter((c) => c.moneda === vista.operacion.moneda);
  const tieneCita = Boolean(vista.expediente?.citaNotariaFecha && vista.expediente?.notariaNombre);
  const mostrarFormNotaria = vista.puedeEditar && (editandoNotaria || !tieneCita);

  return (
    <div className="lb-fm-stack">
      {mensaje ? <LbAlert variant={mensaje.tipo}>{mensaje.texto}</LbAlert> : null}

      <div className="lb-fm-type-banner">
        <strong>{ETIQUETA_TIPO_OPERACION_FORMALIZACION[vista.operacion.tipo]}.</strong>{" "}
        {vista.descripcionTipo} El checklist de formalización depende de este tipo.
      </div>

      {vista.estadoSupervision ? (
        <LbAlert variant="success" title={TEXTO_EN_SUPERVISION}>
          La operación ya fue desembolsada y se encuentra en etapa Desembolsado (vigente).
        </LbAlert>
      ) : null}

      {vista.alertaCambioTipo ? (
        <LbAlert variant="warning" title="Revisión de plantilla">
          {vista.alertaCambioTipo}
        </LbAlert>
      ) : null}

      {!vista.estadoSupervision && !vista.puedeEditarPorRol ? (
        <LbAlert variant="info" title="Vista de solo lectura">
          Tu rol permite consultar el checklist, los documentos y la cita en notaría sin realizar
          cambios.
        </LbAlert>
      ) : null}

      {!vista.estadoSupervision && vista.puedeEditarPorRol && vista.motivoSoloLectura ? (
        <LbAlert variant="warning" title="Formalización aún no habilitada para edición">
          {vista.motivoSoloLectura}
        </LbAlert>
      ) : null}

      {vista.actaVigente ? (
        <LbAlert
          variant={vista.actaVigente.resultado === "RECHAZADO" ? "danger" : "info"}
          title={`Acta de comité ${vista.actaVigente.codigoActa}`}
        >
          Resultado:{" "}
          {vista.actaVigente.resultado === "APROBADO"
            ? "Aprobado"
            : vista.actaVigente.resultado === "APROBADO_CON_CONDICIONES"
              ? "Aprobado con condiciones"
              : "Rechazado"}
          {vista.actaVigente.condiciones
            ? `. Condiciones registradas: ${vista.actaVigente.condiciones}`
            : "."}
        </LbAlert>
      ) : null}

      <section className="lb-fm-card lb-fm-checklist-card" aria-labelledby="fm-checklist-heading">
        <div className="lb-fm-checklist-card-header">
          <h3 id="fm-checklist-heading" className="lb-fm-card-title">
            Checklist de formalización · {vista.progreso.completos} de {vista.progreso.total}{" "}
            completos
          </h3>
          <span className="lb-fm-dl-label">
            {vista.progreso.opcionalesTotal > 0
              ? `${vista.progreso.obligatoriosCompletos} de ${vista.progreso.obligatoriosTotal} obligatorios firmados`
              : `${pct} % completado`}
          </span>
        </div>

        <div className="lb-fm-checklist-head" aria-hidden="true">
          <span>Documento o requisito</span>
          <span>Vía</span>
          <span>Estado</span>
          <span className="lb-fm-checklist-head-right">Acciones</span>
        </div>

        <ul className="lb-fm-checklist-list" aria-label="Requisitos de formalización">
          {vista.items.map((item) => (
            <li key={item.id} className="lb-fm-checklist-row" data-checklist-item={item.id}>
              <div className="lb-fm-checklist-cell">
                <div className="lb-fm-item-name">
                  {item.nombre}{" "}
                  {item.esOpcional ? <span className="lb-fm-dl-label">(opcional)</span> : null}
                </div>
                <div className="lb-fm-checklist-firmantes">Firmantes: {item.firmantes}</div>
                {item.documento ? (
                  <div className="lb-fm-item-meta">
                    <a
                      href={`/equipo/formalizacion/api/documentos/${encodeURIComponent(item.documento.id)}/descargar`}
                      className="lb-fm-link"
                    >
                      {item.documento.nombreArchivo} (v{item.documento.version})
                    </a>
                    <span>· {formatearTamanoArchivo(item.documento.tamanoBytes)}</span>
                  </div>
                ) : null}
                {item.notas ? <div className="lb-fm-item-note">{item.notas}</div> : null}
              </div>

              <div className="lb-fm-checklist-cell">{ETIQUETA_VIA_FORMALIZACION[item.via]}</div>

              <div className="lb-fm-checklist-cell">
                <LbBadge variant={varianteEstadoItem(item.estado)}>
                  {ETIQUETA_ESTADO_FORMALIZACION[item.estado]}
                </LbBadge>
              </div>

              <div className="lb-fm-checklist-cell lb-fm-checklist-actions">
                {vista.puedeEditar ? (
                  <>
                    <LbButton
                      variant="secondary"
                      size="sm"
                      disabled={ocupado || subiendoItemId === item.id}
                      onClick={() => abrirEditorItem(item)}
                    >
                      Editar
                    </LbButton>
                    <label
                      className={
                        subiendoItemId === item.id
                          ? "lb-fm-upload-label lb-fm-upload-label--disabled"
                          : "lb-fm-upload-label"
                      }
                    >
                      {subiendoItemId === item.id
                        ? "Subiendo..."
                        : item.documento
                          ? "Reemplazar"
                          : "Subir"}
                      <input
                        type="file"
                        className="lb-fm-sr-input"
                        accept=".pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg"
                        disabled={subiendoItemId === item.id}
                        aria-label={`Adjuntar documento para ${item.nombre}`}
                        onChange={(e) => {
                          const archivo = e.target.files?.[0] ?? null;
                          e.target.value = "";
                          void subirDocumentoItem(item, archivo);
                        }}
                      />
                    </label>
                  </>
                ) : item.documento ? (
                  <a
                    href={`/equipo/formalizacion/api/documentos/${encodeURIComponent(item.documento.id)}/descargar`}
                    className="lb-fm-link"
                  >
                    Descargar
                  </a>
                ) : (
                  <span className="lb-fm-dl-label">—</span>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="lb-fm-checklist-card-footer">
          <div className="lb-fm-progress-wrap">
            <div
              className="lb-fm-progress-track"
              role="progressbar"
              aria-valuenow={vista.progreso.completos}
              aria-valuemin={0}
              aria-valuemax={Math.max(1, vista.progreso.total)}
              aria-label="Avance del checklist de formalización"
            >
              <div
                className={
                  vista.progreso.todosCompletos
                    ? "lb-fm-progress-fill lb-fm-progress-fill--done"
                    : "lb-fm-progress-fill"
                }
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="lb-fm-card-sub">
              {vista.desembolso
                ? "Todos los requisitos están completos. Desembolso registrado."
                : vista.progreso.todosCompletos
                  ? "Todos los requisitos están completos. Puedes registrar el desembolso."
                  : `${vista.progreso.pendientes} ${vista.progreso.pendientes === 1 ? "requisito pendiente" : "requisitos pendientes"}.`}
            </span>
          </div>
        </div>
      </section>

      {itemEditando && vista.puedeEditar ? (
        <form className="lb-fm-editor" onSubmit={guardarItem} aria-label="Editar requisito">
          <div className="lb-fm-row-between">
            <div>
              <p className="lb-fm-eyebrow">Editar ítem</p>
              <h3 className="lb-fm-card-title">{itemEditando.nombre}</h3>
            </div>
            <LbBadge variant={varianteEstadoItem(itemEditando.estado)}>
              {ETIQUETA_ESTADO_FORMALIZACION[itemEditando.estado]}
            </LbBadge>
          </div>
          <div className="lb-fm-form-grid">
            <label className="lb-fm-label" htmlFor="fm-item-estado">
              Estado
              <select
                id="fm-item-estado"
                className="lb-fm-select"
                value={editEstado}
                onChange={(e) => setEditEstado(e.target.value as EstadoItemFormalizacionCodigo)}
              >
                {ESTADOS_ITEM_FORMALIZACION.filter(
                  (estado) => estado !== "NO_APLICA" || itemEditando.esOpcional,
                ).map((estado) => (
                  <option key={estado} value={estado}>
                    {ETIQUETA_ESTADO_FORMALIZACION[estado]}
                  </option>
                ))}
              </select>
            </label>
            <label className="lb-fm-label" htmlFor="fm-item-via">
              Vía
              <select
                id="fm-item-via"
                className="lb-fm-select"
                value={editVia}
                onChange={(e) => setEditVia(e.target.value as ViaFormalizacionCodigo)}
              >
                {VIAS_FORMALIZACION.map((via) => (
                  <option key={via} value={via}>
                    {ETIQUETA_VIA_FORMALIZACION[via]}
                  </option>
                ))}
              </select>
            </label>
            <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-item-firmantes">
              Firmantes o responsable
              <input
                id="fm-item-firmantes"
                type="text"
                className="lb-fm-input"
                value={editFirmantes}
                onChange={(e) => setEditFirmantes(e.target.value)}
                required
                maxLength={160}
              />
            </label>
            <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-item-notas">
              Notas (opcional)
              <textarea
                id="fm-item-notas"
                className="lb-fm-textarea"
                value={editNotas}
                onChange={(e) => setEditNotas(e.target.value)}
                maxLength={600}
                placeholder="Observaciones, número de partida o detalle del testimonio..."
              />
            </label>
          </div>
          <div className="lb-fm-actions">
            <LbButton type="submit" variant="primary" size="sm" disabled={ocupado}>
              Guardar ítem
            </LbButton>
            <LbButton
              variant="ghost"
              size="sm"
              disabled={ocupado}
              onClick={() => setItemEditandoId(null)}
            >
              Cancelar
            </LbButton>
          </div>
        </form>
      ) : null}

      <div className="lb-fm-two-col">
        <section className="lb-fm-card" aria-labelledby="fm-notaria-heading">
          <div className="lb-fm-row-between">
            <div>
              <p className="lb-fm-eyebrow">Coordinación legal</p>
              <h3 id="fm-notaria-heading" className="lb-fm-card-title">
                {tieneCita && vista.expediente?.citaNotariaFecha
                  ? `Notaría · ${formatearFechaHoraLima(vista.expediente.citaNotariaFecha)}`
                  : "Cita en notaría"}
              </h3>
            </div>
            {vista.puedeEditar && tieneCita && !editandoNotaria ? (
              <LbButton variant="secondary" size="sm" onClick={() => setEditandoNotaria(true)}>
                Editar cita
              </LbButton>
            ) : null}
          </div>

          {tieneCita && !mostrarFormNotaria && vista.expediente ? (
            <dl className="lb-fm-dl">
              <div className="lb-fm-dl-item">
                <dt className="lb-fm-dl-label">Notaría</dt>
                <dd className="lb-fm-dl-value">{vista.expediente.notariaNombre}</dd>
              </div>
              <div className="lb-fm-dl-item">
                <dt className="lb-fm-dl-label">Firmantes</dt>
                <dd className="lb-fm-dl-value">{vista.expediente.citaNotariaFirmantes}</dd>
              </div>
              {vista.expediente.citaNotariaNotas ? (
                <div className="lb-fm-dl-item">
                  <dt className="lb-fm-dl-label">Notas</dt>
                  <dd className="lb-fm-dl-value">{vista.expediente.citaNotariaNotas}</dd>
                </div>
              ) : null}
            </dl>
          ) : !vista.puedeEditar ? (
            <p className="lb-fm-card-sub">
              Aún no se ha programado la cita en notaría para esta operación.
            </p>
          ) : null}

          {mostrarFormNotaria ? (
            <form className="lb-fm-form-grid" onSubmit={guardarNotaria}>
              <label className="lb-fm-label" htmlFor="fm-notaria-nombre">
                Notaría
                <input
                  id="fm-notaria-nombre"
                  type="text"
                  className="lb-fm-input"
                  value={notariaNombre}
                  onChange={(e) => setNotariaNombre(e.target.value)}
                  required
                  placeholder="Notaría Paino"
                />
              </label>
              <label className="lb-fm-label" htmlFor="fm-notaria-fecha">
                Fecha y hora (Lima)
                <input
                  id="fm-notaria-fecha"
                  type="datetime-local"
                  className="lb-fm-input"
                  value={notariaFecha}
                  onChange={(e) => setNotariaFecha(e.target.value)}
                  required
                />
              </label>
              <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-notaria-firmantes">
                Firmantes
                <input
                  id="fm-notaria-firmantes"
                  type="text"
                  className="lb-fm-input"
                  value={notariaFirmantes}
                  onChange={(e) => setNotariaFirmantes(e.target.value)}
                  required
                  placeholder="Representantes legales de Lockbridge y del originador"
                />
              </label>
              <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-notaria-notas">
                Notas (opcional)
                <textarea
                  id="fm-notaria-notas"
                  className="lb-fm-textarea"
                  value={notariaNotas}
                  onChange={(e) => setNotariaNotas(e.target.value)}
                  placeholder="El testimonio se sube al expediente al concluir la firma."
                />
              </label>
              <div className="lb-fm-actions lb-fm-span-2">
                <LbButton type="submit" variant="primary" size="sm" disabled={ocupado}>
                  Guardar cita en notaría
                </LbButton>
                {tieneCita ? (
                  <LbButton
                    variant="ghost"
                    size="sm"
                    disabled={ocupado}
                    onClick={() => setEditandoNotaria(false)}
                  >
                    Cancelar
                  </LbButton>
                ) : null}
              </div>
            </form>
          ) : null}
        </section>

        {vista.desembolso ? (
          <section
            className="lb-fm-card lb-fm-card--supervision"
            aria-labelledby="fm-desembolso-heading"
          >
            <div className="lb-fm-row-between">
              <div>
                <p className="lb-fm-eyebrow">Desembolso registrado</p>
                <h3 id="fm-desembolso-heading" className="lb-fm-card-title">
                  {formatearMontoOriginacion(vista.desembolso.monto, vista.desembolso.moneda)}
                </h3>
              </div>
              <LbBadge variant="success">{TEXTO_EN_SUPERVISION}</LbBadge>
            </div>
            <dl className="lb-fm-dl">
              <div className="lb-fm-dl-item">
                <dt className="lb-fm-dl-label">Fecha</dt>
                <dd className="lb-fm-dl-value">{formatearFechaCorta(vista.desembolso.fecha)}</dd>
              </div>
              <div className="lb-fm-dl-item">
                <dt className="lb-fm-dl-label">Cuenta del fondo</dt>
                <dd className="lb-fm-dl-value">
                  {vista.desembolso.cuentaFondo.numeroEnmascarado} ·{" "}
                  {vista.desembolso.cuentaFondo.moneda}
                </dd>
              </div>
              {vista.desembolso.referenciaBancaria ? (
                <div className="lb-fm-dl-item">
                  <dt className="lb-fm-dl-label">Referencia bancaria</dt>
                  <dd className="lb-fm-dl-value">{vista.desembolso.referenciaBancaria}</dd>
                </div>
              ) : null}
              <div className="lb-fm-dl-item">
                <dt className="lb-fm-dl-label">Registrado por</dt>
                <dd className="lb-fm-dl-value">{vista.desembolso.registradoPorCorreo}</dd>
              </div>
            </dl>
            {vista.desembolso.notas ? (
              <p className="lb-fm-card-sub">Notas: {vista.desembolso.notas}</p>
            ) : null}
          </section>
        ) : !vista.progreso.todosCompletos ? (
          <section
            className="lb-fm-card lb-fm-card--locked"
            aria-labelledby="fm-desembolso-heading"
          >
            <p className="lb-fm-eyebrow">Desembolso</p>
            <h3 id="fm-desembolso-heading" className="lb-fm-card-title">
              {TEXTO_DESEMBOLSO_BLOQUEADO}
            </h3>
            <p className="lb-fm-locked-text">
              Avance actual: {vista.progreso.completos} de {vista.progreso.total} completos. El
              formulario se habilitará cuando cada ítem obligatorio esté en estado Firmado y los
              opcionales en Firmado o No aplica.
            </p>
            {vista.progreso.faltantesNombres.length > 0 ? (
              <ul className="lb-fm-pending-list">
                {vista.progreso.faltantesNombres.slice(0, 5).map((nombre) => (
                  <li key={nombre}>{nombre}</li>
                ))}
                {vista.progreso.faltantesNombres.length > 5 ? (
                  <li>
                    Y {vista.progreso.faltantesNombres.length - 5}{" "}
                    {vista.progreso.faltantesNombres.length - 5 === 1 ? "ítem más" : "ítems más"}.
                  </li>
                ) : null}
              </ul>
            ) : null}
          </section>
        ) : (
          <section className="lb-fm-card" aria-labelledby="fm-desembolso-heading">
            <div>
              <p className="lb-fm-eyebrow">Checklist completo</p>
              <h3 id="fm-desembolso-heading" className="lb-fm-card-title">
                Registrar desembolso
              </h3>
              <p className="lb-fm-card-sub">
                El dinero sale directamente de la cuenta bancaria del fondo. Al registrar el
                desembolso la operación pasa a {TEXTO_EN_SUPERVISION}.
              </p>
            </div>

            {vista.puedeEditar ? (
              cuentasMismaMoneda.length === 0 ? (
                <LbAlert variant="warning" title="Sin cuenta bancaria en esta moneda">
                  El fondo no tiene registrada una cuenta bancaria en {vista.operacion.moneda} para
                  ejecutar el desembolso.
                </LbAlert>
              ) : (
                <form className="lb-fm-form-grid" onSubmit={registrarDesembolso}>
                  <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-des-cuenta">
                    Cuenta bancaria del fondo
                    <select
                      id="fm-des-cuenta"
                      className="lb-fm-select"
                      value={desCuentaId}
                      onChange={(e) => setDesCuentaId(e.target.value)}
                      required
                    >
                      {cuentasMismaMoneda.map((cuenta) => (
                        <option key={cuenta.id} value={cuenta.id}>
                          {cuenta.numeroEnmascarado} ({cuenta.moneda})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="lb-fm-label" htmlFor="fm-des-fecha">
                    Fecha de desembolso
                    <input
                      id="fm-des-fecha"
                      type="date"
                      className="lb-fm-input"
                      value={desFecha || convertirIsoADateInput(null)}
                      onChange={(e) => setDesFecha(e.target.value)}
                      required
                    />
                  </label>
                  <label className="lb-fm-label" htmlFor="fm-des-monto">
                    Monto ({vista.operacion.moneda})
                    <input
                      id="fm-des-monto"
                      type="text"
                      inputMode="decimal"
                      className="lb-fm-input"
                      value={desMonto}
                      onChange={(e) => setDesMonto(e.target.value)}
                      required
                      placeholder="1000000.00"
                    />
                  </label>
                  <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-des-ref">
                    Referencia bancaria (opcional)
                    <input
                      id="fm-des-ref"
                      type="text"
                      className="lb-fm-input"
                      value={desReferencia}
                      onChange={(e) => setDesReferencia(e.target.value)}
                      placeholder="Nro. de operación bancaria"
                      maxLength={120}
                    />
                  </label>
                  <label className="lb-fm-label lb-fm-span-2" htmlFor="fm-des-notas">
                    Notas (opcional)
                    <textarea
                      id="fm-des-notas"
                      className="lb-fm-textarea"
                      value={desNotas}
                      onChange={(e) => setDesNotas(e.target.value)}
                      maxLength={600}
                    />
                  </label>
                  <div className="lb-fm-actions lb-fm-span-2">
                    <LbButton type="submit" variant="accent" disabled={ocupado}>
                      Registrar desembolso
                    </LbButton>
                  </div>
                </form>
              )
            ) : (
              <p className="lb-fm-card-sub">
                El checklist está completo. Un usuario con rol de Inversiones o Administración puede
                registrar el desembolso.
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
