import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  ErrorProveedorFirma,
  type ProveedorFirma,
  resolverTipoProveedorFirma,
} from "../../integrations/firma";
import { debeConfigurarSegundoFactor, puede } from "../../lib/acceso";
import {
  ErrorSuscripcion,
  TIPOS_DOCUMENTO_SUSCRIPCION,
  calcularCuotasEmitidas,
  enmascararDocumentoCliente,
  generarCodigoReferenciaAporte,
  generarDocumentosSuscripcion,
  generarPdfDocumentoSuscripcion,
  puedeTransicionarEstadoSolicitud,
  validarClaveRutaSuscripcion,
  validarFechaAporte,
  validarFondoAbiertoYPublicado,
  validarMontoSuscripcion,
  validarValorCuotaSuscripcion,
  type DatosPlantillaSuscripcion,
  type EstadoSolicitudSuscripcion,
  type FondoDisponibleDTO,
} from "./servicio-interno-tipos";
import {
  calcularHashSha256Suscripcion,
  construirClaveDocumentoSuscripcion,
  type AlmacenamientoDocumentosSuscripcion,
} from "./almacenamiento";
import type {
  ActorSuscripcion,
  BandejaSuscripcionesBackofficeDTO,
  DetalleSolicitudInversionistaDTO,
  FirmaDocumentoDTO,
  FirmaDocumentoDb,
  FondoDisponibleDb,
  RepositorioSuscripcion,
  RepositorioSuscripcionTx,
  ResultadoDescargaDocumentoSuscripcion,
  ResumenPortalSuscripcionDTO,
  SolicitudConRelacionesDb,
  SolicitudSuscripcionDTO,
} from "./types";

export interface DependenciasServicioSuscripcion {
  repositorio: RepositorioSuscripcion;
  almacenamiento: AlmacenamientoDocumentosSuscripcion;
  obtenerProveedor: () => ProveedorFirma;
  ahora?: () => Date;
  generarSufijo?: () => string;
}

const VALOR_CUOTA_INICIAL = new Prisma.Decimal("1.00000000");

