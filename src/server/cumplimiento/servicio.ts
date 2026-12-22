import crypto from "node:crypto";
import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento/types";
import { ErrorProveedorIdentidad, type ProveedorIdentidad } from "../../integrations/identidad";
import { debeConfigurarSegundoFactor, esRolUsuario } from "../../lib/acceso";
import {
  type BandejaCumplimientoDTO,
  type DecisionCumplimiento,
  type DetalleExpedienteCumplimientoDTO,
  ETIQUETA_DECISION_CUMPLIMIENTO,
  ETIQUETA_LISTAS_CONTROL,
  ETIQUETA_NIVEL_RIESGO,
  ETIQUETA_PROVEEDOR_IDENTIDAD,
  ETIQUETA_RESULTADO_IDENTIDAD,
  ETIQUETA_TIPO_EVIDENCIA,
  ErrorCumplimiento,
  type EstadoIdentidadInversionistaDTO,
  type EvidenciaCumplimientoDTO,
  type ResumenRevisionCumplimientoDTO,
  enmascararDocumentoIdentidad,
  proyectarEstadoIdentidadInversionista,
  puedeTransicionarDecision,
  validarArchivoEvidencia,
  validarClaveRutaEvidencia,
  validarDecisionCumplimiento,
  validarEvaluacionPlaft,
} from "../../lib/cumplimiento";
import { ETIQUETA_ESTADO_ALTA } from "../../lib/registro/catalogos";
import { enmascararCuentaRegistro } from "../../lib/registro/formato";
import { calcularHashSha256, construirClaveEvidencia } from "./almacenamiento";
import type {
  ActorCumplimiento,
  EvidenciaIdentidadDb,
  FichaCumplimientoDb,
  RepositorioCumplimiento,
  ResultadoDescargaEvidencia,
  RevisionConRelacionesDb,
} from "./types";

export interface DependenciasServicioCumplimiento {
  repositorio: RepositorioCumplimiento;
  almacenamiento: AlmacenamientoArchivos;
  obtenerProveedor: () => ProveedorIdentidad;
  ahora?: () => Date;
  generarId?: () => string;
}

export interface ArchivoEvidenciaSubida {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}

