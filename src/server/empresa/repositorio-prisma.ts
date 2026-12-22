import type { Prisma } from "@prisma/client";
import { prisma } from "../auth/prisma";
import type {
  DocumentoEmpresaRegistro,
  ItemParaCargaRegistro,
  ItemSolicitudEmpresaRegistro,
  OperacionEmpresaDetalleRegistro,
  OperacionEmpresaListaRegistro,
  OriginadorVinculadoRegistro,
  RegistroAuditoriaEmpresa,
  ReporteMensualEmpresaRegistro,
  RepositorioEmpresa,
} from "./types";

const SELECCION_DOCUMENTO_EMPRESA = {
  select: {
    id: true,
    nombreArchivo: true,
    mimeType: true,
    tamanoBytes: true,
    version: true,
    createdAt: true,
  },
} as const;

function convertirMetadataJson(
  metadata: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!metadata) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

async function escribirAuditoriaTx(
  tx: Prisma.TransactionClient,
  evento: RegistroAuditoriaEmpresa,
  entityIdFallback?: string | null,
) {
  await tx.auditLog.create({
    data: {
      actorId: evento.actorId,
      actorEmail: evento.actorEmail,
      action: evento.action,
      entityType: evento.entityType,
      entityId: evento.entityId ?? entityIdFallback ?? null,
      metadata: convertirMetadataJson(evento.metadata),
      ipAddress: evento.ipAddress ?? null,
    },
  });
}

export class RepositorioEmpresaPrisma implements RepositorioEmpresa {
  async obtenerOriginadorPorUsuarioId(
    usuarioId: string,
  ): Promise<OriginadorVinculadoRegistro | null> {
    const row = await prisma.originador.findUnique({
      where: { usuarioId },
      select: {
        id: true,
        razonSocial: true,
        ruc: true,
        contactoNombre: true,
        usuarioId: true,
      },
    });
    if (!row || !row.usuarioId) {
      return null;
    }
    return {
      id: row.id,
      razonSocial: row.razonSocial,
      ruc: row.ruc,
      contactoNombre: row.contactoNombre,
      usuarioId: row.usuarioId,
    };
  }

  async listarOperacionesPorOriginador(
    originadorId: string,
  ): Promise<OperacionEmpresaListaRegistro[]> {
    const filas = await prisma.operacion.findMany({
      where: { originadorId },
      orderBy: [{ updatedAt: "desc" }, { nombre: "asc" }],
      select: {
        id: true,
        nombre: true,
        tipo: true,
        etapa: true,
        monto: true,
        moneda: true,
        fondoId: true,
        updatedAt: true,
        itemsSolicitud: {
          select: { estado: true },
        },
        _count: {
          select: { reportesOriginador: true },
        },
      },
    });

    return filas.map((op) => ({
      id: op.id,
      nombre: op.nombre,
      tipo: op.tipo,
      etapa: op.etapa,
      monto: op.monto,
      moneda: op.moneda,
      tieneDestinoCarga: op.fondoId !== null,
      itemsEstados: op.itemsSolicitud.map((i) => i.estado),
      reportesTotal: op._count.reportesOriginador,
      updatedAt: op.updatedAt,
    }));
  }

  async obtenerOperacionPorId(
    operacionId: string,
  ): Promise<OperacionEmpresaDetalleRegistro | null> {
    const op = await prisma.operacion.findUnique({
      where: { id: operacionId },
      select: {
        id: true,
        originadorId: true,
        fondoId: true,
        nombre: true,
        tipo: true,
        etapa: true,
        monto: true,
        moneda: true,
        updatedAt: true,
        itemsSolicitud: {
          orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            operacionId: true,
            orden: true,
            bloque: true,
            item: true,
            solicitadoEn: true,
            entregadoEn: true,
            estado: true,
            observacion: true,
            documento: SELECCION_DOCUMENTO_EMPRESA,
          },
        },
        reportesOriginador: {
          orderBy: [{ periodo: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            operacionId: true,
            periodo: true,
            nombre: true,
            estadoRevision: true,
            observacionRevision: true,
            createdAt: true,
            documento: SELECCION_DOCUMENTO_EMPRESA,
          },
        },
      },
    });

    if (!op) {
      return null;
    }
    return op;
  }

