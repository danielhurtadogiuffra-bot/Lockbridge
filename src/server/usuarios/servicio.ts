import crypto from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { debeConfigurarSegundoFactor, requiereSegundoFactor } from "../../lib/acceso";
import {
  calcularExpiracionInvitacion,
  construirEnlaceActivacion,
  generarTokenActivacion,
  hashearTokenActivacion,
} from "./tokens";
import type {
  ActivarInvitacionEntrada,
  ActivarInvitacionResultado,
  ActorAuditoria,
  CambiarClaveTemporalEntrada,
  ConsultaInvitacionRespuesta,
  CrearAdminEntrada,
  CrearAdminResultado,
  EstadoInvitacion,
  FondoResumenUsuario,
  InvitacionPanelItem,
  InvitacionRegistroDb,
  InvitarUsuarioEntrada,
  InvitarUsuarioResultado,
  OriginadorResumenUsuario,
  PanelUsuariosRespuesta,
  ParticipeResumenUsuario,
  RepositorioUsuarios,
  ResultadoCorreoInvitacion,
  RevocarInvitacionEntrada,
  UsuarioPanelItem,
  VincularParticipeEntrada,
  VincularParticipeResultado,
} from "./types";
import {
  ErrorUsuarioDominio,
  normalizarFondosIds,
  normalizarOpcionalId,
  validarClaveNueva,
  validarCorreo,
  validarNombre,
  validarRolUsuario,
} from "./validacion";

export interface DependenciasServicioUsuarios {
  repositorio: RepositorioUsuarios;
  ahora?: () => Date;
  hashClave?: (password: string) => Promise<string>;
  verificarClave?: (input: { hash: string; password: string }) => Promise<boolean>;
  generarId?: () => string;
  enviarCorreoInvitacion?: (input: {
    invitacionId: string;
    email: string;
    nombre: string;
    rol: InvitarUsuarioEntrada["rol"];
    enlaceActivacion: string;
    expiraEn: Date;
    baseUrl: string;
    actor: ActorAuditoria;
    ipAddress?: string | null;
  }) => Promise<ResultadoCorreoInvitacion>;
}

function exigirAdminActivo(actor: ActorAuditoria | null | undefined): ActorAuditoria {
  if (!actor) {
    throw new ErrorUsuarioDominio("Debes iniciar sesión para continuar.", "NO_AUTENTICADO", 401);
  }
  if (actor.rol !== "ADMIN" || actor.requiereCambioClave || debeConfigurarSegundoFactor(actor)) {
    throw new ErrorUsuarioDominio(
      "Solo un administrador con la cuenta activa puede gestionar usuarios.",
      "SIN_PERMISO",
      403,
    );
  }
  return actor;
}

function calcularEstadoInvitacion(invitacion: InvitacionRegistroDb, ahora: Date): EstadoInvitacion {
  if (invitacion.usadaEn) {
    return "ACTIVADA";
  }
  if (invitacion.revocadaEn) {
    return "REVOCADA";
  }
  if (invitacion.expiraEn.getTime() <= ahora.getTime()) {
    return "VENCIDA";
  }
  return "PENDIENTE";
}

function mapearInvitacionPanel(
  invitacion: InvitacionRegistroDb,
  fondosPorId: ReadonlyMap<string, FondoResumenUsuario>,
  participesPorId: ReadonlyMap<string, ParticipeResumenUsuario>,
  originadoresPorId: ReadonlyMap<string, OriginadorResumenUsuario>,
  ahora: Date,
): InvitacionPanelItem {
  const fondosEtiquetas = invitacion.fondosIds.map((id) => {
    const fondo = fondosPorId.get(id);
    return fondo ? `${fondo.nombre} (${fondo.codigo})` : id;
  });
  const participe = invitacion.participeId
    ? (participesPorId.get(invitacion.participeId) ?? null)
    : null;
  const originador = invitacion.originadorId
    ? (originadoresPorId.get(invitacion.originadorId) ?? null)
    : null;

  return {
    id: invitacion.id,
    email: invitacion.email,
    nombre: invitacion.nombre,
    rol: invitacion.rol,
    fondosIds: [...invitacion.fondosIds],
    fondosEtiquetas,
    participeId: invitacion.participeId,
    participeNombre: participe ? participe.nombre : null,
    originadorId: invitacion.originadorId,
    originadorNombre: originador ? `${originador.razonSocial} (RUC ${originador.ruc})` : null,
    expiraEn: invitacion.expiraEn.toISOString(),
    usadaEn: invitacion.usadaEn ? invitacion.usadaEn.toISOString() : null,
    revocadaEn: invitacion.revocadaEn ? invitacion.revocadaEn.toISOString() : null,
    invitadoPorCorreo: invitacion.invitadoPorCorreo,
    createdAt: invitacion.createdAt.toISOString(),
    estado: calcularEstadoInvitacion(invitacion, ahora),
  };
}