function exigirActorInversionista(actor: ActorCumplimiento | null | undefined): ActorCumplimiento {
  if (!actor) {
    throw new ErrorCumplimiento("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  const rol = actor.rol;
  if (!esRolUsuario(rol) || rol !== "INVERSIONISTA") {
    throw new ErrorCumplimiento(
      "Esta pantalla está disponible únicamente para cuentas de inversionista.",
      "SIN_PERMISO",
      403,
    );
  }
  if (
    actor.requiereCambioClave ||
    debeConfigurarSegundoFactor({
      rol,
      twoFactorEnabled: actor.twoFactorEnabled,
      autenticadoConMicrosoft: actor.autenticadoConMicrosoft,
    })
  ) {
    throw new ErrorCumplimiento(
      "Completa primero la seguridad de tu cuenta antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function exigirActorCumplimiento(actor: ActorCumplimiento | null | undefined): ActorCumplimiento {
  if (!actor) {
    throw new ErrorCumplimiento("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  const rol = actor.rol;
  if (
    !esRolUsuario(rol) ||
    (rol !== "ADMIN" && rol !== "BACKOFFICE") ||
    actor.requiereCambioClave ||
    debeConfigurarSegundoFactor({
      rol,
      twoFactorEnabled: actor.twoFactorEnabled,
      autenticadoConMicrosoft: actor.autenticadoConMicrosoft,
    })
  ) {
    throw new ErrorCumplimiento(
      "Solo los usuarios con rol Administración o Backoffice y seguridad activa pueden acceder a cumplimiento.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function esFichaBasicaCompleta(ficha: FichaCumplimientoDb | null): boolean {
  if (!ficha) {
    return false;
  }
  const base = Boolean(
    ficha.tipoDocumento && ficha.numeroDocumento && ficha.nombres && ficha.apellidos,
  );
  if (!base) {
    return false;
  }
  if (ficha.tipoDocumento === "RUC" && !ficha.razonSocial) {
    return false;
  }
  return true;
}

function obtenerNombreSolicitante(ficha: FichaCumplimientoDb, nombreUsuario: string): string {
  if (ficha.tipoDocumento === "RUC" && ficha.razonSocial?.trim()) {
    return ficha.razonSocial.trim();
  }
  const compuesto = [ficha.nombres?.trim(), ficha.apellidos?.trim()].filter(Boolean).join(" ");
  return compuesto || nombreUsuario.trim();
}

function mapearEvidenciaDto(evidencia: EvidenciaIdentidadDb): EvidenciaCumplimientoDTO {
  const esImagen = evidencia.mimeType.toLowerCase().startsWith("image/");
  const urlBase = `/backoffice/cumplimiento/api/evidencias/${encodeURIComponent(evidencia.id)}`;
  return {
    id: evidencia.id,
    tipo: evidencia.tipo,
    etiqueta: ETIQUETA_TIPO_EVIDENCIA[evidencia.tipo],
    nombreArchivo: evidencia.nombreArchivo,
    mimeType: evidencia.mimeType,
    tamanoBytes: evidencia.tamanoBytes,
    hashSha256: evidencia.hashSha256,
    esImagenPrevisualizable: esImagen,
    urlDescarga: urlBase,
    urlVistaPrevia: esImagen ? `${urlBase}?modo=vista` : null,
    createdAt: evidencia.createdAt.toISOString(),
  };
}

function mapearResumenRevision(row: RevisionConRelacionesDb): ResumenRevisionCumplimientoDTO {
  const resultadoIdentidad = row.verificacion?.resultado ?? null;
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    solicitanteNombre: obtenerNombreSolicitante(row.fichaCliente, row.usuario.name),
    solicitanteCorreo: row.usuario.email,
    tipoDocumento: row.fichaCliente.tipoDocumento,
    documentoEnmascarado: enmascararDocumentoIdentidad(row.fichaCliente.numeroDocumento),
    estadoAlta: row.fichaCliente.estadoAlta,
    resultadoIdentidad,
    etiquetaIdentidad: resultadoIdentidad
      ? ETIQUETA_RESULTADO_IDENTIDAD[resultadoIdentidad]
      : "Sin enviar",
    listasControlResultado: row.listasControlResultado,
    etiquetaListasControl: ETIQUETA_LISTAS_CONTROL[row.listasControlResultado],
    esPepDeclarado: row.fichaCliente.esPep,
    esPepVerificado: row.esPepVerificado,
    nivelRiesgo: row.nivelRiesgo,
    etiquetaNivelRiesgo: ETIQUETA_NIVEL_RIESGO[row.nivelRiesgo],
    decision: row.decision,
    etiquetaDecision: ETIQUETA_DECISION_CUMPLIMIENTO[row.decision],
    revisorCorreo: row.revisorCorreo,
    revisadoEn: row.revisadoEn ? row.revisadoEn.toISOString() : null,
    participeCreadoId: row.participeCreadoId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapearDetalleExpediente(row: RevisionConRelacionesDb): DetalleExpedienteCumplimientoDTO {
  const verificacion = row.verificacion;
  const detalleInternoObj =
    verificacion?.detalleInterno &&
    typeof verificacion.detalleInterno === "object" &&
    !Array.isArray(verificacion.detalleInterno)
      ? (verificacion.detalleInterno as Record<string, unknown>)
      : null;

  return {
    id: row.id,
    usuarioId: row.usuarioId,
    fichaClienteId: row.fichaClienteId,
    solicitanteNombre: obtenerNombreSolicitante(row.fichaCliente, row.usuario.name),
    solicitanteCorreo: row.usuario.email,
    correoVerificado: row.usuario.emailVerified,
    ficha: {
      estadoAlta: row.fichaCliente.estadoAlta,
      etiquetaEstadoAlta: ETIQUETA_ESTADO_ALTA[row.fichaCliente.estadoAlta],
      tipoDocumento: row.fichaCliente.tipoDocumento,
      documentoEnmascarado: enmascararDocumentoIdentidad(row.fichaCliente.numeroDocumento),
      nombres: row.fichaCliente.nombres,
      apellidos: row.fichaCliente.apellidos,
      razonSocial: row.fichaCliente.razonSocial,
      telefono: row.fichaCliente.telefono,
      direccionCompleta: row.fichaCliente.direccionCompleta,
      distrito: row.fichaCliente.distrito,
      ciudad: row.fichaCliente.ciudad,
      ocupacion: row.fichaCliente.ocupacion,
      origenFondos: row.fichaCliente.origenFondos,
      origenFondosDetalle: row.fichaCliente.origenFondosDetalle,
      esPep: row.fichaCliente.esPep,
      pepDetalle: row.fichaCliente.pepDetalle,
      bancoPago: row.fichaCliente.bancoPago,
      tipoCuentaPago: row.fichaCliente.tipoCuentaPago,
      monedaCuentaPago: row.fichaCliente.monedaCuentaPago,
      cuentaEnmascarada: enmascararCuentaRegistro(row.fichaCliente.numeroCuentaPago),
      titularCuentaPago: row.fichaCliente.titularCuentaPago,
      titularidadConfirmada: row.fichaCliente.titularidadConfirmada,
      vigenteHasta: row.fichaCliente.vigenteHasta
        ? row.fichaCliente.vigenteHasta.toISOString()
        : null,
      enviadoRevisionEn: row.fichaCliente.enviadoRevisionEn
        ? row.fichaCliente.enviadoRevisionEn.toISOString()
        : null,
    },
    verificacion: verificacion
      ? {
          id: verificacion.id,
          proveedor: verificacion.proveedor,
          etiquetaProveedor: ETIQUETA_PROVEEDOR_IDENTIDAD[verificacion.proveedor],
          referenciaExterna: verificacion.referenciaExterna,
          resultado: verificacion.resultado,
          etiquetaResultado: ETIQUETA_RESULTADO_IDENTIDAD[verificacion.resultado],
          puntajeCoincidencia:
            verificacion.puntajeCoincidencia !== null
              ? verificacion.puntajeCoincidencia.toFixed(2)
              : null,
          documentoVigente: verificacion.documentoVigente,
          fechaValidacion: verificacion.fechaValidacion
            ? verificacion.fechaValidacion.toISOString()
            : null,
          detalleInterno: detalleInternoObj,
          evidencias: verificacion.evidencias.map(mapearEvidenciaDto),
          createdAt: verificacion.createdAt.toISOString(),
        }
      : null,
    evaluacion: {
      listasControlResultado: row.listasControlResultado,
      listasControlDetalle: row.listasControlDetalle,
      esPepVerificado: row.esPepVerificado,
      pepDetalleInterno: row.pepDetalleInterno,
      nivelRiesgo: row.nivelRiesgo,
      notasInternas: row.notasInternas,
      observacionPublica: row.observacionPublica,
    },
    decision: row.decision,
    etiquetaDecision: ETIQUETA_DECISION_CUMPLIMIENTO[row.decision],
    revisorId: row.revisorId,
    revisorCorreo: row.revisorCorreo,
    revisadoEn: row.revisadoEn ? row.revisadoEn.toISOString() : null,
    participeCreadoId: row.participeCreadoId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function crearServicioCumplimiento(deps: DependenciasServicioCumplimiento) {
  const ahora = deps.ahora ?? (() => new Date());
  const generarId = deps.generarId ?? (() => crypto.randomUUID());

  async function obtenerEstadoIdentidadInversionista(
    actorCrudo: ActorCumplimiento | null | undefined,
  ): Promise<EstadoIdentidadInversionistaDTO> {
    const actor = exigirActorInversionista(actorCrudo);
    const usuario = await deps.repositorio.buscarUsuarioPorId(actor.id);
    if (!usuario) {
      throw new ErrorCumplimiento("No se encontró tu cuenta.", "NO_ENCONTRADO", 404);
    }
    const ficha = await deps.repositorio.buscarFichaPorUsuarioId(actor.id);
    const verificacion = await deps.repositorio.buscarUltimaVerificacionPorUsuario(actor.id);
    const revision = ficha ? await deps.repositorio.buscarUltimaRevisionPorFicha(ficha.id) : null;

    const estadoAlta =
      ficha?.estadoAlta ?? (usuario.emailVerified ? "EN_COMPLETADO" : "CORREO_PENDIENTE");

    return proyectarEstadoIdentidadInversionista({
      correoVerificado: usuario.emailVerified,
      fichaCompleta: esFichaBasicaCompleta(ficha),
      estadoAlta,
      observacionCumplimientoFicha: ficha?.observacionCumplimiento ?? null,
      verificacion: verificacion
        ? {
            resultado: verificacion.resultado,
            fechaValidacion: verificacion.fechaValidacion,
            evidenciasTipos: verificacion.evidencias.map((ev) => ev.tipo),
          }
        : null,
      revision: revision
        ? {
            decision: revision.decision,
            observacionPublica: revision.observacionPublica,
          }
        : null,
    });
  }

  async function enviarVerificacionIdentidad(entrada: {
    actor: ActorCumplimiento | null | undefined;
    dniAnverso: ArchivoEvidenciaSubida;
    dniReverso: ArchivoEvidenciaSubida;
    selfiePruebaVida: ArchivoEvidenciaSubida;
    ipAddress?: string | null;
  }): Promise<EstadoIdentidadInversionistaDTO> {
    const actor = exigirActorInversionista(entrada.actor);

    const usuario = await deps.repositorio.buscarUsuarioPorId(actor.id);
    if (!usuario) {
      throw new ErrorCumplimiento("No se encontró tu cuenta.", "NO_ENCONTRADO", 404);
    }
    if (!usuario.emailVerified) {
      throw new ErrorCumplimiento(
        "Confirma primero tu correo electrónico antes de validar tu identidad.",
        "CORREO_NO_VERIFICADO",
        400,
      );
    }

    const ficha = await deps.repositorio.buscarFichaPorUsuarioId(actor.id);
    if (!ficha || !esFichaBasicaCompleta(ficha)) {
      throw new ErrorCumplimiento(
        "Completa primero tus datos básicos en Mis datos antes de cargar tus evidencias.",
        "FICHA_INCOMPLETA",
        400,
      );
    }

    if (ficha.estadoAlta === "APROBADO") {
      throw new ErrorCumplimiento(
        "Tu alta ya fue aprobada. No es necesario volver a enviar evidencias.",
        "ESTADO_INVALIDO",
        409,
      );
    }

    // Validación estricta de formato, firma mágica, tamaño (5 MB) y nombre seguro
    const evAnverso = validarArchivoEvidencia({ tipo: "DNI_ANVERSO", ...entrada.dniAnverso });
    const evReverso = validarArchivoEvidencia({ tipo: "DNI_REVERSO", ...entrada.dniReverso });
    const evSelfie = validarArchivoEvidencia({
      tipo: "SELFIE_PRUEBA_VIDA",
      ...entrada.selfiePruebaVida,
    });

    const verificacionId = `vid-${generarId()}`;
    const evidenciasValidadas = [evAnverso, evReverso, evSelfie];

    // Ejecuta proveedor activo (simulado o configurado vía IDENTIDAD_PROVEEDOR)
    let resultadoProveedor;
    try {
      const proveedor = deps.obtenerProveedor();
      resultadoProveedor = await proveedor.verificarIdentidad({
        solicitudId: verificacionId,
        usuarioId: usuario.id,
        tipoDocumento: ficha.tipoDocumento ?? "DNI",
        numeroDocumento: ficha.numeroDocumento ?? "",
        nombres: ficha.nombres ?? "",
        apellidos: ficha.apellidos ?? "",
        dniAnverso: {
          nombreArchivo: evAnverso.nombreArchivo,
          mimeType: evAnverso.mimeType,
          contenido: evAnverso.contenido,
        },
        dniReverso: {
          nombreArchivo: evReverso.nombreArchivo,
          mimeType: evReverso.mimeType,
          contenido: evReverso.contenido,
        },
        selfiePruebaVida: {
          nombreArchivo: evSelfie.nombreArchivo,
          mimeType: evSelfie.mimeType,
          contenido: evSelfie.contenido,
        },
      });
    } catch (error) {
      if (error instanceof ErrorProveedorIdentidad) {
        throw new ErrorCumplimiento(
          "El servicio de validación de identidad no está disponible en este momento.",
          "PROVEEDOR_ERROR",
          503,
        );
      }
      throw error;
    }

    // Almacenamiento privado fuera de public/ con SHA-256 por evidencia
    const guardadas = await Promise.all(
      evidenciasValidadas.map(async (ev) => {
        const hashSha256 = calcularHashSha256(ev.contenido);
        const clave = construirClaveEvidencia({
          verificacionId,
          tipo: ev.tipo,
          mimeType: ev.mimeType,
          sufijoUnico: generarId().slice(0, 12),
        });
        await deps.almacenamiento.guardar(clave, ev.contenido, ev.mimeType);
        return {
          tipo: ev.tipo,
          nombreArchivo: ev.nombreArchivo,
          mimeType: ev.mimeType,
          tamanoBytes: ev.tamanoBytes,
          ruta: clave,
          hashSha256,
        };
      }),
    );

    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      await tx.crearVerificacionIdentidad({
        id: verificacionId,
        usuarioId: usuario.id,
        fichaClienteId: ficha.id,
        proveedor: resultadoProveedor.proveedor,
        referenciaExterna: resultadoProveedor.referenciaExterna,
        resultado: resultadoProveedor.resultado,
        puntajeCoincidencia: resultadoProveedor.puntajeCoincidencia,
        documentoVigente: resultadoProveedor.documentoVigente,
        fechaValidacion: resultadoProveedor.fechaValidacion,
        detalleInterno: resultadoProveedor.detalleInterno,
      });

      const evidenciasAuditoria: { id: string; tipo: string; hashSha256: string }[] = [];
      for (const ev of guardadas) {
        const creada = await tx.crearEvidenciaIdentidad({
          verificacionId,
          tipo: ev.tipo,
          nombreArchivo: ev.nombreArchivo,
          mimeType: ev.mimeType,
          tamanoBytes: ev.tamanoBytes,
          ruta: ev.ruta,
          hashSha256: ev.hashSha256,
        });
        evidenciasAuditoria.push({
          id: creada.id,
          tipo: creada.tipo,
          hashSha256: creada.hashSha256,
        });
      }

      const revisionExistente = await tx.buscarUltimaRevisionPorFicha(ficha.id);
      let revisionId: string;
      if (
        revisionExistente &&
        (revisionExistente.decision === "PENDIENTE" || revisionExistente.decision === "OBSERVADO")
      ) {
        const actualizada = await tx.actualizarRevisionParaReenvio({
          revisionId: revisionExistente.id,
          verificacionId,
        });
        revisionId = actualizada.id;
      } else {
        const creada = await tx.crearRevisionCumplimiento({
          usuarioId: usuario.id,
          fichaClienteId: ficha.id,
          verificacionId,
        });
        revisionId = creada.id;
      }

      await tx.actualizarFichaEstadoAlta({
        fichaClienteId: ficha.id,
        estadoAlta: "PENDIENTE_VERIFICACION",
        enviadoRevisionEn: ficha.enviadoRevisionEn ?? momento,
        observacionCumplimiento: null,
      });

      // Solo IDs, proveedor, resultado y hashes. Nunca imágenes, DNI ni datos biométricos.
      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? usuario.email,
        action: "IDENTIDAD_VERIFICACION_ENVIADA",
        entityType: "verificacion_identidad",
        entityId: verificacionId,
        metadata: {
          fichaClienteId: ficha.id,
          revisionId,
          proveedor: resultadoProveedor.proveedor,
          resultado: resultadoProveedor.resultado,
          evidencias: evidenciasAuditoria,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    return obtenerEstadoIdentidadInversionista(actor);
  }

  async function listarBandeja(entrada: {
    actor: ActorCumplimiento | null | undefined;
    decision?: DecisionCumplimiento;
  }): Promise<BandejaCumplimientoDTO> {
    exigirActorCumplimiento(entrada.actor);
    const [rows, conteos] = await Promise.all([
      deps.repositorio.listarRevisiones(entrada.decision),
      deps.repositorio.contarRevisionesPorDecision(),
    ]);
    return {
      items: rows.map(mapearResumenRevision),
      conteos,
    };
  }

  async function obtenerExpediente(entrada: {
    actor: ActorCumplimiento | null | undefined;
    revisionId: string;
    ipAddress?: string | null;
  }): Promise<DetalleExpedienteCumplimientoDTO> {
    const actor = exigirActorCumplimiento(entrada.actor);
    const revision = await deps.repositorio.buscarRevisionConRelaciones(entrada.revisionId);
    if (!revision) {
      throw new ErrorCumplimiento(
        "No se encontró el expediente de cumplimiento solicitado.",
        "NO_ENCONTRADO",
        404,
      );
    }

    await deps.repositorio.registrarAuditoria({
      actorId: actor.id,
      actorEmail: actor.email ?? null,
      action: "CUMPLIMIENTO_EXPEDIENTE_CONSULTADO",
      entityType: "revision_cumplimiento",
      entityId: revision.id,
      metadata: {
        fichaClienteId: revision.fichaClienteId,
        verificacionId: revision.verificacionId,
        decision: revision.decision,
      },
      ipAddress: entrada.ipAddress ?? null,
    });

    return mapearDetalleExpediente(revision);
  }

  async function descargarEvidencia(entrada: {
    actor: ActorCumplimiento | null | undefined;
    evidenciaId: string;
    modoVista?: boolean;
    ipAddress?: string | null;
  }): Promise<ResultadoDescargaEvidencia> {
    const actor = exigirActorCumplimiento(entrada.actor);
    const evidencia = await deps.repositorio.buscarEvidenciaPorId(entrada.evidenciaId);
    if (!evidencia) {
      throw new ErrorCumplimiento("Evidencia no encontrada.", "NO_ENCONTRADO", 404);
    }

    const claveSegura = validarClaveRutaEvidencia(evidencia.ruta);
    let buffer: Buffer;
    try {
      buffer = await deps.almacenamiento.leer(claveSegura);
    } catch {
      throw new ErrorCumplimiento(
        "No se pudo recuperar el archivo de evidencia desde el almacenamiento privado.",
        "NO_ENCONTRADO",
        404,
      );
    }

    const hashActual = calcularHashSha256(buffer);
    if (hashActual !== evidencia.hashSha256) {
      throw new ErrorCumplimiento(
        "La integridad del archivo de evidencia no coincide con el hash registrado.",
        "INTEGRIDAD_ARCHIVO",
        500,
      );
    }

    // Nunca registrar contenido de imagen ni datos personales en AuditLog.
    await deps.repositorio.registrarAuditoria({
      actorId: actor.id,
      actorEmail: actor.email ?? null,
      action: "EVIDENCIA_IDENTIDAD_CONSULTADA",
      entityType: "evidencia_identidad",
      entityId: evidencia.id,
      metadata: {
        evidenciaId: evidencia.id,
        verificacionId: evidencia.verificacionId,
        tipo: evidencia.tipo,
        hashSha256: evidencia.hashSha256,
        modo: entrada.modoVista ? "vista_previa" : "descarga",
      },
      ipAddress: entrada.ipAddress ?? null,
    });

    return {
      evidenciaId: evidencia.id,
      verificacionId: evidencia.verificacionId,
      buffer,
      mimeType: evidencia.mimeType,
      nombreArchivo: evidencia.nombreArchivo,
      hashSha256: evidencia.hashSha256,
      inlinePermitido: evidencia.mimeType.toLowerCase().startsWith("image/"),
    };
  }

  async function actualizarEvaluacionPlaft(entrada: {
    actor: ActorCumplimiento | null | undefined;
    revisionId: string;
    payload: unknown;
    ipAddress?: string | null;
  }): Promise<DetalleExpedienteCumplimientoDTO> {
    const actor = exigirActorCumplimiento(entrada.actor);
    const datos = validarEvaluacionPlaft(entrada.payload);

    await deps.repositorio.enTransaccion(async (tx) => {
      const actual = await tx.buscarRevisionConRelaciones(entrada.revisionId);
      if (!actual) {
        throw new ErrorCumplimiento(
          "No se encontró el expediente de cumplimiento.",
          "NO_ENCONTRADO",
          404,
        );
      }
      if (actual.decision === "APROBADO") {
        throw new ErrorCumplimiento(
          "No es posible modificar la evaluación de un expediente ya aprobado.",
          "ESTADO_INVALIDO",
          409,
        );
      }

      await tx.actualizarEvaluacionRevision({
        revisionId: actual.id,
        listasControlResultado: datos.listasControlResultado,
        listasControlDetalle: datos.listasControlDetalle,
        esPepVerificado: datos.esPepVerificado,
        pepDetalleInterno: datos.pepDetalleInterno,
        nivelRiesgo: datos.nivelRiesgo,
        notasInternas: datos.notasInternas,
        observacionPublica: datos.observacionPublica,
      });

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "CUMPLIMIENTO_EVALUACION_ACTUALIZADA",
        entityType: "revision_cumplimiento",
        entityId: actual.id,
        metadata: {
          fichaClienteId: actual.fichaClienteId,
          verificacionId: actual.verificacionId,
          listasControlResultado: datos.listasControlResultado,
          esPepVerificado: datos.esPepVerificado,
          nivelRiesgo: datos.nivelRiesgo,
          tieneNotasInternas: Boolean(datos.notasInternas),
          tieneObservacionPublica: Boolean(datos.observacionPublica),
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    const actualizado = await deps.repositorio.buscarRevisionConRelaciones(entrada.revisionId);
    if (!actualizado) {
      throw new ErrorCumplimiento("Expediente no encontrado.", "NO_ENCONTRADO", 404);
    }
    return mapearDetalleExpediente(actualizado);
  }

  async function decidirRevision(entrada: {
    actor: ActorCumplimiento | null | undefined;
    revisionId: string;
    payload: unknown;
    ipAddress?: string | null;
  }): Promise<DetalleExpedienteCumplimientoDTO> {
    const actor = exigirActorCumplimiento(entrada.actor);
    const datos = validarDecisionCumplimiento(entrada.payload);
    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      const actual = await tx.buscarRevisionConRelaciones(entrada.revisionId);
      if (!actual) {
        throw new ErrorCumplimiento(
          "No se encontró el expediente de cumplimiento.",
          "NO_ENCONTRADO",
          404,
        );
      }

      if (!puedeTransicionarDecision(actual.decision, datos.decision)) {
        throw new ErrorCumplimiento(
          `No es posible pasar un expediente en estado ${ETIQUETA_DECISION_CUMPLIMIENTO[actual.decision].toLowerCase()} a ${ETIQUETA_DECISION_CUMPLIMIENTO[datos.decision].toLowerCase()}.`,
          "ESTADO_INVALIDO",
          409,
        );
      }

      const evaluacionActual = datos.evaluacionPlaft;
      if (evaluacionActual) {
        await tx.actualizarEvaluacionRevision({
          revisionId: actual.id,
          listasControlResultado: evaluacionActual.listasControlResultado,
          listasControlDetalle: evaluacionActual.listasControlDetalle,
          esPepVerificado: evaluacionActual.esPepVerificado,
          pepDetalleInterno: evaluacionActual.pepDetalleInterno,
          nivelRiesgo: evaluacionActual.nivelRiesgo,
          notasInternas: evaluacionActual.notasInternas,
          observacionPublica: datos.decision === "APROBADO" ? null : datos.observacionPublica,
        });
      }

      const nivelRiesgoFinal = evaluacionActual?.nivelRiesgo ?? actual.nivelRiesgo;
      const listasFinal = evaluacionActual?.listasControlResultado ?? actual.listasControlResultado;
      const pepFinal = evaluacionActual?.esPepVerificado ?? actual.esPepVerificado;

      if (datos.decision === "APROBADO") {
        // Regla crítica: buscar Participe EXCLUSIVAMENTE por usuarioId.
        const participeExistente = await tx.buscarParticipePorUsuarioId(actual.usuarioId);
        let participeId: string;

        const tipoPersona = actual.fichaCliente.tipoDocumento === "RUC" ? "JURIDICA" : "NATURAL";
        const nombreParticipe = obtenerNombreSolicitante(actual.fichaCliente, actual.usuario.name);
        const documentoEnmascarado = enmascararDocumentoIdentidad(
          actual.fichaCliente.numeroDocumento,
        );
        const correoNormalizado = actual.usuario.email.trim().toLowerCase();

        if (participeExistente) {
          const actualizado = await tx.actualizarParticipeVinculado({
            participeId: participeExistente.id,
            tipoPersona,
            nombre: nombreParticipe,
            documentoEnmascarado,
            bancoAbono: actual.fichaCliente.bancoPago,
            tipoCuentaAbono: actual.fichaCliente.tipoCuentaPago,
            monedaCuentaAbono: actual.fichaCliente.monedaCuentaPago,
            numeroCuentaAbono: actual.fichaCliente.numeroCuentaPago,
          });
          participeId = actualizado.id;
        } else {
          // Prohibido buscar o enlazar por correo como respaldo: devolver 409 explícito.
          const existeConflictoCorreo = await tx.existeParticipeConCorreoDistintoUsuario(
            correoNormalizado,
            actual.usuarioId,
          );
          if (existeConflictoCorreo) {
            throw new ErrorCumplimiento(
              "Ya existe un partícipe registrado con el mismo correo sin vínculo con esta cuenta. Resuelve la vinculación manualmente en Usuarios antes de aprobar el alta.",
              "CONFLICTO_PARTICIPE_CORREO",
              409,
            );
          }

          const creado = await tx.crearParticipeDesdeAlta({
            usuarioId: actual.usuarioId,
            correo: correoNormalizado,
            tipoPersona,
            nombre: nombreParticipe,
            documentoEnmascarado,
            bancoAbono: actual.fichaCliente.bancoPago,
            tipoCuentaAbono: actual.fichaCliente.tipoCuentaPago,
            monedaCuentaAbono: actual.fichaCliente.monedaCuentaPago,
            numeroCuentaAbono: actual.fichaCliente.numeroCuentaPago,
          });
          participeId = creado.id;
        }

        await tx.aplicarDecisionRevision({
          revisionId: actual.id,
          decision: "APROBADO",
          observacionPublica: null,
          notasInternas:
            evaluacionActual !== undefined
              ? evaluacionActual.notasInternas
              : (datos.notasInternas ?? undefined),
          revisorId: actor.id,
          revisorCorreo: actor.email ?? "",
          revisadoEn: momento,
          participeCreadoId: participeId,
        });

        await tx.actualizarFichaEstadoAlta({
          fichaClienteId: actual.fichaClienteId,
          estadoAlta: "APROBADO",
          observacionCumplimiento: null,
        });

        await tx.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "CUMPLIMIENTO_APROBADO",
          entityType: "revision_cumplimiento",
          entityId: actual.id,
          metadata: {
            fichaClienteId: actual.fichaClienteId,
            verificacionId: actual.verificacionId,
            usuarioId: actual.usuarioId,
            participeCreadoId: participeId,
            nivelRiesgo: nivelRiesgoFinal,
            listasControlResultado: listasFinal,
            esPepVerificado: pepFinal,
          },
          ipAddress: entrada.ipAddress ?? null,
        });
        return;
      }

      const nuevoEstadoAlta = datos.decision === "OBSERVADO" ? "OBSERVADO" : "RECHAZADO";
      const accionAuditoria =
        datos.decision === "OBSERVADO" ? "CUMPLIMIENTO_OBSERVADO" : "CUMPLIMIENTO_RECHAZADO";

      await tx.aplicarDecisionRevision({
        revisionId: actual.id,
        decision: datos.decision,
        observacionPublica: datos.observacionPublica,
        notasInternas:
          evaluacionActual !== undefined
            ? evaluacionActual.notasInternas
            : (datos.notasInternas ?? undefined),
        revisorId: actor.id,
        revisorCorreo: actor.email ?? "",
        revisadoEn: momento,
      });

      await tx.actualizarFichaEstadoAlta({
        fichaClienteId: actual.fichaClienteId,
        estadoAlta: nuevoEstadoAlta,
        observacionCumplimiento: datos.observacionPublica,
      });

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: accionAuditoria,
        entityType: "revision_cumplimiento",
        entityId: actual.id,
        metadata: {
          fichaClienteId: actual.fichaClienteId,
          verificacionId: actual.verificacionId,
          usuarioId: actual.usuarioId,
          nivelRiesgo: nivelRiesgoFinal,
          listasControlResultado: listasFinal,
          esPepVerificado: pepFinal,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    const actualizado = await deps.repositorio.buscarRevisionConRelaciones(entrada.revisionId);
    if (!actualizado) {
      throw new ErrorCumplimiento("Expediente no encontrado.", "NO_ENCONTRADO", 404);
    }
    return mapearDetalleExpediente(actualizado);
  }

  return {
    obtenerEstadoIdentidadInversionista,
    enviarVerificacionIdentidad,
    listarBandeja,
    obtenerExpediente,
    descargarEvidencia,
    actualizarEvaluacionPlaft,
    decidirRevision,
  };
}