function esErrorUnicoCodigoReferencia(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function exigirInversionistaActivo(actor: ActorSuscripcion | null | undefined): ActorSuscripcion {
  if (!actor) {
    throw new ErrorSuscripcion("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  if (actor.requiereCambioClave) {
    throw new ErrorSuscripcion(
      "Cambia tu contraseña temporal antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  if (debeConfigurarSegundoFactor(actor)) {
    throw new ErrorSuscripcion(
      "Configura primero la verificación en dos pasos antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  if (!puede(actor, "portal:inversionista")) {
    throw new ErrorSuscripcion(
      "Esta sección está disponible únicamente para cuentas de inversionista.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function exigirOperadorBackoffice(actor: ActorSuscripcion | null | undefined): ActorSuscripcion {
  if (!actor) {
    throw new ErrorSuscripcion("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  if (actor.requiereCambioClave) {
    throw new ErrorSuscripcion(
      "Cambia tu contraseña temporal antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  if (debeConfigurarSegundoFactor(actor)) {
    throw new ErrorSuscripcion(
      "Configura primero la verificación en dos pasos antes de continuar.",
      "SIN_PERMISO",
      403,
    );
  }
  if (!puede(actor, "portal:backoffice") || (actor.rol !== "ADMIN" && actor.rol !== "BACKOFFICE")) {
    throw new ErrorSuscripcion(
      "Solo Administración y Backoffice pueden gestionar las solicitudes de suscripción.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function mapearFirmaDocumento(doc: FirmaDocumentoDb): FirmaDocumentoDTO {
  return {
    id: doc.id,
    tipo: doc.tipo,
    proveedor: doc.proveedor,
    referenciaExterna: doc.referenciaExterna,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    hashSha256: doc.hashSha256,
    firmanteNombre: doc.firmanteNombre,
    firmanteDocumentoEnmascarado: doc.firmanteDocumentoEnmascarado,
    firmadoEnIso: doc.firmadoEn.toISOString(),
  };
}

function construirDatosPlantilla(solicitud: SolicitudConRelacionesDb): DatosPlantillaSuscripcion {
  const ficha = solicitud.usuario.fichaCliente;
  const docEnmascarado =
    solicitud.participe.documentoEnmascarado ||
    enmascararDocumentoCliente(ficha?.tipoDocumento, ficha?.numeroDocumento);
  const cuenta =
    solicitud.cuentaDestinoFondo ??
    solicitud.fondo.cuentasBancarias.find((c) => c.moneda === solicitud.moneda) ??
    null;

  return {
    solicitudId: solicitud.id,
    codigoReferenciaAporte: solicitud.codigoReferenciaAporte,
    fecha: solicitud.createdAt,
    fondoCodigo: solicitud.fondo.codigo,
    fondoNombre: solicitud.fondo.nombre,
    fondoMoneda: solicitud.moneda,
    fondoTipoRenta: solicitud.fondo.tipoRenta,
    fondoPlazoMeses: solicitud.fondo.fichaPublica?.plazoMeses ?? solicitud.fondo.plazoMeses,
    fondoTasaObjetivoPct: (
      solicitud.fondo.fichaPublica?.rentabilidadObjetivoPct ?? solicitud.fondo.tasaObjetivo
    ).toFixed(2),
    frecuenciaPagos: solicitud.fondo.fichaPublica?.frecuenciaPagos ?? null,
    monto: solicitud.monto.toFixed(2),
    cuentaBanco: cuenta?.banco ?? "Cuenta bancaria del fondo",
    cuentaNumeroEnmascarado: cuenta?.numeroEnmascarado ?? "Por asignar",
    firmanteNombre: solicitud.participe.nombre,
    firmanteTipoPersona: solicitud.participe.tipoPersona,
    firmanteDocumentoEnmascarado: docEnmascarado,
    firmanteCorreo: solicitud.participe.correo,
    firmanteDireccion: ficha?.direccionCompleta ?? null,
    firmanteOrigenFondos: ficha?.origenFondos ?? null,
    firmanteEsPep: Boolean(ficha?.esPep),
  };
}

function mapearSolicitudDTO(solicitud: SolicitudConRelacionesDb): SolicitudSuscripcionDTO {
  const cuenta =
    solicitud.cuentaDestinoFondo ??
    solicitud.fondo.cuentasBancarias.find((c) => c.moneda === solicitud.moneda) ??
    null;

  return {
    id: solicitud.id,
    estado: solicitud.estado,
    fondoId: solicitud.fondoId,
    fondoCodigo: solicitud.fondo.codigo,
    fondoNombre: solicitud.fondo.nombre,
    fondoTipoRenta: solicitud.fondo.tipoRenta,
    fondoEstado: solicitud.fondo.estado,
    fondoPlazoMeses: solicitud.fondo.fichaPublica?.plazoMeses ?? solicitud.fondo.plazoMeses,
    fondoTasaObjetivoPct: (
      solicitud.fondo.fichaPublica?.rentabilidadObjetivoPct ?? solicitud.fondo.tasaObjetivo
    ).toFixed(2),
    monto: solicitud.monto.toFixed(2),
    moneda: solicitud.moneda,
    codigoReferenciaAporte: solicitud.codigoReferenciaAporte,
    cuentaDestino: cuenta
      ? {
          id: cuenta.id,
          banco: cuenta.banco,
          moneda: cuenta.moneda,
          numeroEnmascarado: cuenta.numeroEnmascarado,
        }
      : null,
    firmanteNombre: solicitud.participe.nombre,
    firmanteDocumentoEnmascarado: solicitud.participe.documentoEnmascarado,
    firmanteCorreo: solicitud.participe.correo,
    firmadoEnIso: solicitud.firmadoEn ? solicitud.firmadoEn.toISOString() : null,
    confirmadoPorCorreo: solicitud.confirmadoPorCorreo,
    confirmadoEnIso: solicitud.confirmadoEn ? solicitud.confirmadoEn.toISOString() : null,
    suscripcionCreadaId: solicitud.suscripcionCreadaId,
    aporteCreadoId: solicitud.aporteCreadoId,
    observacionBackoffice: solicitud.observacionBackoffice,
    ultimoValorCuotaFondo: solicitud.fondo.ultimoValorCuota
      ? solicitud.fondo.ultimoValorCuota.toFixed(8)
      : null,
    documentosFirmados: solicitud.documentosFirmados.map(mapearFirmaDocumento),
    createdAtIso: solicitud.createdAt.toISOString(),
    updatedAtIso: solicitud.updatedAt.toISOString(),
  };
}

function mapearFondoDisponible(fondo: FondoDisponibleDb): FondoDisponibleDTO {
  const cuenta = fondo.cuentasBancarias.find((c) => c.moneda === fondo.moneda) ?? null;
  const ficha = fondo.fichaPublica;
  return {
    id: fondo.id,
    codigo: fondo.codigo,
    nombre: fondo.nombre,
    moneda: fondo.moneda,
    tipoRenta: fondo.tipoRenta,
    estado: fondo.estado,
    plazoMeses: ficha?.plazoMeses ?? fondo.plazoMeses,
    rentabilidadObjetivoPct: (ficha?.rentabilidadObjetivoPct ?? fondo.tasaObjetivo).toFixed(2),
    montoMinimo: (ficha?.montoMinimo ?? new Prisma.Decimal("0")).toFixed(2),
    frecuenciaPagos: ficha?.frecuenciaPagos ?? null,
    resumenCorto: ficha?.resumenCorto ?? null,
    cuentaDestino: cuenta
      ? {
          id: cuenta.id,
          banco: cuenta.banco,
          moneda: cuenta.moneda,
          numeroEnmascarado: cuenta.numeroEnmascarado,
        }
      : null,
    ultimoValorCuota: fondo.ultimoValorCuota ? fondo.ultimoValorCuota.toFixed(8) : null,
  };
}

export interface ResultadoConfirmacionAporteTx {
  solicitudId: string;
  fondoId: string;
  participeId: string;
  suscripcionId: string;
  aporteId: string;
  moneda: "PEN" | "USD";
  monto: Prisma.Decimal;
  valorCuotaUsado: Prisma.Decimal;
  cuotasEmitidas: Prisma.Decimal;
}

/**
 * Ejecuta la confirmación de una solicitud de suscripción (emisión de Suscripcion y Aporte +
 * registro de auditoría) reutilizando el cliente transaccional del llamador.
 */
export async function confirmarAporteEnTransaccion(
  tx: RepositorioSuscripcionTx,
  actorCrudo: ActorSuscripcion | null | undefined,
  solicitudId: string,
  entrada: {
    fechaAporte: unknown;
    valorCuotaUsado?: unknown;
    observacion?: string | null;
    ipAddress?: string | null;
    momento?: Date;
  },
): Promise<ResultadoConfirmacionAporteTx> {
  const actor = exigirOperadorBackoffice(actorCrudo);
  const fechaAporte = validarFechaAporte(entrada.fechaAporte);
  const observacionLimpia = entrada.observacion?.trim() || null;

  const solicitud = await tx.buscarSolicitudPorId(solicitudId);
  if (!solicitud) {
    throw new ErrorSuscripcion(
      "No se encontró la solicitud de suscripción indicada.",
      "SOLICITUD_NO_ENCONTRADA",
      404,
    );
  }

  if (!puede(actor, "fondo:administrar", solicitud.fondoId)) {
    throw new ErrorSuscripcion(
      "No tienes permiso para confirmar aportes en este fondo.",
      "SIN_PERMISO",
      403,
    );
  }

  if (!puedeTransicionarEstadoSolicitud(solicitud.estado, "CONFIRMADA")) {
    throw new ErrorSuscripcion(
      "Solo se pueden confirmar solicitudes en estado Pendiente de aporte.",
      "ESTADO_INVALIDO",
      409,
    );
  }

  const tiposFirmados = new Set(solicitud.documentosFirmados.map((d) => d.tipo));
  const faltanDocumentos = TIPOS_DOCUMENTO_SUSCRIPCION.some((tipo) => !tiposFirmados.has(tipo));
  if (faltanDocumentos) {
    throw new ErrorSuscripcion(
      "La solicitud debe contar con los tres documentos firmados antes de confirmar el aporte.",
      "DOCUMENTOS_INCOMPLETOS",
      409,
    );
  }

  const tieneValorExplicito =
    entrada.valorCuotaUsado !== undefined &&
    entrada.valorCuotaUsado !== null &&
    String(entrada.valorCuotaUsado).trim() !== "";
  const valorExplicito = tieneValorExplicito
    ? validarValorCuotaSuscripcion(entrada.valorCuotaUsado)
    : null;

  const ultimoValor = valorExplicito ? null : await tx.buscarUltimoValorCuota(solicitud.fondoId);
  const valorCuotaUsado = (valorExplicito ?? ultimoValor ?? VALOR_CUOTA_INICIAL).toDecimalPlaces(
    8,
    Prisma.Decimal.ROUND_HALF_UP,
  );
  const cuotasEmitidas = calcularCuotasEmitidas(solicitud.monto, valorCuotaUsado);
  const momento = entrada.momento ?? new Date();

  const resultado = await tx.confirmarAporteAtomico({
    solicitudId: solicitud.id,
    participeId: solicitud.participeId,
    fondoId: solicitud.fondoId,
    moneda: solicitud.moneda,
    monto: solicitud.monto,
    fechaAporte,
    valorCuotaUsado,
    cuotasEmitidas,
    confirmadoPorId: actor.id,
    confirmadoPorCorreo: actor.email ?? "",
    confirmadoEn: momento,
    observacionBackoffice: observacionLimpia,
  });

  if (!resultado) {
    throw new ErrorSuscripcion(
      "La solicitud ya fue confirmada o cambió de estado en otra operación.",
      "CONFLICTO_CONCURRENCIA",
      409,
    );
  }

  await tx.registrarAuditoria({
    actorId: actor.id,
    actorEmail: actor.email ?? null,
    action: "SUSCRIPCION_APORTE_CONFIRMADO",
    entityType: "solicitud_suscripcion",
    entityId: solicitud.id,
    metadata: {
      fondoId: solicitud.fondoId,
      participeId: solicitud.participeId,
      suscripcionId: resultado.suscripcionId,
      aporteId: resultado.aporteId,
      moneda: solicitud.moneda,
      monto: solicitud.monto.toFixed(2),
      valorCuotaUsado: valorCuotaUsado.toFixed(8),
      cuotasEmitidas: cuotasEmitidas.toFixed(8),
      fechaAporte: fechaAporte.toISOString(),
    },
    ipAddress: entrada.ipAddress ?? null,
  });

  return {
    solicitudId: solicitud.id,
    fondoId: solicitud.fondoId,
    participeId: solicitud.participeId,
    suscripcionId: resultado.suscripcionId,
    aporteId: resultado.aporteId,
    moneda: solicitud.moneda,
    monto: solicitud.monto,
    valorCuotaUsado,
    cuotasEmitidas,
  };
}

export function crearServicioSuscripcion(deps: DependenciasServicioSuscripcion) {
  const ahora = () => (deps.ahora ? deps.ahora() : new Date());
  const generarSufijo = () =>
    deps.generarSufijo ? deps.generarSufijo() : crypto.randomBytes(4).toString("hex").toUpperCase();

  async function resolverParticipeYAprobarAlta(usuarioId: string) {
    // Regla de negocio crítica: buscar Participe EXCLUSIVAMENTE por usuarioId, nunca por correo.
    const [participe, ficha] = await Promise.all([
      deps.repositorio.buscarParticipePorUsuarioId(usuarioId),
      deps.repositorio.buscarFichaClientePorUsuarioId(usuarioId),
    ]);

    if (!ficha || ficha.estadoAlta !== "APROBADO") {
      throw new ErrorSuscripcion(
        "Tu alta de inversionista debe estar aprobada por cumplimiento antes de suscribir en un fondo.",
        "ALTA_NO_APROBADA",
        403,
      );
    }

    if (!participe) {
      throw new ErrorSuscripcion(
        "Tu usuario aún no tiene una ficha de partícipe vinculada. Comunícate con nuestro equipo.",
        "PARTICIPE_NO_VINCULADO",
        403,
      );
    }

    return { participe, ficha };
  }

  async function obtenerResumenPortalSuscripcion(
    actorCrudo: ActorSuscripcion | null | undefined,
  ): Promise<ResumenPortalSuscripcionDTO> {
    const actor = exigirInversionistaActivo(actorCrudo);
    const [participe, ficha, fondos, solicitudes] = await Promise.all([
      deps.repositorio.buscarParticipePorUsuarioId(actor.id),
      deps.repositorio.buscarFichaClientePorUsuarioId(actor.id),
      deps.repositorio.listarFondosAbiertosPublicados(),
      deps.repositorio.listarSolicitudesPorUsuario(actor.id),
    ]);

    let proveedorFirmaActivo: ResumenPortalSuscripcionDTO["proveedorFirmaActivo"] = "SIMULADO";
    try {
      proveedorFirmaActivo = resolverTipoProveedorFirma();
    } catch {
      proveedorFirmaActivo = "SIMULADO";
    }

    const altaAprobada = ficha?.estadoAlta === "APROBADO";
    const habilitado = altaAprobada && Boolean(participe);
    const motivoBloqueo = !altaAprobada
      ? "ALTA_PENDIENTE"
      : !participe
        ? "PARTICIPE_NO_VINCULADO"
        : null;

    return {
      habilitado,
      motivoBloqueo,
      estadoAlta: ficha?.estadoAlta ?? null,
      proveedorFirmaActivo,
      fondosDisponibles: fondos.map(mapearFondoDisponible),
      solicitudes: solicitudes.map(mapearSolicitudDTO),
    };
  }

  async function crearSolicitudSuscripcion(
    actorCrudo: ActorSuscripcion | null | undefined,
    entrada: {
      fondoCodigo: string;
      monto: unknown;
      moneda?: string | null;
      ipAddress?: string | null;
    },
  ): Promise<DetalleSolicitudInversionistaDTO> {
    const actor = exigirInversionistaActivo(actorCrudo);
    const { participe } = await resolverParticipeYAprobarAlta(actor.id);

    const codigoLimpio = typeof entrada.fondoCodigo === "string" ? entrada.fondoCodigo.trim() : "";
    if (!codigoLimpio) {
      throw new ErrorSuscripcion(
        "Selecciona un fondo disponible para iniciar tu solicitud.",
        "FONDO_NO_ENCONTRADO",
        400,
        "fondoCodigo",
      );
    }

    const fondo = await deps.repositorio.buscarFondoPorCodigo(codigoLimpio);
    if (!fondo) {
      throw new ErrorSuscripcion(
        "No encontramos el fondo seleccionado.",
        "FONDO_NO_ENCONTRADO",
        404,
        "fondoCodigo",
      );
    }

    // Revalidación estricta en servidor: fondo abierto + ficha publicada.
    validarFondoAbiertoYPublicado(fondo);

    const fichaPublica = fondo.fichaPublica!;
    const montoValidado = validarMontoSuscripcion({
      monto: entrada.monto,
      monedaFondo: fondo.moneda,
      monedaSolicitada: entrada.moneda,
      montoMinimo: fichaPublica.montoMinimo,
    });

    const cuentaDestino = fondo.cuentasBancarias.find((c) => c.moneda === fondo.moneda) ?? null;
    if (!cuentaDestino) {
      throw new ErrorSuscripcion(
        `El fondo ${fondo.nombre} aún no tiene una cuenta bancaria configurada en ${fondo.moneda}.`,
        "CUENTA_FONDO_NO_CONFIGURADA",
        409,
      );
    }

    let creada: SolicitudConRelacionesDb | null = null;
    for (let intento = 0; intento < 5; intento += 1) {
      const codigoReferenciaAporte = generarCodigoReferenciaAporte(fondo.codigo, generarSufijo());
      try {
        creada = await deps.repositorio.enTransaccion(async (tx) => {
          const solicitud = await tx.crearSolicitud({
            usuarioId: actor.id,
            participeId: participe.id,
            fondoId: fondo.id,
            monto: montoValidado,
            moneda: fondo.moneda,
            cuentaDestinoFondoId: cuentaDestino.id,
            codigoReferenciaAporte,
          });
          await tx.registrarAuditoria({
            actorId: actor.id,
            actorEmail: actor.email ?? null,
            action: "SUSCRIPCION_SOLICITUD_CREADA",
            entityType: "solicitud_suscripcion",
            entityId: solicitud.id,
            metadata: {
              fondoId: fondo.id,
              fondoCodigo: fondo.codigo,
              participeId: participe.id,
              moneda: fondo.moneda,
              monto: montoValidado.toFixed(2),
              codigoReferenciaAporte,
            },
            ipAddress: entrada.ipAddress ?? null,
          });
          return solicitud;
        });
        break;
      } catch (error) {
        if (!esErrorUnicoCodigoReferencia(error) || intento === 4) {
          throw error;
        }
      }
    }

    if (!creada) {
      throw new ErrorSuscripcion(
        "No fue posible generar una referencia única para tu solicitud.",
        "CONFLICTO_CONCURRENCIA",
        409,
      );
    }

    return {
      ...mapearSolicitudDTO(creada),
      documentosGenerados: generarDocumentosSuscripcion(construirDatosPlantilla(creada)),
    };
  }

  async function obtenerDetalleSolicitudInversionista(
    actorCrudo: ActorSuscripcion | null | undefined,
    solicitudId: string,
  ): Promise<DetalleSolicitudInversionistaDTO> {
    const actor = exigirInversionistaActivo(actorCrudo);
    const solicitud = await deps.repositorio.buscarSolicitudPorId(solicitudId);
    if (!solicitud) {
      throw new ErrorSuscripcion(
        "No se encontró la solicitud de suscripción indicada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }
    if (solicitud.usuarioId !== actor.id) {
      throw new ErrorSuscripcion(
        "No tienes permiso para consultar esta solicitud.",
        "SIN_PERMISO",
        403,
      );
    }

    return {
      ...mapearSolicitudDTO(solicitud),
      documentosGenerados: generarDocumentosSuscripcion(construirDatosPlantilla(solicitud)),
    };
  }

  async function firmarSolicitudSuscripcion(
    actorCrudo: ActorSuscripcion | null | undefined,
    solicitudId: string,
    entrada: {
      aceptaDocumentos: boolean;
      ipAddress?: string | null;
    },
  ): Promise<DetalleSolicitudInversionistaDTO> {
    const actor = exigirInversionistaActivo(actorCrudo);
    if (!entrada.aceptaDocumentos) {
      throw new ErrorSuscripcion(
        "Confirma que revisaste y aceptas los tres documentos antes de firmar.",
        "ACEPTACION_REQUERIDA",
        400,
        "aceptaDocumentos",
      );
    }

    const solicitud = await deps.repositorio.buscarSolicitudPorId(solicitudId);
    if (!solicitud) {
      throw new ErrorSuscripcion(
        "No se encontró la solicitud de suscripción indicada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }
    if (solicitud.usuarioId !== actor.id) {
      throw new ErrorSuscripcion(
        "No tienes permiso para firmar esta solicitud.",
        "SIN_PERMISO",
        403,
      );
    }
    if (!puedeTransicionarEstadoSolicitud(solicitud.estado, "PENDIENTE_APORTE")) {
      throw new ErrorSuscripcion(
        "Esta solicitud no se encuentra disponible para firma electrónica.",
        "ESTADO_INVALIDO",
        409,
      );
    }

    const datosPlantilla = construirDatosPlantilla(solicitud);
    const docsGenerados = generarDocumentosSuscripcion(datosPlantilla);
    const docsParaFirma = docsGenerados.map((doc) => ({
      tipo: doc.tipo,
      titulo: doc.titulo,
      nombreArchivo: doc.nombreArchivo,
      mimeType: doc.mimeType,
      contenido: generarPdfDocumentoSuscripcion(doc),
    }));

    let proveedor: ProveedorFirma;
    try {
      proveedor = deps.obtenerProveedor();
    } catch (error) {
      if (error instanceof ErrorProveedorFirma) {
        throw new ErrorSuscripcion(error.message, "PROVEEDOR_FIRMA", 503);
      }
      throw error;
    }

    let resultadoSobre;
    try {
      resultadoSobre = await proveedor.iniciarYConfirmarFirma({
        solicitudId: solicitud.id,
        fondoCodigo: solicitud.fondo.codigo,
        fondoNombre: solicitud.fondo.nombre,
        monto: solicitud.monto.toFixed(2),
        moneda: solicitud.moneda,
        codigoReferenciaAporte: solicitud.codigoReferenciaAporte,
        firmante: {
          nombre: datosPlantilla.firmanteNombre,
          documentoEnmascarado: datosPlantilla.firmanteDocumentoEnmascarado,
          correo: datosPlantilla.firmanteCorreo,
          ipAddress: entrada.ipAddress ?? null,
        },
        documentos: docsParaFirma,
        incorporarConstancia(doc, meta) {
          const plantilla = docsGenerados.find((item) => item.tipo === doc.tipo);
          if (!plantilla) {
            return doc.contenido;
          }
          return generarPdfDocumentoSuscripcion(plantilla, meta);
        },
      });
    } catch (error) {
      if (error instanceof ErrorProveedorFirma) {
        throw new ErrorSuscripcion(error.message, "PROVEEDOR_FIRMA", 503);
      }
      throw error;
    }

    if (resultadoSobre.documentos.length !== TIPOS_DOCUMENTO_SUSCRIPCION.length) {
      throw new ErrorSuscripcion(
        "El proveedor de firma no devolvió los tres documentos esperados.",
        "DOCUMENTOS_INCOMPLETOS",
        502,
      );
    }

    const clavesEscritas: string[] = [];
    const documentosAPersistir: {
      tipo: (typeof resultadoSobre.documentos)[number]["tipo"];
      proveedor: typeof resultadoSobre.proveedor;
      referenciaExterna: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      firmanteNombre: string;
      firmanteDocumentoEnmascarado: string;
      firmadoEn: Date;
      ipAddress: string | null;
    }[] = [];

    try {
      for (const docFirmado of resultadoSobre.documentos) {
        const clave = construirClaveDocumentoSuscripcion({
          solicitudId: solicitud.id,
          tipo: docFirmado.tipo,
          sufijoUnico: generarSufijo(),
        });
        const guardado = await deps.almacenamiento.guardar(
          clave,
          docFirmado.contenidoFirmado,
          docFirmado.mimeType,
        );
        clavesEscritas.push(guardado.clave);
        documentosAPersistir.push({
          tipo: docFirmado.tipo,
          proveedor: resultadoSobre.proveedor,
          referenciaExterna: docFirmado.referenciaExterna,
          nombreArchivo: docFirmado.nombreArchivo,
          mimeType: docFirmado.mimeType,
          tamanoBytes: guardado.tamanoBytes,
          ruta: guardado.clave,
          hashSha256: calcularHashSha256Suscripcion(docFirmado.contenidoFirmado),
          firmanteNombre: datosPlantilla.firmanteNombre,
          firmanteDocumentoEnmascarado: datosPlantilla.firmanteDocumentoEnmascarado,
          firmadoEn: docFirmado.firmadoEn,
          ipAddress: entrada.ipAddress ?? null,
        });
      }

      const actualizado = await deps.repositorio.enTransaccion(async (tx) => {
        const ok = await tx.registrarFirmaDocumentosYAvanzar({
          solicitudId: solicitud.id,
          firmadoEn: resultadoSobre.firmadoEn,
          documentos: documentosAPersistir,
        });
        if (!ok) {
          return false;
        }
        await tx.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "SUSCRIPCION_DOCUMENTOS_FIRMADOS",
          entityType: "solicitud_suscripcion",
          entityId: solicitud.id,
          metadata: {
            fondoId: solicitud.fondoId,
            proveedor: resultadoSobre.proveedor,
            referenciaSobre: resultadoSobre.referenciaSobre,
            cantidadDocumentos: documentosAPersistir.length,
            hashes: documentosAPersistir.map((d) => ({ tipo: d.tipo, hashSha256: d.hashSha256 })),
          },
          ipAddress: entrada.ipAddress ?? null,
        });
        return true;
      });

      if (!actualizado) {
        await Promise.all(clavesEscritas.map((clave) => deps.almacenamiento.eliminar(clave)));
        throw new ErrorSuscripcion(
          "La solicitud ya fue procesada por otra operación.",
          "CONFLICTO_CONCURRENCIA",
          409,
        );
      }
    } catch (error) {
      if (!(error instanceof ErrorSuscripcion && error.codigo === "CONFLICTO_CONCURRENCIA")) {
        await Promise.all(clavesEscritas.map((clave) => deps.almacenamiento.eliminar(clave)));
      }
      throw error;
    }

    const solicitudActualizada = await deps.repositorio.buscarSolicitudPorId(solicitud.id);
    if (!solicitudActualizada) {
      throw new ErrorSuscripcion(
        "No se pudo recuperar la solicitud actualizada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }

    return {
      ...mapearSolicitudDTO(solicitudActualizada),
      documentosGenerados: docsGenerados,
    };
  }

  async function descargarDocumentoFirmado(
    actorCrudo: ActorSuscripcion | null | undefined,
    documentoId: string,
    opciones?: { ipAddress?: string | null },
  ): Promise<ResultadoDescargaDocumentoSuscripcion> {
    if (!actorCrudo) {
      throw new ErrorSuscripcion(
        "Debes iniciar sesión para descargar el documento.",
        "NO_AUTENTICADO",
        401,
      );
    }
    if (actorCrudo.requiereCambioClave || debeConfigurarSegundoFactor(actorCrudo)) {
      throw new ErrorSuscripcion(
        "Completa la seguridad de tu cuenta antes de descargar documentos.",
        "SIN_PERMISO",
        403,
      );
    }

    const documento = await deps.repositorio.buscarDocumentoFirmadoPorId(documentoId);
    if (!documento) {
      throw new ErrorSuscripcion(
        "No se encontró el documento firmado solicitado.",
        "DOCUMENTO_NO_ENCONTRADO",
        404,
      );
    }

    const esDuenoInversionista =
      actorCrudo.rol === "INVERSIONISTA" && documento.solicitud.usuarioId === actorCrudo.id;
    const esOperadorConAccesoFondo =
      (actorCrudo.rol === "ADMIN" || actorCrudo.rol === "BACKOFFICE") &&
      puede(actorCrudo, "fondo:ver", documento.solicitud.fondoId);

    if (!esDuenoInversionista && !esOperadorConAccesoFondo) {
      throw new ErrorSuscripcion(
        "No tienes permiso para acceder a este documento privado.",
        "SIN_PERMISO",
        403,
      );
    }

    const claveSegura = validarClaveRutaSuscripcion(documento.ruta);
    let buffer: Buffer;
    try {
      buffer = await deps.almacenamiento.leer(claveSegura);
    } catch {
      throw new ErrorSuscripcion(
        "No se pudo recuperar el archivo firmado desde el almacenamiento privado.",
        "DOCUMENTO_NO_ENCONTRADO",
        404,
      );
    }

    const hashActual = calcularHashSha256Suscripcion(buffer);
    if (hashActual !== documento.hashSha256) {
      throw new ErrorSuscripcion(
        "La integridad del documento firmado no coincide con el hash registrado.",
        "INTEGRIDAD_ARCHIVO",
        500,
      );
    }

    await deps.repositorio.registrarAuditoria({
      actorId: actorCrudo.id,
      actorEmail: actorCrudo.email ?? null,
      action: "SUSCRIPCION_DOCUMENTO_DESCARGADO",
      entityType: "firma_documento",
      entityId: documento.id,
      metadata: {
        solicitudId: documento.solicitudId,
        fondoId: documento.solicitud.fondoId,
        tipo: documento.tipo,
        hashSha256: documento.hashSha256,
        rol: actorCrudo.rol,
      },
      ipAddress: opciones?.ipAddress ?? null,
    });

    return {
      documentoId: documento.id,
      solicitudId: documento.solicitudId,
      nombreArchivo: documento.nombreArchivo,
      mimeType: documento.mimeType,
      buffer,
      hashSha256: documento.hashSha256,
    };
  }

  async function listarSolicitudesBackoffice(
    actorCrudo: ActorSuscripcion | null | undefined,
    filtros?: { estado?: EstadoSolicitudSuscripcion | "TODAS"; fondoId?: string },
  ): Promise<BandejaSuscripcionesBackofficeDTO> {
    const actor = exigirOperadorBackoffice(actorCrudo);
    const fondosIdsPermitidos =
      actor.rol === "ADMIN"
        ? undefined
        : actor.asignaciones
            .filter((a) => a.rol === "BACKOFFICE" || a.rol === "ADMIN")
            .map((a) => a.fondoId);

    const estadoFiltro = filtros?.estado && filtros.estado !== "TODAS" ? filtros.estado : undefined;
    const fondoFiltro = filtros?.fondoId?.trim() || undefined;

    if (fondoFiltro && fondosIdsPermitidos && !fondosIdsPermitidos.includes(fondoFiltro)) {
      throw new ErrorSuscripcion(
        "No tienes permiso para consultar las solicitudes de este fondo.",
        "SIN_PERMISO",
        403,
      );
    }

    const [solicitudes, conteos, fondos] = await Promise.all([
      deps.repositorio.listarSolicitudesPorFondos({
        fondosIds: fondosIdsPermitidos,
        estado: estadoFiltro,
        fondoId: fondoFiltro,
      }),
      deps.repositorio.contarSolicitudesPorEstado(fondosIdsPermitidos),
      deps.repositorio.listarFondosPermitidosResumen(fondosIdsPermitidos),
    ]);

    return {
      solicitudes: solicitudes.map(mapearSolicitudDTO),
      conteos,
      fondos,
    };
  }

  async function confirmarAporteSolicitud(
    actorCrudo: ActorSuscripcion | null | undefined,
    solicitudId: string,
    entrada: {
      fechaAporte: unknown;
      valorCuotaUsado?: unknown;
      observacion?: string | null;
      ipAddress?: string | null;
    },
  ): Promise<SolicitudSuscripcionDTO> {
    const actor = exigirOperadorBackoffice(actorCrudo);
    validarFechaAporte(entrada.fechaAporte);
    const observacionLimpia = entrada.observacion?.trim() || null;

    const solicitud = await deps.repositorio.buscarSolicitudPorId(solicitudId);
    if (!solicitud) {
      throw new ErrorSuscripcion(
        "No se encontró la solicitud de suscripción indicada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }

    if (!puede(actor, "fondo:administrar", solicitud.fondoId)) {
      throw new ErrorSuscripcion(
        "No tienes permiso para confirmar aportes en este fondo.",
        "SIN_PERMISO",
        403,
      );
    }

    if (!puedeTransicionarEstadoSolicitud(solicitud.estado, "CONFIRMADA")) {
      throw new ErrorSuscripcion(
        "Solo se pueden confirmar solicitudes en estado Pendiente de aporte.",
        "ESTADO_INVALIDO",
        409,
      );
    }

    const tiposFirmados = new Set(solicitud.documentosFirmados.map((d) => d.tipo));
    const faltanDocumentos = TIPOS_DOCUMENTO_SUSCRIPCION.some((tipo) => !tiposFirmados.has(tipo));
    if (faltanDocumentos) {
      throw new ErrorSuscripcion(
        "La solicitud debe contar con los tres documentos firmados antes de confirmar el aporte.",
        "DOCUMENTOS_INCOMPLETOS",
        409,
      );
    }

    const tieneValorExplicito =
      entrada.valorCuotaUsado !== undefined &&
      entrada.valorCuotaUsado !== null &&
      String(entrada.valorCuotaUsado).trim() !== "";
    if (tieneValorExplicito) {
      validarValorCuotaSuscripcion(entrada.valorCuotaUsado);
    }

    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      await confirmarAporteEnTransaccion(tx, actor, solicitud.id, {
        fechaAporte: entrada.fechaAporte,
        valorCuotaUsado: entrada.valorCuotaUsado,
        observacion: observacionLimpia,
        ipAddress: entrada.ipAddress ?? null,
        momento,
      });
    });

    const actualizada = await deps.repositorio.buscarSolicitudPorId(solicitud.id);
    if (!actualizada) {
      throw new ErrorSuscripcion(
        "No se pudo recuperar la solicitud confirmada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }
    return mapearSolicitudDTO(actualizada);
  }

  async function cambiarEstadoConObservacion(
    actorCrudo: ActorSuscripcion | null | undefined,
    solicitudId: string,
    nuevoEstado: "OBSERVADA" | "ANULADA",
    entrada: { observacion: unknown; ipAddress?: string | null },
  ): Promise<SolicitudSuscripcionDTO> {
    const actor = exigirOperadorBackoffice(actorCrudo);
    const observacion = typeof entrada.observacion === "string" ? entrada.observacion.trim() : "";
    if (!observacion || observacion.length < 5) {
      throw new ErrorSuscripcion(
        "Ingresa un motivo de al menos 5 caracteres.",
        "OBSERVACION_REQUERIDA",
        400,
        "observacion",
      );
    }

    const solicitud = await deps.repositorio.buscarSolicitudPorId(solicitudId);
    if (!solicitud) {
      throw new ErrorSuscripcion(
        "No se encontró la solicitud de suscripción indicada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }

    if (!puede(actor, "fondo:administrar", solicitud.fondoId)) {
      throw new ErrorSuscripcion(
        "No tienes permiso para actualizar solicitudes en este fondo.",
        "SIN_PERMISO",
        403,
      );
    }

    if (!puedeTransicionarEstadoSolicitud(solicitud.estado, nuevoEstado)) {
      throw new ErrorSuscripcion(
        `No es posible pasar una solicitud en estado actual a ${nuevoEstado === "OBSERVADA" ? "Observada" : "Anulada"}.`,
        "ESTADO_INVALIDO",
        409,
      );
    }

    const estadosEsperados: EstadoSolicitudSuscripcion[] =
      nuevoEstado === "OBSERVADA"
        ? ["PENDIENTE_FIRMA", "PENDIENTE_APORTE"]
        : ["BORRADOR_DOCUMENTOS", "PENDIENTE_FIRMA", "PENDIENTE_APORTE", "OBSERVADA"];

    await deps.repositorio.enTransaccion(async (tx) => {
      const ok = await tx.actualizarEstadoSolicitud({
        solicitudId: solicitud.id,
        estadosEsperados,
        nuevoEstado,
        observacionBackoffice: observacion.slice(0, 600),
      });
      if (!ok) {
        throw new ErrorSuscripcion(
          "La solicitud cambió de estado antes de aplicar esta acción.",
          "CONFLICTO_CONCURRENCIA",
          409,
        );
      }

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action:
          nuevoEstado === "OBSERVADA"
            ? "SUSCRIPCION_SOLICITUD_OBSERVADA"
            : "SUSCRIPCION_SOLICITUD_ANULADA",
        entityType: "solicitud_suscripcion",
        entityId: solicitud.id,
        metadata: {
          fondoId: solicitud.fondoId,
          estadoAnterior: solicitud.estado,
          nuevoEstado,
          tieneObservacion: true,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    const actualizada = await deps.repositorio.buscarSolicitudPorId(solicitud.id);
    if (!actualizada) {
      throw new ErrorSuscripcion(
        "No se pudo recuperar la solicitud actualizada.",
        "SOLICITUD_NO_ENCONTRADA",
        404,
      );
    }
    return mapearSolicitudDTO(actualizada);
  }

  return {
    obtenerResumenPortalSuscripcion,
    crearSolicitudSuscripcion,
    obtenerDetalleSolicitudInversionista,
    firmarSolicitudSuscripcion,
    descargarDocumentoFirmado,
    listarSolicitudesBackoffice,
    confirmarAporteSolicitud,
    observarSolicitud: (
      actor: ActorSuscripcion | null | undefined,
      solicitudId: string,
      entrada: { observacion: unknown; ipAddress?: string | null },
    ) => cambiarEstadoConObservacion(actor, solicitudId, "OBSERVADA", entrada),
    anularSolicitud: (
      actor: ActorSuscripcion | null | undefined,
      solicitudId: string,
      entrada: { observacion: unknown; ipAddress?: string | null },
    ) => cambiarEstadoConObservacion(actor, solicitudId, "ANULADA", entrada),
  };
}
