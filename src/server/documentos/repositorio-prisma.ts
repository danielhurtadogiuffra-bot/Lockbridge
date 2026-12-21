import { Prisma } from "@prisma/client";
import { prisma } from "../auth/prisma";
import type {
  CrearDocumentoPersistidoInput,
  DocumentoDTO,
  FiltrosAuditoriaNormalizados,
  FondoBasicoDTO,
  ReemplazarDocumentoTxInput,
  RegistroAuditoriaInput,
  RepositorioDocumentos,
  ResultadoAuditoriaDTO,
} from "./types";

const SELECCION_FONDO = {
  select: {
    id: true,
    codigo: true,
    nombre: true,
  },
} as const;

function mapearDocumento(
  doc: Prisma.DocumentoGetPayload<{ include: { fondo: typeof SELECCION_FONDO } }>,
): DocumentoDTO {
  return {
    id: doc.id,
    fondoId: doc.fondoId,
    codigoDocumento: doc.codigoDocumento,
    tipo: doc.tipo,
    nombre: doc.nombre,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    version: doc.version,
    esActual: doc.esActual,
    ruta: doc.ruta,
    hashSha256: doc.hashSha256,
    visibleParaInversionistas: doc.visibleParaInversionistas,
    subidoPorId: doc.subidoPorId,
    subidoPorCorreo: doc.subidoPorCorreo,
    createdAt: doc.createdAt,
    fondo: doc.fondo,
  };
}

function convertirMetadataJson(
  metadata: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!metadata) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

export class RepositorioDocumentosPrisma implements RepositorioDocumentos {
  async fondoExiste(fondoId: string): Promise<boolean> {
    const fondo = await prisma.fondo.findUnique({
      where: { id: fondoId },
      select: { id: true },
    });
    return fondo !== null;
  }

  async listarFondos(fondosIds?: readonly string[]): Promise<FondoBasicoDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }

    return prisma.fondo.findMany({
      where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
      orderBy: { codigo: "asc" },
      select: {
        id: true,
        codigo: true,
        nombre: true,
      },
    });
  }

  async obtenerPorId(documentoId: string): Promise<DocumentoDTO | null> {
    const doc = await prisma.documento.findUnique({
      where: { id: documentoId },
      include: { fondo: SELECCION_FONDO },
    });
    return doc ? mapearDocumento(doc) : null;
  }

  async existeCodigoEnFondo(fondoId: string, codigoDocumento: string): Promise<boolean> {
    const existente = await prisma.documento.findFirst({
      where: { fondoId, codigoDocumento },
      select: { id: true },
    });
    return existente !== null;
  }

  async crearConAuditoria(
    data: CrearDocumentoPersistidoInput,
    auditoria: Omit<RegistroAuditoriaInput, "entityId">,
  ): Promise<DocumentoDTO> {
    return prisma.$transaction(async (tx) => {
      const creado = await tx.documento.create({
        data,
        include: { fondo: SELECCION_FONDO },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: creado.id,
          metadata: convertirMetadataJson(auditoria.metadata),
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      return mapearDocumento(creado);
    });
  }

  async reemplazarEnTransaccion(input: ReemplazarDocumentoTxInput): Promise<DocumentoDTO> {
    return prisma.$transaction(
      async (tx) => {
        const agregado = await tx.documento.aggregate({
          where: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
          },
          _max: {
            version: true,
          },
        });

        const versionAnterior = agregado._max.version ?? 0;
        const versionNueva = versionAnterior + 1;

        await tx.documento.updateMany({
          where: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
            esActual: true,
          },
          data: {
            esActual: false,
          },
        });

        const nuevo = await tx.documento.create({
          data: {
            ...input.nuevoDocumento,
            version: versionNueva,
            esActual: true,
          },
          include: { fondo: SELECCION_FONDO },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.auditoria.actorId,
            actorEmail: input.auditoria.actorEmail,
            action: input.auditoria.action,
            entityType: input.auditoria.entityType,
            entityId: nuevo.id,
            metadata: convertirMetadataJson({
              ...input.auditoria.metadataBase,
              versionAnterior,
              versionNueva,
            }),
            ipAddress: input.auditoria.ipAddress ?? null,
          },
        });

        return mapearDocumento(nuevo);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async actualizarVisibilidadConAuditoria(
    documentoId: string,
    visible: boolean,
    auditoria: RegistroAuditoriaInput,
  ): Promise<DocumentoDTO> {
    return prisma.$transaction(async (tx) => {
      const actualizado = await tx.documento.update({
        where: { id: documentoId },
        data: { visibleParaInversionistas: visible },
        include: { fondo: SELECCION_FONDO },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: actualizado.id,
          metadata: convertirMetadataJson(auditoria.metadata),
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      return mapearDocumento(actualizado);
    });
  }

  async listarPorFondos(fondosIds?: readonly string[]): Promise<DocumentoDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }

    const docs = await prisma.documento.findMany({
      where: fondosIds ? { fondoId: { in: [...fondosIds] } } : undefined,
      include: { fondo: SELECCION_FONDO },
      orderBy: [{ fondo: { codigo: "asc" } }, { codigoDocumento: "asc" }, { version: "desc" }],
    });

    return docs.map(mapearDocumento);
  }

  async listarActualesVisibles(fondosIds: readonly string[]): Promise<DocumentoDTO[]> {
    if (fondosIds.length === 0) {
      return [];
    }

    const docs = await prisma.documento.findMany({
      where: {
        fondoId: { in: [...fondosIds] },
        esActual: true,
        visibleParaInversionistas: true,
      },
      include: { fondo: SELECCION_FONDO },
      orderBy: [{ fondo: { codigo: "asc" } }, { tipo: "asc" }, { createdAt: "desc" }],
    });

    return docs.map(mapearDocumento);
  }

  async obtenerFondosSuscritosIds(usuarioId: string): Promise<string[]> {
    const suscripciones = await prisma.suscripcion.findMany({
      where: {
        participe: {
          usuarioId,
        },
      },
      select: {
        fondoId: true,
      },
      distinct: ["fondoId"],
    });

    return suscripciones.map((s) => s.fondoId);
  }

  async registrarAuditoria(input: RegistroAuditoriaInput): Promise<void> {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: convertirMetadataJson(input.metadata),
        ipAddress: input.ipAddress ?? null,
      },
    });
  }

  async listarAuditoria(filtros: FiltrosAuditoriaNormalizados): Promise<ResultadoAuditoriaDTO> {
    const where: Prisma.AuditLogWhereInput = {};

    if (filtros.actor) {
      where.OR = [
        { actorEmail: { contains: filtros.actor, mode: "insensitive" } },
        { actorId: { contains: filtros.actor, mode: "insensitive" } },
      ];
    }

    if (filtros.action) {
      where.action = filtros.action;
    }

    if (filtros.entityType) {
      where.entityType = filtros.entityType;
    }

    if (filtros.desde || filtros.hasta) {
      where.createdAt = {
        ...(filtros.desde ? { gte: filtros.desde } : {}),
        ...(filtros.hasta ? { lte: filtros.hasta } : {}),
      };
    }

    const [registros, accionesRaw, entidadesRaw] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: filtros.limit,
      }),
      prisma.auditLog.findMany({
        distinct: ["action"],
        select: { action: true },
        orderBy: { action: "asc" },
      }),
      prisma.auditLog.findMany({
        distinct: ["entityType"],
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
    ]);

    return {
      registros,
      accionesDisponibles: accionesRaw.map((fila) => fila.action),
      entidadesDisponibles: entidadesRaw.map((fila) => fila.entityType),
    };
  }
}
