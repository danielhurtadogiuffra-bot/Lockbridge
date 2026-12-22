import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  EventoAuditoriaNuevo,
  FondoResumenUsuario,
  InvitacionRegistroDb,
  OriginadorResumenUsuario,
  ParticipeResumenUsuario,
  RepositorioUsuarios,
  RepositorioUsuariosTx,
  UsuarioRegistroDb,
} from "./types";

function mapearUsuario(row: {
  id: string;
  email: string;
  name: string;
  rol: UsuarioRegistroDb["rol"];
  emailVerified: boolean;
  twoFactorEnabled: boolean | null;
  requiereCambioClave: boolean;
  createdAt: Date;
}): UsuarioRegistroDb {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    rol: row.rol,
    emailVerified: row.emailVerified,
    twoFactorEnabled: Boolean(row.twoFactorEnabled),
    requiereCambioClave: Boolean(row.requiereCambioClave),
    createdAt: row.createdAt,
  };
}

function crearTxAdapter(tx: Prisma.TransactionClient): RepositorioUsuariosTx {
  return {
    async buscarUsuarioPorEmail(email) {
      const row = await tx.user.findUnique({ where: { email } });
      return row ? mapearUsuario(row) : null;
    },

    async buscarUsuarioPorId(id) {
      const row = await tx.user.findUnique({ where: { id } });
      return row ? mapearUsuario(row) : null;
    },

    async crearUsuarioConCredencial(input) {
      const usuario = await tx.user.create({
        data: {
          id: input.id,
          email: input.email,
          name: input.nombre,
          rol: input.rol,
          emailVerified: input.emailVerified,
          twoFactorEnabled: input.twoFactorEnabled,
          requiereCambioClave: input.requiereCambioClave,
        },
      });

      await tx.account.create({
        data: {
          id: `${usuario.id}-credential`,
          accountId: usuario.id,
          providerId: "credential",
          userId: usuario.id,
          password: input.passwordHash,
        },
      });

      return mapearUsuario(usuario);
    },

    async obtenerPasswordHashCredencial(usuarioId) {
      const cuenta = await tx.account.findFirst({
        where: {
          userId: usuarioId,
          providerId: "credential",
        },
        select: { password: true },
      });
      return cuenta?.password ?? null;
    },

    async actualizarPasswordYQuitarCambioObligatorio(input) {
      const cuenta = await tx.account.findFirst({
        where: {
          userId: input.usuarioId,
          providerId: "credential",
        },
        select: { id: true },
      });
      if (cuenta) {
        await tx.account.update({
          where: { id: cuenta.id },
          data: { password: input.passwordHash },
        });
      }
      await tx.user.update({
        where: { id: input.usuarioId },
        data: { requiereCambioClave: false },
      });
    },

    async crearAsignacionesFondo(input) {
      for (const fondoId of input.fondosIds) {
        await tx.asignacionFondo.upsert({
          where: {
            usuarioId_fondoId_rol: {
              usuarioId: input.usuarioId,
              fondoId,
              rol: input.rol,
            },
          },
          update: {},
          create: {
            usuarioId: input.usuarioId,
            fondoId,
            rol: input.rol,
          },
        });
      }
    },

    async listarFondosPorIds(ids) {
      if (ids.length === 0) return [];
      const rows = await tx.fondo.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
        },
      });
      return rows;
    },

    async buscarParticipePorId(id) {
      return tx.participe.findUnique({
        where: { id },
        select: {
          id: true,
          nombre: true,
          correo: true,
          documentoEnmascarado: true,
          usuarioId: true,
        },
      });
    },

    async buscarParticipePorUsuarioId(usuarioId) {
      return tx.participe.findUnique({
        where: { usuarioId },
        select: {
          id: true,
          nombre: true,
          correo: true,
          documentoEnmascarado: true,
          usuarioId: true,
        },
      });
    },

    async actualizarUsuarioIdParticipe(participeId, usuarioId) {
      await tx.participe.update({
        where: { id: participeId },
        data: { usuarioId },
      });
    },

    async buscarOriginadorPorId(id) {
      return tx.originador.findUnique({
        where: { id },
        select: {
          id: true,
          razonSocial: true,
          ruc: true,
          contactoNombre: true,
          usuarioId: true,
        },
      });
    },

    async vincularOriginadorSiDisponible(originadorId, usuarioId) {
      const resultado = await tx.originador.updateMany({
        where: {
          id: originadorId,
          usuarioId: null,
        },
        data: {
          usuarioId,
        },
      });
      return resultado.count === 1;
    },

    async buscarInvitacionPorId(id) {
      return tx.invitacionUsuario.findUnique({ where: { id } });
    },

    async buscarInvitacionPorTokenHash(tokenHash) {
      return tx.invitacionUsuario.findUnique({ where: { tokenHash } });
    },

    async buscarInvitacionPendientePorParticipe(participeId, ahora) {
      return tx.invitacionUsuario.findFirst({
        where: {
          participeId,
          usadaEn: null,
          revocadaEn: null,
          expiraEn: { gt: ahora },
        },
      });
    },

    async buscarInvitacionPendientePorOriginador(originadorId, ahora) {
      return tx.invitacionUsuario.findFirst({
        where: {
          originadorId,
          usadaEn: null,
          revocadaEn: null,
          expiraEn: { gt: ahora },
        },
      });
    },

    async revocarInvitacionesPendientesPorEmail(email, ahora) {
      const resultado = await tx.invitacionUsuario.updateMany({
        where: {
          email,
          usadaEn: null,
          revocadaEn: null,
        },
        data: { revocadaEn: ahora },
      });
      return resultado.count;
    },

    async crearInvitacion(input) {
      return tx.invitacionUsuario.create({
        data: {
          id: input.id,
          email: input.email,
          nombre: input.nombre,
          rol: input.rol,
          fondosIds: input.fondosIds,
          participeId: input.participeId,
          originadorId: input.originadorId,
          tokenHash: input.tokenHash,
          expiraEn: input.expiraEn,
          invitadoPorId: input.invitadoPorId,
          invitadoPorCorreo: input.invitadoPorCorreo,
        },
      });
    },

    async marcarInvitacionUsada(input) {
      await tx.invitacionUsuario.update({
        where: { id: input.invitacionId },
        data: {
          usadaEn: input.usadaEn,
          usuarioCreadoId: input.usuarioCreadoId,
        },
      });
    },

    async marcarInvitacionRevocada(invitacionId, revocadaEn) {
      await tx.invitacionUsuario.update({
        where: { id: invitacionId },
        data: { revocadaEn },
      });
    },

    async registrarAuditoria(evento: EventoAuditoriaNuevo) {
      await tx.auditLog.create({
        data: {
          actorId: evento.actorId,
          actorEmail: evento.actorEmail,
          action: evento.action,
          entityType: evento.entityType,
          entityId: evento.entityId,
          metadata: (evento.metadata ?? {}) as Prisma.InputJsonValue,
          ipAddress: evento.ipAddress ?? null,
        },
      });
    },
  };
}

