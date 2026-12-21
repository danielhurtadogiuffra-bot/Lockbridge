import crypto from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { ProveedorCorreo } from "../../integrations/correo";
import {
  ETIQUETA_PERFIL_RESULTADO,
  ErrorRegistro,
  RESPUESTAS_PERFIL_INICIALES,
  calcularPerfilInversionista,
  calcularProgresoAlta,
  calcularVigenciaHasta,
  coincideTitularCuenta,
  enmascararCuentaRegistro,
  enmascararDocumentoRegistro,
  normalizarCorreoRegistro,
  normalizarRespuestasPerfil,
  obtenerNombreTitularFicha,
  validarCuentaPagosEntrada,
  validarFichaClienteEntrada,
  validarRegistroEntrada,
  type EstadoAlta,
  type FichaClienteDTO,
  type MisDatosRegistroDTO,
  type PerfilInversionistaDTO,
} from "../../lib/registro";
import { renderizarCorreoVerificacion } from "./correo";
import {
  calcularExpiracionVerificacion,
  construirEnlaceVerificacion,
  construirIdentifierVerificacion,
  extraerUsuarioIdDeIdentifier,
  generarTokenVerificacion,
  hashearTokenVerificacion,
} from "./tokens";
import type {
  ActorRegistro,
  FichaClienteDb,
  PerfilInversionistaDb,
  ReenviarVerificacionResultado,
  RegistrarInversionistaResultado,
  RepositorioRegistro,
  VerificarCorreoResultado,
} from "./types";

export interface DependenciasServicioRegistro {
  repositorio: RepositorioRegistro;
  proveedorCorreo: ProveedorCorreo;
  remitente: string;
  exponerEnlaceSimulado?: boolean;
  ahora?: () => Date;
  hashClave?: (password: string) => Promise<string>;
  generarId?: () => string;
}

function mapearFichaDto(row: FichaClienteDb): FichaClienteDTO {
  return {
    id: row.id,
    estadoAlta: row.estadoAlta,
    tipoDocumento: row.tipoDocumento,
    numeroDocumento: row.numeroDocumento,
    nombres: row.nombres,
    apellidos: row.apellidos,
    razonSocial: row.razonSocial,
    telefono: row.telefono,
    direccionCompleta: row.direccionCompleta,
    distrito: row.distrito,
    ciudad: row.ciudad,
    ocupacion: row.ocupacion,
    origenFondos: row.origenFondos,
    origenFondosDetalle: row.origenFondosDetalle,
    esPep: row.esPep,
    pepDetalle: row.pepDetalle,
    aceptaPrivacidad: row.aceptaPrivacidad,
    aceptaPrivacidadEn: row.aceptaPrivacidadEn ? row.aceptaPrivacidadEn.toISOString() : null,
    vigenteHasta: row.vigenteHasta ? row.vigenteHasta.toISOString() : null,
    completadaEn: row.completadaEn ? row.completadaEn.toISOString() : null,
    bancoPago: row.bancoPago,
    tipoCuentaPago: row.tipoCuentaPago,
    monedaCuentaPago: row.monedaCuentaPago,
    numeroCuentaPago: row.numeroCuentaPago,
    cciPago: row.cciPago,
    titularCuentaPago: row.titularCuentaPago,
    titularidadConfirmada: row.titularidadConfirmada,
    cuentaActualizadaEn: row.cuentaActualizadaEn ? row.cuentaActualizadaEn.toISOString() : null,
    enviadoRevisionEn: row.enviadoRevisionEn ? row.enviadoRevisionEn.toISOString() : null,
    observacionCumplimiento: row.observacionCumplimiento,
  };
}

function mapearPerfilDto(row: PerfilInversionistaDb): PerfilInversionistaDTO {
  const respuestas = normalizarRespuestasPerfil(row.respuestasJson) ?? RESPUESTAS_PERFIL_INICIALES;
  return {
    id: row.id,
    respuestas,
    puntaje: row.puntaje,
    resultado: row.resultado,
    etiqueta: ETIQUETA_PERFIL_RESULTADO[row.resultado],
    explicacion: row.explicacion,
    esCalificadoDeclarado: row.esCalificadoDeclarado,
    completadoEn: row.completadoEn.toISOString(),
  };
}