export function crearServicioUsuarios(deps: DependenciasServicioUsuarios) {
  const ahora = deps.ahora ?? (() => new Date());
  const hashClave = deps.hashClave ?? hashPassword;
  const verificarClave = deps.verificarClave ?? verifyPassword;
  const generarId = deps.generarId ?? (() => crypto.randomUUID());

  async function crearPrimerAdmin(entrada: CrearAdminEntrada): Promise<CrearAdminResultado> {
    const correo = validarCorreo(entrada.correo);
    const nombre = validarNombre(entrada.nombre);
    const passwordTemporal = validarClaveNueva(entrada.passwordTemporal, "contraseña temporal");
    const passwordHash = await hashClave(passwordTemporal);

    return deps.repositorio.enTransaccion(async (tx) => {
      const existente = await tx.buscarUsuarioPorEmail(correo);
      if (existente) {
        throw new ErrorUsuarioDominio(
          "Ya existe una cuenta registrada con ese correo electrónico.",
          "CORREO_DUPLICADO",
          409,
        );
      }

      const usuario = await tx.crearUsuarioConCredencial({
        id: `usr-${generarId()}`,
        email: correo,
        nombre,
        rol: "ADMIN",
        emailVerified: true,
        twoFactorEnabled: false,
        requiereCambioClave: true,
        passwordHash,
      });

      await tx.registrarAuditoria({
        actorId: usuario.id,
        actorEmail: usuario.email,
        action: "ADMIN_INICIAL_CREADO",
        entityType: "user",
        entityId: usuario.id,
        metadata: {
          rol: "ADMIN",
          requiereCambioClave: true,
          origen: "cli_admin_crear",
        },
        ipAddress: null,
      });

      return {
        id: usuario.id,
        email: usuario.email,
        nombre: usuario.name,
        rol: "ADMIN",
        requiereCambioClave: true,
      };
    });
  }

  async function listarPanelUsuarios(actor: ActorAuditoria): Promise<PanelUsuariosRespuesta> {
    exigirAdminActivo(actor);
    const momento = ahora();

    const [usuariosDb, invitacionesDb, fondosDisponibles, participes, originadores] =
      await Promise.all([
        deps.repositorio.listarUsuariosConRelaciones(),
        deps.repositorio.listarInvitaciones(),
        deps.repositorio.listarFondos(),
        deps.repositorio.listarParticipes(),
        deps.repositorio.listarOriginadores(),
      ]);

    const fondosPorId = new Map(fondosDisponibles.map((fondo) => [fondo.id, fondo]));
    const participesPorId = new Map(participes.map((participe) => [participe.id, participe]));
    const originadoresPorId = new Map(
      originadores.map((originador) => [originador.id, originador]),
    );

    const usuarios: UsuarioPanelItem[] = usuariosDb.map((usuario) => {
      const fondosAsignados: FondoResumenUsuario[] = [];
      const vistos = new Set<string>();
      for (const asignacion of usuario.asignaciones) {
        if (vistos.has(asignacion.fondoId)) continue;
        const fondo = fondosPorId.get(asignacion.fondoId);
        if (fondo) {
          vistos.add(fondo.id);
          fondosAsignados.push(fondo);
        }
      }

      return {
        id: usuario.id,
        email: usuario.email,
        nombre: usuario.name,
        rol: usuario.rol,
        twoFactorEnabled: usuario.twoFactorEnabled,
        requiereCambioClave: usuario.requiereCambioClave,
        createdAt: usuario.createdAt.toISOString(),
        fondos: fondosAsignados,
        participe: usuario.participe
          ? {
              id: usuario.participe.id,
              nombre: usuario.participe.nombre,
              correo: usuario.participe.correo,
              documentoEnmascarado: usuario.participe.documentoEnmascarado,
            }
          : null,
        originador: usuario.originador
          ? {
              id: usuario.originador.id,
              razonSocial: usuario.originador.razonSocial,
              ruc: usuario.originador.ruc,
            }
          : null,
      };
    });

    const invitaciones = invitacionesDb.map((invitacion) =>
      mapearInvitacionPanel(invitacion, fondosPorId, participesPorId, originadoresPorId, momento),
    );

    return {
      usuarios,
      invitaciones,
      fondosDisponibles,
      participes,
      originadores,
    };
  }

  async function invitarUsuario(entrada: InvitarUsuarioEntrada): Promise<InvitarUsuarioResultado> {
    const actor = exigirAdminActivo(entrada.actor);
    const email = validarCorreo(entrada.email);
    const nombre = validarNombre(entrada.nombre);
    const rol = validarRolUsuario(entrada.rol);
    const fondosIds =
      rol === "INVERSIONISTA" || rol === "EMPRESA" ? [] : normalizarFondosIds(entrada.fondosIds);
    const participeId = rol === "INVERSIONISTA" ? normalizarOpcionalId(entrada.participeId) : null;
    const originadorId = rol === "EMPRESA" ? normalizarOpcionalId(entrada.originadorId) : null;

    if (rol !== "INVERSIONISTA" && entrada.participeId) {
      throw new ErrorUsuarioDominio(
        "Solo los usuarios con rol Inversionista pueden vincularse a un partícipe.",
        "PARTICIPE_ROL_INVALIDO",
        400,
      );
    }

    if (rol !== "EMPRESA" && entrada.originadorId) {
      throw new ErrorUsuarioDominio(
        "Solo los usuarios con rol Empresa originadora pueden vincularse a un originador.",
        "ORIGINADOR_ROL_INVALIDO",
        400,
      );
    }

    if (rol === "EMPRESA" && !originadorId) {
      throw new ErrorUsuarioDominio(
        "Selecciona el originador al que pertenecerá este usuario.",
        "ORIGINADOR_REQUERIDO",
        400,
      );
    }

    const momento = ahora();
    const expiraEn = calcularExpiracionInvitacion(momento);
    const { token, tokenHash } = generarTokenActivacion();

    const resultado = await deps.repositorio.enTransaccion(async (tx) => {
      const usuarioExistente = await tx.buscarUsuarioPorEmail(email);
      if (usuarioExistente) {
        throw new ErrorUsuarioDominio(
          "Ya existe un usuario registrado con ese correo electrónico.",
          "USUARIO_DUPLICADO",
          409,
        );
      }

      const fondosValidos =
        fondosIds.length > 0
          ? await tx.listarFondosPorIds(fondosIds)
          : ([] as FondoResumenUsuario[]);
      if (fondosValidos.length !== fondosIds.length) {
        throw new ErrorUsuarioDominio(
          "Uno o más fondos seleccionados no existen.",
          "FONDO_NO_ENCONTRADO",
          400,
        );
      }

      let participe: ParticipeResumenUsuario | null = null;
      if (participeId) {
        participe = await tx.buscarParticipePorId(participeId);
        if (!participe) {
          throw new ErrorUsuarioDominio(
            "El partícipe seleccionado no existe.",
            "PARTICIPE_NO_ENCONTRADO",
            404,
          );
        }
        if (participe.usuarioId) {
          throw new ErrorUsuarioDominio(
            "Ese partícipe ya está vinculado a otra cuenta de usuario.",
            "PARTICIPE_YA_VINCULADO",
            409,
          );
        }

        const invitacionConParticipe = await tx.buscarInvitacionPendientePorParticipe(
          participeId,
          momento,
        );
        if (invitacionConParticipe && invitacionConParticipe.email !== email) {
          throw new ErrorUsuarioDominio(
            "Ese partícipe ya está reservado en otra invitación pendiente.",
            "PARTICIPE_RESERVADO",
            409,
          );
        }
      }

      let originador: OriginadorResumenUsuario | null = null;
      if (originadorId) {
        originador = await tx.buscarOriginadorPorId(originadorId);
        if (!originador) {
          throw new ErrorUsuarioDominio(
            "El originador seleccionado no existe.",
            "ORIGINADOR_NO_ENCONTRADO",
            404,
          );
        }
        if (originador.usuarioId) {
          throw new ErrorUsuarioDominio(
            "Ese originador ya está vinculado a otra cuenta de usuario.",
            "ORIGINADOR_YA_VINCULADO",
            409,
          );
        }

        const invitacionConOriginador = await tx.buscarInvitacionPendientePorOriginador(
          originadorId,
          momento,
        );
        if (invitacionConOriginador && invitacionConOriginador.email !== email) {
          throw new ErrorUsuarioDominio(
            "Ese originador ya está reservado en otra invitación pendiente.",
            "ORIGINADOR_RESERVADO",
            409,
          );
        }
      }

      const revocadasPrevias = await tx.revocarInvitacionesPendientesPorEmail(email, momento);

      const invitacion = await tx.crearInvitacion({
        id: `inv-${generarId()}`,
        email,
        nombre,
        rol,
        fondosIds,
        participeId,
        originadorId,
        tokenHash,
        expiraEn,
        invitadoPorId: actor.id,
        invitadoPorCorreo: actor.email ?? "",
      });

      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "USUARIO_INVITADO",
        entityType: "invitacion_usuario",
        entityId: invitacion.id,
        metadata: {
          emailInvitado: email,
          rol,
          fondosIds,
          participeId,
          originadorId,
          expiraEn: expiraEn.toISOString(),
          reenvioRevocoPrevias: revocadasPrevias,
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      return { invitacion, fondosValidos, participe, originador };
    });

    const fondosPorId = new Map(resultado.fondosValidos.map((fondo) => [fondo.id, fondo]));
    const participesPorId = new Map(
      resultado.participe ? [[resultado.participe.id, resultado.participe]] : [],
    );
    const originadoresPorId = new Map(
      resultado.originador ? [[resultado.originador.id, resultado.originador]] : [],
    );

    const enlaceActivacion = construirEnlaceActivacion(entrada.baseUrl, token);
    let correoInvitacion: ResultadoCorreoInvitacion | undefined;

    if (deps.enviarCorreoInvitacion) {
      try {
        correoInvitacion = await deps.enviarCorreoInvitacion({
          invitacionId: resultado.invitacion.id,
          email,
          nombre,
          rol,
          enlaceActivacion,
          expiraEn,
          baseUrl: entrada.baseUrl,
          actor,
          ipAddress: entrada.ipAddress ?? null,
        });
      } catch (error) {
        const detalle =
          error instanceof Error
            ? error.message.slice(0, 200)
            : "No se pudo enviar el correo de invitación.";
        correoInvitacion = {
          enviado: false,
          proveedor: "SIMULADO",
          envioId: null,
          error: detalle,
        };
      }
    }

    return {
      invitacion: mapearInvitacionPanel(
        resultado.invitacion,
        fondosPorId,
        participesPorId,
        originadoresPorId,
        momento,
      ),
      enlaceActivacion,
      ...(correoInvitacion ? { correoInvitacion } : {}),
    };
  }

  async function consultarInvitacionPorToken(
    tokenCrudo: string,
  ): Promise<ConsultaInvitacionRespuesta> {
    const token = tokenCrudo.trim();
    if (!token || token.length < 16) {
      return {
        valida: false,
        motivo: "INVALIDA",
        mensaje: "El enlace de activación no es válido. Solicita uno nuevo a administración.",
      };
    }

    const invitacion = await deps.repositorio.buscarInvitacionPorTokenHash(
      hashearTokenActivacion(token),
    );
    if (!invitacion) {
      return {
        valida: false,
        motivo: "INVALIDA",
        mensaje: "El enlace de activación no es válido. Solicita uno nuevo a administración.",
      };
    }

    const estado = calcularEstadoInvitacion(invitacion, ahora());
    if (estado === "ACTIVADA") {
      return {
        valida: false,
        motivo: "USADA",
        mensaje:
          "Este enlace de activación ya fue utilizado. Inicia sesión con tu correo y contraseña.",
      };
    }
    if (estado === "REVOCADA") {
      return {
        valida: false,
        motivo: "REVOCADA",
        mensaje: "Este enlace de activación fue revocado o reemplazado por uno más reciente.",
      };
    }
    if (estado === "VENCIDA") {
      return {
        valida: false,
        motivo: "VENCIDA",
        mensaje:
          "Este enlace de activación venció después de 72 horas. Solicita uno nuevo a administración.",
      };
    }

    return {
      valida: true,
      email: invitacion.email,
      nombre: invitacion.nombre,
      rol: invitacion.rol,
      requiereSegundoFactor: requiereSegundoFactor(invitacion.rol),
      expiraEn: invitacion.expiraEn.toISOString(),
    };
  }

  async function activarInvitacion(
    entrada: ActivarInvitacionEntrada,
  ): Promise<ActivarInvitacionResultado> {
    const token = entrada.token.trim();
    if (!token || token.length < 16) {
      throw new ErrorUsuarioDominio(
        "El enlace de activación no es válido.",
        "INVITACION_INVALIDA",
        400,
      );
    }

    const password = validarClaveNueva(entrada.password, "contraseña");
    const passwordHash = await hashClave(password);
    const tokenHash = hashearTokenActivacion(token);
    const momento = ahora();

    return deps.repositorio.enTransaccion(async (tx) => {
      const invitacion = await tx.buscarInvitacionPorTokenHash(tokenHash);
      if (!invitacion) {
        throw new ErrorUsuarioDominio(
          "El enlace de activación no es válido.",
          "INVITACION_INVALIDA",
          404,
        );
      }

      const estado = calcularEstadoInvitacion(invitacion, momento);
      if (estado === "ACTIVADA") {
        throw new ErrorUsuarioDominio(
          "Este enlace de activación ya fue utilizado.",
          "INVITACION_USADA",
          409,
        );
      }
      if (estado === "REVOCADA") {
        throw new ErrorUsuarioDominio(
          "Este enlace de activación fue revocado o reemplazado.",
          "INVITACION_REVOCADA",
          410,
        );
      }
      if (estado === "VENCIDA") {
        throw new ErrorUsuarioDominio(
          "Este enlace de activación venció después de 72 horas.",
          "INVITACION_VENCIDA",
          410,
        );
      }

      const usuarioExistente = await tx.buscarUsuarioPorEmail(invitacion.email);
      if (usuarioExistente) {
        throw new ErrorUsuarioDominio(
          "Ya existe una cuenta activa para este correo electrónico.",
          "USUARIO_DUPLICADO",
          409,
        );
      }

      if (invitacion.participeId) {
        const participe = await tx.buscarParticipePorId(invitacion.participeId);
        if (!participe) {
          throw new ErrorUsuarioDominio(
            "El partícipe asignado a esta invitación ya no existe.",
            "PARTICIPE_NO_ENCONTRADO",
            409,
          );
        }
        if (participe.usuarioId) {
          throw new ErrorUsuarioDominio(
            "El partícipe asignado a esta invitación ya fue vinculado a otra cuenta.",
            "PARTICIPE_YA_VINCULADO",
            409,
          );
        }
      }

      if (invitacion.rol === "EMPRESA") {
        if (!invitacion.originadorId) {
          throw new ErrorUsuarioDominio(
            "Esta invitación no tiene un originador asignado.",
            "ORIGINADOR_REQUERIDO",
            409,
          );
        }
        const originador = await tx.buscarOriginadorPorId(invitacion.originadorId);
        if (!originador) {
          throw new ErrorUsuarioDominio(
            "El originador asignado a esta invitación ya no existe.",
            "ORIGINADOR_NO_ENCONTRADO",
            409,
          );
        }
        if (originador.usuarioId) {
          throw new ErrorUsuarioDominio(
            "El originador asignado a esta invitación ya fue vinculado a otra cuenta.",
            "ORIGINADOR_YA_VINCULADO",
            409,
          );
        }
      }

      const usuario = await tx.crearUsuarioConCredencial({
        id: `usr-${generarId()}`,
        email: invitacion.email,
        nombre: invitacion.nombre,
        rol: invitacion.rol,
        emailVerified: true,
        twoFactorEnabled: false,
        requiereCambioClave: false,
        passwordHash,
      });

      if (
        invitacion.fondosIds.length > 0 &&
        invitacion.rol !== "INVERSIONISTA" &&
        invitacion.rol !== "EMPRESA"
      ) {
        await tx.crearAsignacionesFondo({
          usuarioId: usuario.id,
          fondosIds: invitacion.fondosIds,
          rol: invitacion.rol,
        });
      }

      let participeVinculadoId: string | null = null;
      if (invitacion.participeId && invitacion.rol === "INVERSIONISTA") {
        await tx.actualizarUsuarioIdParticipe(invitacion.participeId, usuario.id);
        participeVinculadoId = invitacion.participeId;
      }

      let originadorVinculadoId: string | null = null;
      if (invitacion.originadorId && invitacion.rol === "EMPRESA") {
        const vinculado = await tx.vincularOriginadorSiDisponible(
          invitacion.originadorId,
          usuario.id,
        );
        if (!vinculado) {
          throw new ErrorUsuarioDominio(
            "El originador asignado a esta invitación ya fue vinculado a otra cuenta.",
            "ORIGINADOR_YA_VINCULADO",
            409,
          );
        }
        originadorVinculadoId = invitacion.originadorId;
      }

      await tx.marcarInvitacionUsada({
        invitacionId: invitacion.id,
        usadaEn: momento,
        usuarioCreadoId: usuario.id,
      });

      await tx.registrarAuditoria({
        actorId: usuario.id,
        actorEmail: usuario.email,
        action: "USUARIO_ACTIVADO",
        entityType: "invitacion_usuario",
        entityId: invitacion.id,
        metadata: {
          usuarioId: usuario.id,
          rol: usuario.rol,
          fondosIds: invitacion.fondosIds,
          participeId: participeVinculadoId,
          originadorId: originadorVinculadoId,
        },
        ipAddress: entrada.ipAddress ?? null,
      });

      if (participeVinculadoId) {
        await tx.registrarAuditoria({
          actorId: usuario.id,
          actorEmail: usuario.email,
          action: "PARTICIPE_VINCULADO",
          entityType: "participe",
          entityId: participeVinculadoId,
          metadata: {
            usuarioId: usuario.id,
            origen: "activacion_invitacion",
          },
          ipAddress: entrada.ipAddress ?? null,
        });
      }

      if (originadorVinculadoId) {
        await tx.registrarAuditoria({
          actorId: usuario.id,
          actorEmail: usuario.email,
          action: "ORIGINADOR_VINCULADO",
          entityType: "originador",
          entityId: originadorVinculadoId,
          metadata: {
            usuarioId: usuario.id,
            origen: "activacion_invitacion",
          },
          ipAddress: entrada.ipAddress ?? null,
        });
      }

      return {
        usuarioId: usuario.id,
        email: usuario.email,
        nombre: usuario.name,
        rol: usuario.rol,
        requiereSegundoFactor: requiereSegundoFactor(usuario.rol),
        participeVinculadoId,
        originadorVinculadoId,
      };
    });
  }

  async function revocarInvitacion(entrada: RevocarInvitacionEntrada): Promise<void> {
    const actor = exigirAdminActivo(entrada.actor);
    const momento = ahora();

    await deps.repositorio.enTransaccion(async (tx) => {
      const invitacion = await tx.buscarInvitacionPorId(entrada.invitacionId);
      if (!invitacion) {
        throw new ErrorUsuarioDominio(
          "No se encontró la invitación indicada.",
          "INVITACION_NO_ENCONTRADA",
          404,
        );
      }

      if (invitacion.usadaEn) {
        throw new ErrorUsuarioDominio(
          "No es posible revocar una invitación que ya fue activada.",
          "INVITACION_USADA",
          409,
        );
      }

      if (invitacion.revocadaEn) {
        return;
      }

      await tx.marcarInvitacionRevocada(invitacion.id, momento);
      await tx.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "USUARIO_INVITACION_REVOCADA",
        entityType: "invitacion_usuario",
        entityId: invitacion.id,
        metadata: {
          emailInvitado: invitacion.email,
          rol: invitacion.rol,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });
  }

  async function vincularParticipeAUsuario(
    entrada: VincularParticipeEntrada,
  ): Promise<VincularParticipeResultado> {
    const actor = exigirAdminActivo(entrada.actor);
    const usuarioId = normalizarOpcionalId(entrada.usuarioId);
    if (!usuarioId) {
      throw new ErrorUsuarioDominio("Selecciona un usuario válido.", "USUARIO_REQUERIDO", 400);
    }
    const participeId = normalizarOpcionalId(entrada.participeId);

    return deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorId(usuarioId);
      if (!usuario) {
        throw new ErrorUsuarioDominio(
          "No se encontró el usuario indicado.",
          "USUARIO_NO_ENCONTRADO",
          404,
        );
      }
      if (usuario.rol !== "INVERSIONISTA") {
        throw new ErrorUsuarioDominio(
          "Solo los usuarios con rol Inversionista pueden vincularse a un partícipe.",
          "PARTICIPE_ROL_INVALIDO",
          400,
        );
      }

      const participeActual = await tx.buscarParticipePorUsuarioId(usuario.id);
      const participeAnteriorId = participeActual?.id ?? null;

      if (participeId === participeAnteriorId) {
        return {
          usuarioId: usuario.id,
          participeId,
          participeAnteriorId,
        };
      }

      if (participeId !== null) {
        const destino = await tx.buscarParticipePorId(participeId);
        if (!destino) {
          throw new ErrorUsuarioDominio(
            "El partícipe seleccionado no existe.",
            "PARTICIPE_NO_ENCONTRADO",
            404,
          );
        }
        if (destino.usuarioId && destino.usuarioId !== usuario.id) {
          throw new ErrorUsuarioDominio(
            "Ese partícipe ya está vinculado a otra cuenta de usuario.",
            "PARTICIPE_YA_VINCULADO",
            409,
          );
        }
      }

      if (participeAnteriorId) {
        await tx.actualizarUsuarioIdParticipe(participeAnteriorId, null);
        await tx.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "PARTICIPE_DESVINCULADO",
          entityType: "participe",
          entityId: participeAnteriorId,
          metadata: {
            usuarioId: usuario.id,
            usuarioEmail: usuario.email,
            reemplazadoPor: participeId,
          },
          ipAddress: entrada.ipAddress ?? null,
        });
      }

      if (participeId) {
        await tx.actualizarUsuarioIdParticipe(participeId, usuario.id);
        await tx.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "PARTICIPE_VINCULADO",
          entityType: "participe",
          entityId: participeId,
          metadata: {
            usuarioId: usuario.id,
            usuarioEmail: usuario.email,
            participeAnteriorId,
          },
          ipAddress: entrada.ipAddress ?? null,
        });
      }

      return {
        usuarioId: usuario.id,
        participeId,
        participeAnteriorId,
      };
    });
  }

  async function cambiarClaveTemporal(entrada: CambiarClaveTemporalEntrada): Promise<void> {
    if (!entrada.claveActual || typeof entrada.claveActual !== "string") {
      throw new ErrorUsuarioDominio(
        "Ingresa tu contraseña temporal actual.",
        "CLAVE_ACTUAL_REQUERIDA",
        400,
      );
    }

    const claveNueva = validarClaveNueva(entrada.claveNueva, "nueva contraseña");
    if (claveNueva === entrada.claveActual) {
      throw new ErrorUsuarioDominio(
        "La nueva contraseña debe ser distinta de la contraseña temporal.",
        "CLAVE_IGUAL",
        400,
      );
    }

    const passwordHashNuevo = await hashClave(claveNueva);

    await deps.repositorio.enTransaccion(async (tx) => {
      const usuario = await tx.buscarUsuarioPorId(entrada.usuarioId);
      if (!usuario) {
        throw new ErrorUsuarioDominio(
          "No se encontró tu cuenta de usuario.",
          "NO_AUTENTICADO",
          401,
        );
      }

      const hashActual = await tx.obtenerPasswordHashCredencial(usuario.id);
      if (!hashActual) {
        throw new ErrorUsuarioDominio(
          "No se encontró una credencial de acceso para esta cuenta.",
          "CREDENCIAL_NO_ENCONTRADA",
          400,
        );
      }

      const coincide = await verificarClave({
        hash: hashActual,
        password: entrada.claveActual,
      });
      if (!coincide) {
        throw new ErrorUsuarioDominio(
          "La contraseña temporal actual no coincide.",
          "CLAVE_ACTUAL_INVALIDA",
          401,
        );
      }

      await tx.actualizarPasswordYQuitarCambioObligatorio({
        usuarioId: usuario.id,
        passwordHash: passwordHashNuevo,
      });

      await tx.registrarAuditoria({
        actorId: usuario.id,
        actorEmail: usuario.email,
        action: "USUARIO_CLAVE_TEMPORAL_CAMBIADA",
        entityType: "user",
        entityId: usuario.id,
        metadata: {
          rol: usuario.rol,
          requiereCambioClave: false,
        },
        ipAddress: entrada.ipAddress ?? null,
      });
    });
  }

  return {
    crearPrimerAdmin,
    listarPanelUsuarios,
    invitarUsuario,
    consultarInvitacionPorToken,
    activarInvitacion,
    revocarInvitacion,
    vincularParticipeAUsuario,
    cambiarClaveTemporal,
  };
}