export function crearRepositorioUsuariosPrisma(prisma: PrismaClient): RepositorioUsuarios {
  return {
    async enTransaccion<T>(fn: (tx: RepositorioUsuariosTx) => Promise<T>): Promise<T> {
      return prisma.$transaction(async (tx) => fn(crearTxAdapter(tx)));
    },

    async listarUsuariosConRelaciones() {
      const [usuarios, participes, originadores] = await Promise.all([
        prisma.user.findMany({
          orderBy: { createdAt: "desc" },
          include: {
            asignaciones: {
              select: {
                fondoId: true,
                rol: true,
              },
            },
          },
        }),
        prisma.participe.findMany({
          where: { usuarioId: { not: null } },
          select: {
            id: true,
            nombre: true,
            correo: true,
            documentoEnmascarado: true,
            usuarioId: true,
          },
        }),
        prisma.originador.findMany({
          where: { usuarioId: { not: null } },
          select: {
            id: true,
            razonSocial: true,
            ruc: true,
            contactoNombre: true,
            usuarioId: true,
          },
        }),
      ]);

      const participePorUsuarioId = new Map<string, ParticipeResumenUsuario>();
      for (const participe of participes) {
        if (participe.usuarioId) {
          participePorUsuarioId.set(participe.usuarioId, participe);
        }
      }

      const originadorPorUsuarioId = new Map<string, OriginadorResumenUsuario>();
      for (const originador of originadores) {
        if (originador.usuarioId) {
          originadorPorUsuarioId.set(originador.usuarioId, originador);
        }
      }

      return usuarios.map((usuario) => ({
        ...mapearUsuario(usuario),
        asignaciones: usuario.asignaciones,
        participe: participePorUsuarioId.get(usuario.id) ?? null,
        originador: originadorPorUsuarioId.get(usuario.id) ?? null,
      }));
    },

    async listarInvitaciones(): Promise<InvitacionRegistroDb[]> {
      return prisma.invitacionUsuario.findMany({
        orderBy: { createdAt: "desc" },
      });
    },

    async listarFondos(): Promise<FondoResumenUsuario[]> {
      return prisma.fondo.findMany({
        orderBy: { nombre: "asc" },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
        },
      });
    },

    async listarParticipes(): Promise<ParticipeResumenUsuario[]> {
      return prisma.participe.findMany({
        orderBy: { nombre: "asc" },
        select: {
          id: true,
          nombre: true,
          correo: true,
          documentoEnmascarado: true,
          usuarioId: true,
        },
      });
    },

    async listarOriginadores(): Promise<OriginadorResumenUsuario[]> {
      return prisma.originador.findMany({
        orderBy: { razonSocial: "asc" },
        select: {
          id: true,
          razonSocial: true,
          ruc: true,
          contactoNombre: true,
          usuarioId: true,
        },
      });
    },

    async buscarInvitacionPorTokenHash(tokenHash): Promise<InvitacionRegistroDb | null> {
      return prisma.invitacionUsuario.findUnique({ where: { tokenHash } });
    },
  };
}
