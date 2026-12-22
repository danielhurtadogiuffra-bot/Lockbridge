"use client";

import { type ChangeEvent, type FormEvent, useState } from "react";
import { LbAlert, LbBadge, LbButton, type LbBadgeVariant } from "@/components/ui";
import {
  type EstadoIdentidadInversionistaDTO,
  type EstadoIdentidadPublico,
  type EstadoRevisionPublico,
  formatearFechaHoraCumplimiento,
} from "@/lib/cumplimiento";

interface IdentidadClientProps {
  estadoInicial: EstadoIdentidadInversionistaDTO;
}

function varianteIdentidad(estado: EstadoIdentidadPublico): LbBadgeVariant {
  switch (estado) {
    case "VERIFICADA":
      return "success";
    case "EN_VERIFICACION":
      return "info";
    case "REQUIERE_NUEVA_CARGA":
      return "warning";
    case "NO_INICIADA":
      return "neutral";
  }
}

function varianteRevision(estado: EstadoRevisionPublico): LbBadgeVariant {
  switch (estado) {
    case "APROBADA":
      return "success";
    case "EN_REVISION":
      return "info";
    case "OBSERVADA":
      return "warning";
    case "RECHAZADA":
      return "danger";
    case "NO_INICIADA":
      return "neutral";
  }
}

function resumirNombreArchivo(archivo: File | null): string | null {
  if (!archivo) {
    return null;
  }
  const kb = (archivo.size / 1024).toFixed(1);
  return `${archivo.name} · ${kb} KB`;
}

