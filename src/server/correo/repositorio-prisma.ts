import { Prisma, type PrismaClient } from "@prisma/client";
import {
  esPlantillaCorreo,
  type PlantillaCorreoCodigo,
  type PreferenciasCorreoDTO,
} from "../../lib/correo";
import type {
  CandidatoAbono,
  CandidatoDocumentoFondo,
  CandidatoInactividad,
  CandidatoOneSheet,
  EnvioCorreoDb,
  RepositorioCorreo,
} from "./types";

function esErrorUnico(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function esErrorClaveDuplicadaCorreo(error: unknown): boolean {
  return esErrorUnico(error);
}

export function crearRepositorioCorreoPrisma(prisma: PrismaClient): RepositorioCorreo {
  return {
    async buscarEnvioPorId(id): Promise<EnvioCorreoDb | null> {
      return prisma.envioCorreo.findUnique({ where: { id } });
    },

    async buscarEnvioPorClaveIdempotencia(clave): Promise<EnvioCorreoDb | null> {
      return prisma.envioCorreo.findUnique({ where: { claveIdempotencia: clave } });
    },

    async crearEnvio(input): Promise<EnvioCorreoDb> {
      return prisma.envioCorreo.create({
        data: {
          ...(input.id ? { id: input.id } : {}),
          plantilla: input.plantilla,
          destinatario: input.destinatario,
          asunto: input.asunto,
          proveedor: input.proveedor,
          estado: input.estado,
          claveIdempotencia: input.claveIdempotencia,
          esPrueba: input.esPrueba,
          participeId: input.participeId,
          usuarioId: input.usuarioId,
          fondoId: input.fondoId,
          proveedorMensajeId: input.proveedorMensajeId,
          html: input.html,
          texto: input.texto,
          errorDetalle: input.errorDetalle,
          enviadoEn: input.enviadoEn,
        },
      });
    },

    async listarEnviosRecientes(limite): Promise<EnvioCorreoDb[]> {
      return prisma.envioCorreo.findMany({
        orderBy: { createdAt: "desc" },
        take: limite,
      });
    },

    async listarTodosLosEnviosResumen() {
      return prisma.envioCorreo.findMany({
        select: {
          plantilla: true,
          estado: true,
          esPrueba: true,
          enviadoEn: true,
          abiertoEn: true,
        },
      });
    },

    async marcarEnvioAbierto(id, abiertoEn): Promise<EnvioCorreoDb | null> {
      const actual = await prisma.envioCorreo.findUnique({ where: { id } });
      if (!actual) {
        return null;
      }
      if (actual.abiertoEn) {
        return actual;
      }
      return prisma.envioCorreo.update({
        where: { id },
        data: { abiertoEn },
      });
    },

    async obtenerPreferenciasPorParticipeId(participeId): Promise<PreferenciasCorreoDTO | null> {
      const fila = await prisma.preferenciaCorreo.findUnique({
        where: { participeId },
        select: {
          oneSheetMensual: true,
          avisoProximoAbono: true,
          invitacionEntrar: true,
          sesionSeguimiento: true,
          nuevasOportunidades: true,
        },
      });
      return fila ?? null;
    },

    async guardarPreferenciasPorParticipeId(participeId, preferencias) {
      const fila = await prisma.preferenciaCorreo.upsert({
        where: { participeId },
        create: {
          participeId,
          oneSheetMensual: preferencias.oneSheetMensual,
          avisoProximoAbono: preferencias.avisoProximoAbono,
          invitacionEntrar: preferencias.invitacionEntrar,
          sesionSeguimiento: preferencias.sesionSeguimiento,
          nuevasOportunidades: preferencias.nuevasOportunidades,
        },
        update: {
          oneSheetMensual: preferencias.oneSheetMensual,
          avisoProximoAbono: preferencias.avisoProximoAbono,
          invitacionEntrar: preferencias.invitacionEntrar,
          sesionSeguimiento: preferencias.sesionSeguimiento,
          nuevasOportunidades: preferencias.nuevasOportunidades,
        },
        select: {
          oneSheetMensual: true,
          avisoProximoAbono: true,
          invitacionEntrar: true,
          sesionSeguimiento: true,
          nuevasOportunidades: true,
        },
      });
      return fila;
    },

    async buscarParticipePorUsuarioId(usuarioId) {
      return prisma.participe.findUnique({
        where: { usuarioId },
        select: {
          id: true,
          nombre: true,
          correo: true,
          usuarioId: true,
        },
      });
    },

    async obtenerEstadoReglasDesdeAuditoria() {
      const eventos = await prisma.auditLog.findMany({
        where: {
          action: "CORREO_REGLA_ACTUALIZADA",
          entityType: "regla_correo",
        },
        orderBy: { createdAt: "desc" },
        select: {
          entityId: true,
          metadata: true,
        },
      });

      const mapa: Partial<Record<PlantillaCorreoCodigo, boolean>> = {};
      for (const evento of eventos) {
        if (!evento.entityId || !esPlantillaCorreo(evento.entityId)) {
          continue;
        }
        if (mapa[evento.entityId] !== undefined) {
          continue;
        }
        const meta =
          evento.metadata && typeof evento.metadata === "object"
            ? (evento.metadata as Record<string, unknown>)
            : null;
        if (typeof meta?.activa === "boolean") {
          mapa[evento.entityId] = meta.activa;
        }
      }
      return mapa;
    },

    async registrarAuditoria(evento) {
      await prisma.auditLog.create({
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

    async listarCandidatosOneSheet(mesAnterior): Promise<CandidatoOneSheet[]> {
      const reportes = await prisma.reporteMensual.findMany({
        where: {
          mes: mesAnterior,
          estado: "PUBLICADO",
        },
        select: {
          id: true,
          fondoId: true,
          mes: true,
          fondo: {
            select: {
              nombre: true,
              suscripciones: {
                select: {
                  participe: {
                    select: {
                      id: true,
                      nombre: true,
                      correo: true,
                      usuarioId: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      const candidatos: CandidatoOneSheet[] = [];
      const vistos = new Set<string>();
      for (const reporte of reportes) {
        for (const sus of reporte.fondo.suscripciones) {
          const clave = `${reporte.id}:${sus.participe.id}`;
          if (vistos.has(clave)) continue;
          vistos.add(clave);
          candidatos.push({
            reporteId: reporte.id,
            fondoId: reporte.fondoId,
            fondoNombre: reporte.fondo.nombre,
            mes: reporte.mes,
            participeId: sus.participe.id,
            participeNombre: sus.participe.nombre,
            participeCorreo: sus.participe.correo,
            usuarioId: sus.participe.usuarioId,
          });
        }
      }
      return candidatos;
    },

    async listarCandidatosProximoAbono(desde, hasta): Promise<CandidatoAbono[]> {
      const abonos = await prisma.abono.findMany({
        where: {
          estado: "PROGRAMADO",
          fechaProgramada: {
            gte: desde,
            lte: hasta,
          },
        },
        select: {
          id: true,
          fechaProgramada: true,
          fechaPagada: true,
          tipo: true,
          moneda: true,
          monto: true,
          suscripcion: {
            select: {
              fondoId: true,
              fondo: { select: { nombre: true } },
              participe: {
                select: { id: true, nombre: true, correo: true, usuarioId: true },
              },
            },
          },
        },
      });

      return abonos.map((abono) => ({
        abonoId: abono.id,
        fondoId: abono.suscripcion.fondoId,
        fondoNombre: abono.suscripcion.fondo.nombre,
        participeId: abono.suscripcion.participe.id,
        participeNombre: abono.suscripcion.participe.nombre,
        participeCorreo: abono.suscripcion.participe.correo,
        usuarioId: abono.suscripcion.participe.usuarioId,
        fechaProgramada: abono.fechaProgramada,
        fechaPagada: abono.fechaPagada,
        tipo: abono.tipo,
        moneda: abono.moneda,
        montoTexto: abono.monto.toFixed(2),
      }));
    },

    async listarCandidatosConfirmacionAbono(desde): Promise<CandidatoAbono[]> {
      const abonos = await prisma.abono.findMany({
        where: {
          estado: "PAGADO",
          fechaPagada: { gte: desde },
        },
        select: {
          id: true,
          fechaProgramada: true,
          fechaPagada: true,
          tipo: true,
          moneda: true,
          monto: true,
          suscripcion: {
            select: {
              fondoId: true,
              fondo: { select: { nombre: true } },
              participe: {
                select: { id: true, nombre: true, correo: true, usuarioId: true },
              },
            },
          },
        },
      });

      return abonos.map((abono) => ({
        abonoId: abono.id,
        fondoId: abono.suscripcion.fondoId,
        fondoNombre: abono.suscripcion.fondo.nombre,
        participeId: abono.suscripcion.participe.id,
        participeNombre: abono.suscripcion.participe.nombre,
        participeCorreo: abono.suscripcion.participe.correo,
        usuarioId: abono.suscripcion.participe.usuarioId,
        fechaProgramada: abono.fechaProgramada,
        fechaPagada: abono.fechaPagada,
        tipo: abono.tipo,
        moneda: abono.moneda,
        montoTexto: abono.monto.toFixed(2),
      }));
    },

    async listarCandidatosInactividad(antesDe): Promise<CandidatoInactividad[]> {
      const participes = await prisma.participe.findMany({
        where: { usuarioId: { not: null } },
        select: {
          id: true,
          nombre: true,
          correo: true,
          usuarioId: true,
        },
      });

      const usuarioIds = participes
        .map((p) => p.usuarioId)
        .filter((id): id is string => Boolean(id));
      if (usuarioIds.length === 0) {
        return [];
      }

      const [usuarios, sesiones] = await Promise.all([
        prisma.user.findMany({
          where: { id: { in: usuarioIds } },
          select: { id: true, createdAt: true },
        }),
        prisma.session.findMany({
          where: { userId: { in: usuarioIds } },
          orderBy: { createdAt: "desc" },
          select: { userId: true, createdAt: true },
        }),
      ]);

      const usuarioPorId = new Map(usuarios.map((u) => [u.id, u]));
      const ultimaSesionPorUsuario = new Map<string, Date>();
      for (const s of sesiones) {
        if (!ultimaSesionPorUsuario.has(s.userId)) {
          ultimaSesionPorUsuario.set(s.userId, s.createdAt);
        }
      }

      const resultado: CandidatoInactividad[] = [];
      for (const participe of participes) {
        if (!participe.usuarioId) continue;
        const usuario = usuarioPorId.get(participe.usuarioId);
        if (!usuario) continue;
        const ultimaActividad =
          ultimaSesionPorUsuario.get(participe.usuarioId) ?? usuario.createdAt;
        if (ultimaActividad.getTime() <= antesDe.getTime()) {
          resultado.push({
            participeId: participe.id,
            participeNombre: participe.nombre,
            participeCorreo: participe.correo,
            usuarioId: participe.usuarioId,
            ultimaActividadEn: ultimaActividad,
          });
        }
      }
      return resultado;
    },

    async listarCandidatosDocumentos(desde): Promise<CandidatoDocumentoFondo[]> {
      const docs = await prisma.documento.findMany({
        where: {
          esActual: true,
          visibleParaInversionistas: true,
          createdAt: { gte: desde },
        },
        select: {
          id: true,
          fondoId: true,
          tipo: true,
          codigoDocumento: true,
          nombre: true,
          createdAt: true,
          fondo: {
            select: {
              nombre: true,
              suscripciones: {
                select: {
                  participe: {
                    select: {
                      id: true,
                      nombre: true,
                      correo: true,
                      usuarioId: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      const candidatos: CandidatoDocumentoFondo[] = [];
      const vistos = new Set<string>();
      for (const doc of docs) {
        for (const sus of doc.fondo.suscripciones) {
          const clave = `${doc.id}:${sus.participe.id}`;
          if (vistos.has(clave)) continue;
          vistos.add(clave);
          candidatos.push({
            documentoId: doc.id,
            fondoId: doc.fondoId,
            fondoNombre: doc.fondo.nombre,
            tipo: doc.tipo,
            codigoDocumento: doc.codigoDocumento,
            nombre: doc.nombre,
            createdAt: doc.createdAt,
            participeId: sus.participe.id,
            participeNombre: sus.participe.nombre,
            participeCorreo: sus.participe.correo,
            usuarioId: sus.participe.usuarioId,
          });
        }
      }
      return candidatos;
    },
  };
}