  async obtenerItemPorId(itemId: string): Promise<ItemParaCargaRegistro | null> {
    const item = await prisma.itemSolicitud.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        operacionId: true,
        orden: true,
        bloque: true,
        item: true,
        estado: true,
        documento: {
          select: {
            id: true,
            fondoId: true,
            codigoDocumento: true,
            version: true,
          },
        },
        operacion: {
          select: {
            id: true,
            originadorId: true,
            fondoId: true,
            nombre: true,
            etapa: true,
          },
        },
      },
    });

    return item;
  }

  async guardarDocumentoItemSolicitud(params: {
    itemId: string;
    operacionId: string;
    entregadoEn: Date;
    avanzarAInformacion: boolean;
    documento: {
      fondoId: string;
      codigoDocumento: string;
      tipo: "OTRO" | "REPORTE";
      nombre: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      subidoPorId: string;
      subidoPorCorreo: string;
      reemplazaDocumentoId?: string | null;
      version?: number;
    };
    auditoria: RegistroAuditoriaEmpresa;
  }): Promise<ItemSolicitudEmpresaRegistro> {
    return prisma.$transaction(async (tx) => {
      let versionFinal = params.documento.version ?? 1;

      if (params.documento.reemplazaDocumentoId) {
        const ultimo = await tx.documento.findFirst({
          where: {
            fondoId: params.documento.fondoId,
            codigoDocumento: params.documento.codigoDocumento,
          },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        versionFinal = (ultimo?.version ?? 0) + 1;
        await tx.documento.updateMany({
          where: {
            fondoId: params.documento.fondoId,
            codigoDocumento: params.documento.codigoDocumento,
            esActual: true,
          },
          data: { esActual: false },
        });
      }

      const docCreado = await tx.documento.create({
        data: {
          fondoId: params.documento.fondoId,
          codigoDocumento: params.documento.codigoDocumento,
          tipo: params.documento.tipo,
          nombre: params.documento.nombre,
          nombreArchivo: params.documento.nombreArchivo,
          mimeType: params.documento.mimeType,
          tamanoBytes: params.documento.tamanoBytes,
          version: versionFinal,
          esActual: true,
          ruta: params.documento.ruta,
          hashSha256: params.documento.hashSha256,
          visibleParaInversionistas: false,
          subidoPorId: params.documento.subidoPorId,
          subidoPorCorreo: params.documento.subidoPorCorreo,
        },
        select: {
          id: true,
          nombreArchivo: true,
          mimeType: true,
          tamanoBytes: true,
          version: true,
          createdAt: true,
        },
      });

      const itemActualizado = await tx.itemSolicitud.update({
        where: { id: params.itemId },
        data: {
          documentoId: docCreado.id,
          entregadoEn: params.entregadoEn,
          estado: "ENTREGADO",
          observacion: null,
        },
        select: {
          id: true,
          operacionId: true,
          orden: true,
          bloque: true,
          item: true,
          solicitadoEn: true,
          entregadoEn: true,
          estado: true,
          observacion: true,
          documento: SELECCION_DOCUMENTO_EMPRESA,
        },
      });

      if (params.avanzarAInformacion) {
        await tx.operacion.updateMany({
          where: {
            id: params.operacionId,
            etapa: "PROSPECTO",
          },
          data: {
            etapa: "INFORMACION",
            etapaDesde: params.entregadoEn,
          },
        });
      }

      await escribirAuditoriaTx(tx, {
        ...params.auditoria,
        metadata: {
          ...(params.auditoria.metadata ?? {}),
          documentoId: docCreado.id,
          version: docCreado.version,
        },
      });

      return itemActualizado;
    });
  }

  async crearReporteMensual(params: {
    operacionId: string;
    periodo: string;
    nombre: string;
    subidoPorId: string;
    subidoPorNombre: string;
    documento: {
      fondoId: string;
      codigoDocumento: string;
      tipo: "OTRO" | "REPORTE";
      nombre: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      subidoPorId: string;
      subidoPorCorreo: string;
    };
    auditoria: RegistroAuditoriaEmpresa;
  }): Promise<ReporteMensualEmpresaRegistro> {
    return prisma.$transaction(async (tx) => {
      const docCreado = await tx.documento.create({
        data: {
          fondoId: params.documento.fondoId,
          codigoDocumento: params.documento.codigoDocumento,
          tipo: "REPORTE",
          nombre: params.documento.nombre,
          nombreArchivo: params.documento.nombreArchivo,
          mimeType: params.documento.mimeType,
          tamanoBytes: params.documento.tamanoBytes,
          version: 1,
          esActual: true,
          ruta: params.documento.ruta,
          hashSha256: params.documento.hashSha256,
          visibleParaInversionistas: false,
          subidoPorId: params.documento.subidoPorId,
          subidoPorCorreo: params.documento.subidoPorCorreo,
        },
        select: { id: true },
      });

      const reporte = await tx.reporteOriginador.create({
        data: {
          operacionId: params.operacionId,
          periodo: params.periodo,
          nombre: params.nombre,
          subidoPorId: params.subidoPorId,
          subidoPorNombre: params.subidoPorNombre,
          documentoId: docCreado.id,
          estadoRevision: "POR_REVISAR",
        },
        select: {
          id: true,
          operacionId: true,
          periodo: true,
          nombre: true,
          estadoRevision: true,
          observacionRevision: true,
          createdAt: true,
          documento: SELECCION_DOCUMENTO_EMPRESA,
        },
      });

      await escribirAuditoriaTx(
        tx,
        {
          ...params.auditoria,
          entityId: reporte.id,
          metadata: {
            ...(params.auditoria.metadata ?? {}),
            documentoId: docCreado.id,
            reporteId: reporte.id,
          },
        },
        reporte.id,
      );

      return reporte;
    });
  }

  async obtenerDocumentoPropio(
    documentoId: string,
    originadorId: string,
  ): Promise<DocumentoEmpresaRegistro | null> {
    return prisma.documento.findFirst({
      where: {
        id: documentoId,
        OR: [
          {
            itemsSolicitud: {
              some: {
                operacion: { originadorId },
              },
            },
          },
          {
            reportesOriginador: {
              some: {
                operacion: { originadorId },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        fondoId: true,
        codigoDocumento: true,
        nombreArchivo: true,
        mimeType: true,
        tamanoBytes: true,
        version: true,
        ruta: true,
        hashSha256: true,
        createdAt: true,
      },
    });
  }

  async registrarAuditoria(evento: RegistroAuditoriaEmpresa): Promise<void> {
    await prisma.auditLog.create({
      data: {
        actorId: evento.actorId,
        actorEmail: evento.actorEmail,
        action: evento.action,
        entityType: evento.entityType,
        entityId: evento.entityId,
        metadata: convertirMetadataJson(evento.metadata),
        ipAddress: evento.ipAddress ?? null,
      },
    });
  }
}