export function IdentidadClient({ estadoInicial }: IdentidadClientProps) {
  const [estado, setEstado] = useState<EstadoIdentidadInversionistaDTO>(estadoInicial);
  const [dniAnverso, setDniAnverso] = useState<File | null>(null);
  const [dniReverso, setDniReverso] = useState<File | null>(null);
  const [selfiePruebaVida, setSelfiePruebaVida] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const yaAprobado = estado.estadoAlta === "APROBADO";
  const bloqueadoPorRequisitos = !estado.correoVerificado || !estado.fichaCompleta;
  const formularioHabilitado = estado.puedeEnviarIdentidad && !enviando;

  const evidenciaCargada = (tipo: "DNI_ANVERSO" | "DNI_REVERSO" | "SELFIE_PRUEBA_VIDA") =>
    estado.evidenciasCargadas.find((item) => item.tipo === tipo)?.cargada ?? false;

  function manejarSeleccion(
    setter: (archivo: File | null) => void,
    evento: ChangeEvent<HTMLInputElement>,
  ) {
    setError(null);
    setExito(null);
    const archivo = evento.target.files?.[0] ?? null;
    setter(archivo);
  }

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setExito(null);

    if (!dniAnverso || !dniReverso || !selfiePruebaVida) {
      setError(
        "Adjunta las tres imágenes solicitadas: DNI anverso, DNI reverso y selfie con prueba de vida.",
      );
      return;
    }

    const formData = new FormData();
    formData.append("dniAnverso", dniAnverso);
    formData.append("dniReverso", dniReverso);
    formData.append("selfiePruebaVida", selfiePruebaVida);

    setEnviando(true);
    try {
      const respuesta = await fetch("/inversionista/identidad/api", {
        method: "POST",
        body: formData,
      });
      const json = (await respuesta.json()) as {
        datos?: EstadoIdentidadInversionistaDTO;
        error?: string;
      };
      if (!respuesta.ok || !json.datos) {
        setError(json.error ?? "No se pudo completar la validación de identidad.");
        return;
      }
      setEstado(json.datos);
      setDniAnverso(null);
      setDniReverso(null);
      setSelfiePruebaVida(null);
      setExito(
        "Recibimos tus imágenes y actualizamos el estado de tu expediente para revisión de cumplimiento.",
      );
    } catch {
      setError("No se pudo conectar con el servidor. Intenta nuevamente.");
    } finally {
      setEnviando(false);
    }
  }

  const tarjetasArchivo = [
    {
      id: "ev-dni-anverso",
      titulo: "DNI anverso",
      ayuda: "JPG, PNG, WEBP o PDF · máx. 5 MB",
      accept: "image/jpeg,image/png,image/webp,application/pdf",
      capture: undefined,
      archivo: dniAnverso,
      cargadoServidor: evidenciaCargada("DNI_ANVERSO"),
      onChange: (ev: ChangeEvent<HTMLInputElement>) => manejarSeleccion(setDniAnverso, ev),
    },
    {
      id: "ev-dni-reverso",
      titulo: "DNI reverso",
      ayuda: "JPG, PNG, WEBP o PDF · máx. 5 MB",
      accept: "image/jpeg,image/png,image/webp,application/pdf",
      capture: undefined,
      archivo: dniReverso,
      cargadoServidor: evidenciaCargada("DNI_REVERSO"),
      onChange: (ev: ChangeEvent<HTMLInputElement>) => manejarSeleccion(setDniReverso, ev),
    },
    {
      id: "ev-selfie",
      titulo: "Selfie con prueba de vida",
      ayuda: "JPG, PNG o WEBP · máx. 5 MB",
      accept: "image/jpeg,image/png,image/webp",
      capture: "user" as const,
      archivo: selfiePruebaVida,
      cargadoServidor: evidenciaCargada("SELFIE_PRUEBA_VIDA"),
      onChange: (ev: ChangeEvent<HTMLInputElement>) => manejarSeleccion(setSelfiePruebaVida, ev),
    },
  ];

  return (
    <div className="lb-id-page">
      <section className="lb-id-card lb-id-card--accent" aria-labelledby="lb-id-validacion-titulo">
        <div className="lb-id-card-top">
          <div className="lb-id-card-head">
            <span className="lb-id-eyebrow">Apertura de cuenta · Paso de identidad</span>
            <h2 id="lb-id-validacion-titulo" className="lb-id-title">
              Valida tu identidad
            </h2>
            <p className="lb-id-subtitle">
              Carga la foto de tu documento y una selfie. Contrastamos tus datos con RENIEC y los
              resguardamos en almacenamiento privado.
            </p>
          </div>
          <LbBadge variant={varianteIdentidad(estado.estadoIdentidad)}>
            {estado.etiquetaIdentidad}
          </LbBadge>
        </div>

        {bloqueadoPorRequisitos ? (
          <LbAlert variant="warning" title="Completa los pasos previos en Mis datos">
            <p>
              Antes de validar tu identidad necesitas confirmar tu correo electrónico y guardar tus
              datos básicos en tu ficha de registro de cliente.
            </p>
            <div className="lb-id-actions">
              <LbButton href="/inversionista/mis-datos" variant="secondary" size="sm">
                Ir a Mis datos
              </LbButton>
            </div>
          </LbAlert>
        ) : null}

        {estado.estadoIdentidad === "VERIFICADA" ? (
          <div className="lb-id-confirm" role="status" aria-live="polite">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lb-id-confirm-icon"
              aria-hidden="true"
            >
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <div className="lb-id-confirm-copy">
              <span className="lb-id-confirm-title">Identidad validada</span>
              <span className="lb-id-confirm-desc">
                {estado.fechaUltimaValidacion
                  ? `Validación registrada el ${formatearFechaHoraCumplimiento(estado.fechaUltimaValidacion)}.`
                  : "Validación registrada correctamente."}
              </span>
            </div>
          </div>
        ) : null}

        {estado.estadoIdentidad === "REQUIERE_NUEVA_CARGA" ? (
          <LbAlert variant="warning" title="Necesitamos nuevas imágenes">
            No pudimos concluir la validación con las imágenes anteriores. Vuelve a cargar fotos
            nítidas y bien iluminadas de tu documento y una selfie frontal.
          </LbAlert>
        ) : null}

        {estado.observacionPublica ? (
          <LbAlert
            variant={estado.revisionEstado === "RECHAZADA" ? "danger" : "warning"}
            title="Mensaje del equipo de cumplimiento"
          >
            {estado.observacionPublica}
          </LbAlert>
        ) : null}

        <form onSubmit={manejarEnvio} noValidate className="lb-id-page">
          <div className="lb-id-upload-grid">
            {tarjetasArchivo.map((item) => {
              const listo = Boolean(item.archivo) || item.cargadoServidor;
              const resumenLocal = resumirNombreArchivo(item.archivo);
              return (
                <label
                  key={item.id}
                  htmlFor={item.id}
                  className={listo ? "lb-id-dropzone lb-id-dropzone--loaded" : "lb-id-dropzone"}
                >
                  <input
                    id={item.id}
                    name={item.id}
                    type="file"
                    accept={item.accept}
                    capture={item.capture}
                    disabled={!formularioHabilitado}
                    className="lb-id-file-input"
                    onChange={item.onChange}
                    aria-label={`Subir ${item.titulo}`}
                  />
                  <span className="lb-id-dropzone-title">{item.titulo}</span>
                  {resumenLocal ? (
                    <>
                      <span className="lb-id-dropzone-status">Listo para enviar</span>
                      <span className="lb-id-dropzone-meta">{resumenLocal}</span>
                    </>
                  ) : item.cargadoServidor ? (
                    <>
                      <span className="lb-id-dropzone-status">Cargado</span>
                      <span className="lb-id-dropzone-meta">
                        {yaAprobado ? "Archivo registrado" : "Puedes reemplazarlo si lo necesitas"}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="lb-id-dropzone-status lb-id-dropzone-status--pending">
                        Seleccionar archivo
                      </span>
                      <span className="lb-id-dropzone-meta">{item.ayuda}</span>
                    </>
                  )}
                </label>
              );
            })}
          </div>

          {error ? (
            <LbAlert variant="danger" title="No se enviaron las evidencias">
              {error}
            </LbAlert>
          ) : null}

          {exito ? (
            <LbAlert variant="success" title="Evidencias registradas">
              {exito}
            </LbAlert>
          ) : null}

          <div className="lb-id-actions">
            {!yaAprobado ? (
              <LbButton type="submit" variant="accent" disabled={!formularioHabilitado}>
                {enviando
                  ? "Validando identidad..."
                  : estado.identidadEnviada
                    ? "Volver a validar identidad"
                    : "Validar identidad"}
              </LbButton>
            ) : null}
            <LbButton href="/inversionista/mis-datos" variant="secondary">
              Volver a Mis datos
            </LbButton>
          </div>
          <p className="lb-id-note">
            Solo solicitamos la información necesaria para cumplir la verificación de identidad y
            debida diligencia. La plataforma no recibe ni custodia dinero.
          </p>
        </form>
      </section>

      <section className="lb-id-card" aria-labelledby="lb-id-revision-titulo">
        <div className="lb-id-card-top">
          <div className="lb-id-card-head">
            <span className="lb-id-eyebrow">Seguimiento</span>
            <h2 id="lb-id-revision-titulo" className="lb-id-title">
              Revisión de cumplimiento
            </h2>
            <p className="lb-id-subtitle">
              Nuestro equipo de cumplimiento revisa tu expediente antes de activar tu condición de
              partícipe. Suele completarse en menos de 24 horas hábiles.
            </p>
          </div>
          <LbBadge variant={varianteRevision(estado.revisionEstado)}>
            {estado.etiquetaRevision}
          </LbBadge>
        </div>

        <div className="lb-id-checklist" role="list" aria-label="Estado de revisión de alta">
          <div className="lb-id-check-row" role="listitem">
            <span>Validación de identidad</span>
            <LbBadge variant={varianteIdentidad(estado.estadoIdentidad)}>
              {estado.etiquetaIdentidad}
            </LbBadge>
          </div>
          <div className="lb-id-check-row" role="listitem">
            <span>Revisión del expediente</span>
            <LbBadge variant={varianteRevision(estado.revisionEstado)}>
              {estado.etiquetaRevision}
            </LbBadge>
          </div>
          <div className="lb-id-check-row" role="listitem">
            <span>Estado general de tu alta</span>
            <LbBadge variant={estado.estadoAlta === "APROBADO" ? "success" : "info"}>
              {estado.etiquetaEstadoAlta}
            </LbBadge>
          </div>
        </div>
      </section>
    </div>
  );
}