function exigirActorPortalInversionista(actor: ActorRegistro | null | undefined): ActorRegistro {
  if (!actor) {
    throw new ErrorRegistro("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  return actor;
}

export function crearServicioRegistro(deps: DependenciasServicioRegistro) {
  const ahora = deps.ahora ?? (() => new Date());
  const hashClave = deps.hashClave ?? hashPassword;
  const generarId = deps.generarId ?? (() => crypto.randomUUID());
  const exponerEnlaceSimulado =
    Boolean(deps.exponerEnlaceSimulado) && deps.proveedorCorreo.tipo === "SIMULADO";

  async function despacharCorreoVerificacion(params: {
    usuarioId: string;
    email: string;
    nombre: string;
    token: string;
    tokenHash: string;
    expiraEn: Date;
    baseUrl: string;
    accionExito: "REGISTRO_CORREO_VERIFICACION_ENVIADO" | "REGISTRO_CORREO_VERIFICACION_REENVIADO";
    ipAddress?: string | null;
  }): Promise<{ enviado: boolean; enlaceSimulado: string | null }> {
    const enlace = construirEnlaceVerificacion(params.baseUrl, params.token);
    const render = renderizarCorreoVerificacion({
      nombre: params.nombre,
      enlaceVerificacion: enlace,
      expiraEn: params.expiraEn,
      usarLogoDataUri: false,
    });

    const resultado = await deps.proveedorCorreo.enviar({
      para: params.email,
      asunto: render.asunto,
      html: render.html,
      texto: render.texto,
      remitente: deps.remitente,
      etiqueta: "verificacion_correo_registro",
      idempotencia: `verif-${params.usuarioId}-${params.tokenHash.slice(0, 16)}`,
    });

    await deps.repositorio.registrarAuditoria({
      actorId: params.usuarioId,
      actorEmail: params.email,
      action: resultado.ok ? params.accionExito : "REGISTRO_CORREO_VERIFICACION_FALLIDO",
      entityType: "user",
      entityId: params.usuarioId,
      metadata: {
        proveedor: resultado.proveedor,
        mensajeId: resultado.ok ? resultado.mensajeId : null,
        error: resultado.ok ? null : resultado.error.slice(0, 200),
        expiraEn: params.expiraEn.toISOString(),
        tokenHashPrefijo: params.tokenHash.slice(0, 12),
      },
      ipAddress: params.ipAddress ?? null,
    });

    return {
      enviado: resultado.ok,
      enlaceSimulado: resultado.ok && exponerEnlaceSimulado ? enlace : null,
    };
  }

  async function registrarInversionista(entrada: {
    payload: unknown;
    baseUrl: string;
    ipAddress?: string | null;
  }): Promise<RegistrarInversionistaResultado> {
    const datos = validarRegistroEntrada(entrada.payload);
    const passwordHash = await hashClave(datos.password);
    const momento = ahora();
    const expiraEn = calcularExpiracionVerificacion(momento);
    const { token, tokenHash } = generarTokenVerificacion();
    const nombreCompleto = `${datos.nombres} ${datos.apellidos}`.trim();

    const usuario = await deps.repositorio.enTransaccion(async (tx) => {
      const existente = await tx.buscarUsuarioPorEmail(datos.email);
      if (existente) {
        throw new ErrorRegistro(
          "Ya existe una cuenta registrada con ese correo electrónico. Si es tuya, inicia sesión.",
          "CORREO_DUPLICADO",
          409,
          "email",
        );
      }

      const nuevo = await tx.crearUsuarioInversionista({
        id: `usr-${generarId()}`,
        email: datos.email,
        nombre: nombreCompleto,
        passwordHash,
      });

      const ficha = await tx.crearFichaInicial({
        usuarioId: nuevo.id,
        nombres: datos.nombres,
        apellidos: datos.apellidos,
        telefono: datos.telefono,
        aceptaPrivacidadEn: momento,
      });

      await tx.reemplazarTokenVerificacion({
        id: `vrc-${generarId()}`,
        identifier: construirIdentifierVerificacion(nuevo.id),
        tokenHash,
        expiraEn,
      });

      await tx.registrarAuditoria({
        actorId: nuevo.id,
        actorEmail: nuevo.email,
        action: "REGISTRO_CUENTA_CREADA",
        entityType: "user",
        entityId: nuevo.id,
        metadata: {
          rol: "INVERSIONISTA",
          fichaId: ficha.id,
          estadoAlta: "CORREO_PENDIENTE",
          aceptaPrivacidad: true,
          tokenHashPrefijo: tokenHash.slice(0, 12),
          expiraEn: expiraEn.toISOString(),
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      return nuevo;
    });

    const despacho = await despacharCorreoVerificacion({
      usuarioId: usuario.id,
      email: usuario.email,
      nombre: datos.nombres,
      token,
      tokenHash,
      expiraEn,
      baseUrl: entrada.baseUrl,
      accionExito: "REGISTRO_CORREO_VERIFICACION_ENVIADO",
      ipAddress: entrada.ipAddress ?? null,
    });

    return {
      usuarioId: usuario.id,
      email: usuario.email,
      correoEnviado: despacho.enviado,
      proveedorCorreo: deps.proveedorCorreo.tipo,
      enlaceVerificacionSimulado: despacho.enlaceSimulado,
    };
  }

  async function reenviarVerificacionCorreo(entrada: {
    email: unknown;
    baseUrl: string;
    ipAddress?: string | null;
  }): Promise<ReenviarVerificacionResultado> {
    const email = normalizarCorreoRegistro(entrada.email);
    const momento = ahora();
    const expiraEn = calcularExpiracionVerificacion(momento);
    const { token, tokenHash } = generarTokenVerificacion();

    const destino = await deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorEmail(email);
      if (!usuario || usuario.emailVerified) {
        return null;
      }
      await tx.reemplazarTokenVerificacion({
        id: `vrc-${generarId()}`,
        identifier: construirIdentifierVerificacion(usuario.id),
        tokenHash,
        expiraEn,
      });
      return usuario;
    });

    if (!destino) {
      return {
        ok: true,
        mensaje:
          "Si el correo corresponde a una cuenta pendiente de verificación, enviamos un nuevo enlace.",
        enlaceVerificacionSimulado: null,
      };
    }

    const primerNombre = destino.name.split(/\s+/)[0] || destino.name;
    const despacho = await despacharCorreoVerificacion({
      usuarioId: destino.id,
      email: destino.email,
      nombre: primerNombre,
      token,
      tokenHash,
      expiraEn,
      baseUrl: entrada.baseUrl,
      accionExito: "REGISTRO_CORREO_VERIFICACION_REENVIADO",
      ipAddress: entrada.ipAddress ?? null,
    });

    return {
      ok: true,
      mensaje:
        "Si el correo corresponde a una cuenta pendiente de verificación, enviamos un nuevo enlace.",
      enlaceVerificacionSimulado: despacho.enlaceSimulado,
    };
  }

  async function verificarCorreo(entrada: {
    token: unknown;
    ipAddress?: string | null;
  }): Promise<VerificarCorreoResultado> {
    const tokenLimpio = typeof entrada.token === "string" ? entrada.token.trim() : "";
    if (tokenLimpio.length < 16 || tokenLimpio.length > 256) {
      throw new ErrorRegistro(
        "El enlace de verificación no es válido o ya fue utilizado.",
        "TOKEN_INVALIDO",
        400,
      );
    }

    const tokenHash = hashearTokenVerificacion(tokenLimpio);
    const momento = ahora();

    return deps.repositorio.enTransaccion(async (tx) => {
      const registro = await tx.buscarTokenVerificacionPorHash(tokenHash);
      if (!registro) {
        throw new ErrorRegistro(
          "El enlace de verificación no es válido o ya fue utilizado.",
          "TOKEN_INVALIDO",
          400,
        );
      }

      if (registro.expiresAt.getTime() <= momento.getTime()) {
        await tx.consumirTokenVerificacion(registro.id, tokenHash);
        throw new ErrorRegistro(
          "El enlace de verificación venció. Solicita un nuevo enlace para confirmar tu correo.",
          "TOKEN_EXPIRADO",
          400,
        );
      }

      const usuarioId = extraerUsuarioIdDeIdentifier(registro.identifier);
      if (!usuarioId) {
        throw new ErrorRegistro("El enlace de verificación no es válido.", "TOKEN_INVALIDO", 400);
      }

      const consumido = await tx.consumirTokenVerificacion(registro.id, tokenHash);
      if (!consumido) {
        throw new ErrorRegistro(
          "El enlace de verificación ya fue utilizado.",
          "TOKEN_INVALIDO",
          400,
        );
      }

      const usuario = await tx.marcarCorreoVerificado(usuarioId);
      const fichaActual = await tx.buscarFichaPorUsuarioId(usuarioId);
      const nuevoEstado: EstadoAlta =
        !fichaActual || fichaActual.estadoAlta === "CORREO_PENDIENTE"
          ? "EN_COMPLETADO"
          : fichaActual.estadoAlta;

      const ficha = await tx.actualizarEstadoAltaFicha({
        usuarioId,
        estadoAlta: nuevoEstado,
      });

      await tx.registrarAuditoria({
        actorId: usuario.id,
        actorEmail: usuario.email,
        action: "REGISTRO_CORREO_VERIFICADO",
        entityType: "user",
        entityId: usuario.id,
        metadata: {
          estadoAlta: ficha.estadoAlta,
          tokenHashPrefijo: tokenHash.slice(0, 12),
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      return {
        ok: true,
        email: usuario.email,
        ficha: mapearFichaDto(ficha),
      };
    });
  }

  async function obtenerMisDatos(usuarioId: string): Promise<MisDatosRegistroDTO> {
    const [usuario, fichaDb, perfilDb, tieneParticipeVinculado] = await Promise.all([
      deps.repositorio.buscarUsuarioPorId(usuarioId),
      deps.repositorio.buscarFichaPorUsuarioId(usuarioId),
      deps.repositorio.buscarPerfilPorUsuarioId(usuarioId),
      deps.repositorio.existeParticipeVinculadoPorUsuarioId(usuarioId),
    ]);

    if (!usuario) {
      throw new ErrorRegistro("No se encontró el usuario autenticado.", "NO_ENCONTRADO", 404);
    }

    const ficha = fichaDb ? mapearFichaDto(fichaDb) : null;
    const perfil = perfilDb ? mapearPerfilDto(perfilDb) : null;
    const progreso = calcularProgresoAlta({
      emailVerified: usuario.emailVerified,
      ficha,
      perfil,
      ahora: ahora(),
    });

    return {
      usuario: {
        id: usuario.id,
        nombre: usuario.name,
        email: usuario.email,
        emailVerified: usuario.emailVerified,
      },
      ficha,
      perfil,
      tieneParticipeVinculado,
      progreso,
    };
  }

  async function guardarFichaCliente(entrada: {
    actor: ActorRegistro;
    payload: unknown;
    ipAddress?: string | null;
  }): Promise<MisDatosRegistroDTO> {
    const actor = exigirActorPortalInversionista(entrada.actor);
    const datos = validarFichaClienteEntrada(entrada.payload);
    const momento = ahora();
    const vigenteHasta = calcularVigenciaHasta(momento);

    await deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorId(actor.id);
      if (!usuario) {
        throw new ErrorRegistro("No se encontró el usuario autenticado.", "NO_ENCONTRADO", 404);
      }

      const fichaActual = await tx.buscarFichaPorUsuarioId(actor.id);
      let estadoAlta: EstadoAlta;
      if (!usuario.emailVerified) {
        estadoAlta = "CORREO_PENDIENTE";
      } else if (!fichaActual || fichaActual.estadoAlta === "CORREO_PENDIENTE") {
        estadoAlta = "EN_COMPLETADO";
      } else if (fichaActual.estadoAlta === "OBSERVADO") {
        estadoAlta = "EN_COMPLETADO";
      } else {
        estadoAlta = fichaActual.estadoAlta;
      }

      const nuevoTitular = obtenerNombreTitularFicha(datos);
      const invalidarTitularidadCuenta = Boolean(
        fichaActual?.titularCuentaPago &&
        nuevoTitular &&
        !coincideTitularCuenta(nuevoTitular, fichaActual.titularCuentaPago),
      );

      const ficha = await tx.guardarFichaDatos({
        usuarioId: actor.id,
        estadoAlta,
        tipoDocumento: datos.tipoDocumento,
        numeroDocumento: datos.numeroDocumento,
        nombres: datos.nombres,
        apellidos: datos.apellidos,
        razonSocial: datos.razonSocial,
        telefono: datos.telefono,
        direccionCompleta: datos.direccionCompleta,
        distrito: datos.distrito,
        ciudad: datos.ciudad,
        ocupacion: datos.ocupacion,
        origenFondos: datos.origenFondos,
        origenFondosDetalle: datos.origenFondosDetalle,
        esPep: datos.esPep,
        pepDetalle: datos.pepDetalle,
        completadaEn: momento,
        vigenteHasta,
        invalidarTitularidadCuenta,
      });

      const nombreVisible =
        datos.tipoDocumento === "RUC" && datos.razonSocial
          ? datos.razonSocial
          : `${datos.nombres} ${datos.apellidos}`.trim();
      await tx.actualizarNombreUsuario(actor.id, nombreVisible);

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? usuario.email,
        action: "FICHA_CLIENTE_GUARDADA",
        entityType: "ficha_cliente",
        entityId: ficha.id,
        metadata: {
          estadoAlta: ficha.estadoAlta,
          tipoDocumento: datos.tipoDocumento,
          documentoEnmascarado: enmascararDocumentoRegistro(datos.numeroDocumento),
          origenFondos: datos.origenFondos,
          esPep: datos.esPep,
          vigenteHasta: vigenteHasta.toISOString(),
          invalidarTitularidadCuenta,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    return obtenerMisDatos(actor.id);
  }

  async function guardarPerfilInversionista(entrada: {
    actor: ActorRegistro;
    payload: unknown;
    ipAddress?: string | null;
  }): Promise<MisDatosRegistroDTO> {
    const actor = exigirActorPortalInversionista(entrada.actor);
    const body =
      entrada.payload && typeof entrada.payload === "object"
        ? (entrada.payload as Record<string, unknown>)
        : {};
    const calculo = calcularPerfilInversionista(body.respuestas ?? body);
    const esCalificadoDeclarado = body.esCalificadoDeclarado === true;
    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorId(actor.id);
      if (!usuario) {
        throw new ErrorRegistro("No se encontró el usuario autenticado.", "NO_ENCONTRADO", 404);
      }

      const perfil = await tx.upsertPerfilInversionista({
        usuarioId: actor.id,
        respuestasJson: calculo.respuestas as unknown as Record<string, string>,
        puntaje: calculo.puntaje,
        resultado: calculo.resultado,
        explicacion: calculo.explicacion,
        esCalificadoDeclarado,
        completadoEn: momento,
      });

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? usuario.email,
        action: "PERFIL_INVERSIONISTA_GUARDADO",
        entityType: "perfil_inversionista",
        entityId: perfil.id,
        metadata: {
          puntaje: calculo.puntaje,
          resultado: calculo.resultado,
          esCalificadoDeclarado,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    return obtenerMisDatos(actor.id);
  }

  async function guardarCuentaPagos(entrada: {
    actor: ActorRegistro;
    payload: unknown;
    ipAddress?: string | null;
  }): Promise<MisDatosRegistroDTO> {
    const actor = exigirActorPortalInversionista(entrada.actor);
    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorId(actor.id);
      if (!usuario) {
        throw new ErrorRegistro("No se encontró el usuario autenticado.", "NO_ENCONTRADO", 404);
      }

      const fichaActual = await tx.buscarFichaPorUsuarioId(actor.id);
      const titularEsperado = fichaActual ? obtenerNombreTitularFicha(fichaActual) : null;
      const datos = validarCuentaPagosEntrada(entrada.payload, titularEsperado);

      const ficha = await tx.guardarCuentaPagosFicha({
        usuarioId: actor.id,
        bancoPago: datos.bancoPago,
        tipoCuentaPago: datos.tipoCuentaPago,
        monedaCuentaPago: datos.monedaCuentaPago,
        numeroCuentaPago: datos.numeroCuentaPago,
        cciPago: datos.cciPago,
        titularCuentaPago: datos.titularCuentaPago,
        titularidadConfirmada: datos.titularidadConfirmada,
        cuentaActualizadaEn: momento,
      });

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? usuario.email,
        action: "CUENTA_PAGOS_GUARDADA",
        entityType: "ficha_cliente",
        entityId: ficha.id,
        metadata: {
          bancoPago: datos.bancoPago,
          tipoCuentaPago: datos.tipoCuentaPago,
          monedaCuentaPago: datos.monedaCuentaPago,
          cuentaEnmascarada: enmascararCuentaRegistro(datos.numeroCuentaPago),
          tieneCci: Boolean(datos.cciPago),
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    return obtenerMisDatos(actor.id);
  }

  async function enviarAltaARevision(entrada: {
    actor: ActorRegistro;
    ipAddress?: string | null;
  }): Promise<MisDatosRegistroDTO> {
    const actor = exigirActorPortalInversionista(entrada.actor);
    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorId(actor.id);
      if (!usuario) {
        throw new ErrorRegistro("No se encontró el usuario autenticado.", "NO_ENCONTRADO", 404);
      }
      const fichaActual = await tx.buscarFichaPorUsuarioId(actor.id);
      if (!fichaActual) {
        throw new ErrorRegistro(
          "Completa tu ficha de cliente antes de enviar tu alta a revisión.",
          "FICHA_INCOMPLETA",
          400,
        );
      }

      const perfilActual = await tx.buscarPerfilPorUsuarioId(actor.id);
      const progreso = calcularProgresoAlta({
        emailVerified: usuario.emailVerified,
        ficha: mapearFichaDto(fichaActual),
        perfil: perfilActual ? mapearPerfilDto(perfilActual) : null,
        ahora: momento,
      });

      if (!progreso.correoVerificado) {
        throw new ErrorRegistro(
          "Confirma primero tu correo electrónico antes de enviar tu alta a revisión.",
          "ESTADO_INVALIDO",
          400,
        );
      }
      if (!progreso.fichaCompleta || progreso.fichaVencida) {
        throw new ErrorRegistro(
          "Completa y guarda una ficha de registro de cliente vigente antes de enviar a revisión.",
          "FICHA_INCOMPLETA",
          400,
        );
      }
      if (!progreso.perfilCompleto) {
        throw new ErrorRegistro(
          "Completa tu perfil de inversionista antes de enviar tu alta a revisión.",
          "FICHA_INCOMPLETA",
          400,
        );
      }
      if (!progreso.cuentaPagosCompleta) {
        throw new ErrorRegistro(
          "Registra una cuenta de pagos a nombre del titular antes de enviar tu alta a revisión.",
          "FICHA_INCOMPLETA",
          400,
        );
      }
      if (fichaActual.estadoAlta !== "EN_COMPLETADO" && fichaActual.estadoAlta !== "OBSERVADO") {
        throw new ErrorRegistro(
          "Tu alta ya fue enviada a revisión o no admite un nuevo envío en este estado.",
          "ESTADO_INVALIDO",
          409,
        );
      }

      const ficha = await tx.actualizarEstadoAltaFicha({
        usuarioId: actor.id,
        estadoAlta: "PENDIENTE_VERIFICACION",
        enviadoRevisionEn: momento,
        limpiarObservacion: true,
      });

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? usuario.email,
        action: "ALTA_ENVIADA_REVISION",
        entityType: "ficha_cliente",
        entityId: ficha.id,
        metadata: {
          estadoAnterior: fichaActual.estadoAlta,
          estadoNuevo: "PENDIENTE_VERIFICACION",
          vigenteHasta: ficha.vigenteHasta ? ficha.vigenteHasta.toISOString() : null,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });

    return obtenerMisDatos(actor.id);
  }

  return {
    registrarInversionista,
    reenviarVerificacionCorreo,
    verificarCorreo,
    obtenerMisDatos,
    guardarFichaCliente,
    guardarPerfilInversionista,
    guardarCuentaPagos,
    enviarAltaARevision,
  };
}

export type ServicioRegistro = ReturnType<typeof crearServicioRegistro>;
