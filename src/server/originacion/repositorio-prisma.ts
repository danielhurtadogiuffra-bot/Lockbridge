import type { Prisma } from "@prisma/client";
import { prisma } from "../auth/prisma";
import type {
  ArchivoEvaluacionRegistro,
  DocumentoRegistro,
  EventoBitacoraDTO,
  FondoRegistro,
  ItemSolicitudRegistro,
  OperacionRegistro,
  OriginadorDTO,
  RegistroAuditoriaOriginacion,
  RepositorioOriginacion,
  UsuarioEquipoOptionDTO,
} from "./types";

const SELECCION_DOCUMENTO = {
  select: {
    id: true,
    fondoId: true,
    nombre: true,
    nombreArchivo: true,
    mimeType: true,
    tamanoBytes: true,
    version: true,
    hashSha256: true,
    visibleParaInversionistas: true,
    createdAt: true,
  },
} as const;

const INCLUDE_OPERACION = {
  fondo: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      moneda: true,
      estado: true,
    },
  },
  originador: {
    select: {
      id: true,
      razonSocial: true,
      ruc: true,
      contactoNombre: true,
      contactoCorreo: true,
      contactoTelefono: true,
    },
  },
  responsable: {
    select: {
      id: true,
      name: true,
      email: true,
      rol: true,
    },
  },
  itemsSolicitud: {
    orderBy: [{ orden: "asc" as const }, { createdAt: "asc" as const }],
    include: {
      documento: SELECCION_DOCUMENTO,
    },
  },
  archivosEvaluacion: {
    orderBy: { createdAt: "desc" as const },
    include: {
      documento: SELECCION_DOCUMENTO,
    },
  },
} satisfies Prisma.OperacionInclude;

type OperacionPayload = Prisma.OperacionGetPayload<{ include: typeof INCLUDE_OPERACION }>;
type ItemPayload = Prisma.ItemSolicitudGetPayload<{
  include: { documento: typeof SELECCION_DOCUMENTO };
}>;
type ArchivoPayload = Prisma.ArchivoEvaluacionGetPayload<{
  include: { documento: typeof SELECCION_DOCUMENTO };
}>;

function convertirMetadataJson(
  metadata: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!metadata) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

function mapearDocumento(doc: DocumentoRegistro): DocumentoRegistro {
  return {
    id: doc.id,
    fondoId: doc.fondoId,
    nombre: doc.nombre,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    version: doc.version,
    hashSha256: doc.hashSha256,
    visibleParaInversionistas: doc.visibleParaInversionistas,
    createdAt: doc.createdAt,
  };
}

function mapearItem(item: ItemPayload): ItemSolicitudRegistro {
  return {
    id: item.id,
    operacionId: item.operacionId,
    orden: item.orden,
    bloque: item.bloque,
    item: item.item,
    solicitadoEn: item.solicitadoEn,
    entregadoEn: item.entregadoEn,
    revisor: item.revisor,
    estado: item.estado,
    observacion: item.observacion,
    documentoId: item.documentoId,
    documento: item.documento ? mapearDocumento(item.documento) : null,
  };
}

function mapearArchivo(archivo: ArchivoPayload): ArchivoEvaluacionRegistro {
  return {
    id: archivo.id,
    operacionId: archivo.operacionId,
    categoria: archivo.categoria,
    documentoId: archivo.documentoId,
    subidoPor: archivo.subidoPor,
    createdAt: archivo.createdAt,
    documento: mapearDocumento(archivo.documento),
  };
}

function mapearOperacion(op: OperacionPayload): OperacionRegistro {
  return {
    id: op.id,
    fondoId: op.fondoId,
    fondo: op.fondo
      ? {
          id: op.fondo.id,
          codigo: op.fondo.codigo,
          nombre: op.fondo.nombre,
          moneda: op.fondo.moneda,
          estado: op.fondo.estado,
        }
      : null,
    nombre: op.nombre,
    tipo: op.tipo,
    monto: op.monto,
    moneda: op.moneda,
    estado: op.estado,
    originadorId: op.originadorId,
    originador: op.originador,
    etapa: op.etapa,
    etapaDesde: op.etapaDesde,
    responsableId: op.responsableId,
    responsable: op.responsable
      ? {
          id: op.responsable.id,
          nombre: op.responsable.name,
          email: op.responsable.email,
          rol: op.responsable.rol,
        }
      : null,
    proximaAccion: op.proximaAccion,
    garantiaResumen: op.garantiaResumen,
    plazoMeses: op.plazoMeses,
    tasaAnual: op.tasaAnual,
    tirProyecto: op.tirProyecto,
    vanProyecto: op.vanProyecto,
    ltv: op.ltv,
    coberturaDeuda: op.coberturaDeuda,
    preventaMinima: op.preventaMinima,
    ratingInterno: op.ratingInterno,
    createdAt: op.createdAt,
    updatedAt: op.updatedAt,
    itemsSolicitud: op.itemsSolicitud.map(mapearItem),
    archivosEvaluacion: op.archivosEvaluacion.map(mapearArchivo),
  };
}

async function registrarAuditoriaTx(
  tx: Prisma.TransactionClient,
  auditoria: RegistroAuditoriaOriginacion,
) {
  await tx.auditLog.create({
    data: {
      actorId: auditoria.actorId,
      actorEmail: auditoria.actorEmail,
      action: auditoria.action,
      entityType: auditoria.entityType,
      entityId: auditoria.entityId,
      metadata: convertirMetadataJson(auditoria.metadata),
      ipAddress: auditoria.ipAddress ?? null,
    },
  });
}

export class RepositorioOriginacionPrisma implements RepositorioOriginacion {
  async listarFondos(fondosIds?: readonly string[]): Promise<FondoRegistro[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    const fondos = await prisma.fondo.findMany({
      where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
      orderBy: { codigo: "asc" },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        moneda: true,
        estado: true,
      },
    });
    return fondos;
  }

  async obtenerFondoPorId(fondoId: string): Promise<FondoRegistro | null> {
    return prisma.fondo.findUnique({
      where: { id: fondoId },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        moneda: true,
        estado: true,
      },
    });
  }

  async listarUsuariosEquipo(): Promise<UsuarioEquipoOptionDTO[]> {
    const usuarios = await prisma.user.findMany({
      where: {
        rol: { in: ["INVERSIONES", "COMITE", "ADMIN"] },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        rol: true,
      },
    });
    return usuarios.map((u) => ({
      id: u.id,
      nombre: u.name,
      email: u.email,
      rol: u.rol,
    }));
  }

  async obtenerUsuarioPorId(usuarioId: string): Promise<UsuarioEquipoOptionDTO | null> {
    const usuario = await prisma.user.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        name: true,
        email: true,
        rol: true,
      },
    });
    if (!usuario) {
      return null;
    }
    return {
      id: usuario.id,
      nombre: usuario.name,
      email: usuario.email,
      rol: usuario.rol,
    };
  }

  async listarOriginadores(): Promise<OriginadorDTO[]> {
    return prisma.originador.findMany({
      orderBy: { razonSocial: "asc" },
      select: {
        id: true,
        razonSocial: true,
        ruc: true,
        contactoNombre: true,
        contactoCorreo: true,
        contactoTelefono: true,
      },
    });
  }

  async obtenerOriginadorPorId(originadorId: string): Promise<OriginadorDTO | null> {
    return prisma.originador.findUnique({
      where: { id: originadorId },
      select: {
        id: true,
        razonSocial: true,
        ruc: true,
        contactoNombre: true,
        contactoCorreo: true,
        contactoTelefono: true,
      },
    });
  }

  async obtenerOriginadorPorRuc(ruc: string): Promise<OriginadorDTO | null> {
    return prisma.originador.findUnique({
      where: { ruc },
      select: {
        id: true,
        razonSocial: true,
        ruc: true,
        contactoNombre: true,
        contactoCorreo: true,
        contactoTelefono: true,
      },
    });
  }

  async crearOriginadorConAuditoria(
    data: Omit<OriginadorDTO, "id">,
    auditoria: Omit<RegistroAuditoriaOriginacion, "entityId">,
  ): Promise<OriginadorDTO> {
    return prisma.$transaction(async (tx) => {
      const creado = await tx.originador.create({
        data,
        select: {
          id: true,
          razonSocial: true,
          ruc: true,
          contactoNombre: true,
          contactoCorreo: true,
          contactoTelefono: true,
        },
      });
      await registrarAuditoriaTx(tx, {
        ...auditoria,
        entityId: creado.id,
      });
      return creado;
    });
  }

  async listarOperaciones(opciones: {
    fondoId?: string | null;
    fondosIds?: readonly string[];
    incluirSinFondo?: boolean;
  }): Promise<OperacionRegistro[]> {
    const where: Prisma.OperacionWhereInput = {};

    if (opciones.fondoId === null) {
      where.fondoId = null;
    } else if (typeof opciones.fondoId === "string") {
      where.fondoId = opciones.fondoId;
    } else if (opciones.fondosIds) {
      if (opciones.fondosIds.length === 0 && !opciones.incluirSinFondo) {
        return [];
      }
      if (opciones.incluirSinFondo) {
        where.OR = [
          { fondoId: null },
          ...(opciones.fondosIds.length > 0 ? [{ fondoId: { in: [...opciones.fondosIds] } }] : []),
        ];
      } else {
        where.fondoId = { in: [...opciones.fondosIds] };
      }
    } else if (!opciones.incluirSinFondo) {
      where.fondoId = { not: null };
    }

    const operaciones = await prisma.operacion.findMany({
      where,
      orderBy: [{ etapaDesde: "asc" }, { createdAt: "desc" }],
      include: INCLUDE_OPERACION,
    });
    return operaciones.map(mapearOperacion);
  }

  async obtenerOperacionPorId(operacionId: string): Promise<OperacionRegistro | null> {
    const op = await prisma.operacion.findUnique({
      where: { id: operacionId },
      include: INCLUDE_OPERACION,
    });
    return op ? mapearOperacion(op) : null;
  }

  async obtenerItemPorId(
    itemId: string,
  ): Promise<(ItemSolicitudRegistro & { operacion: OperacionRegistro }) | null> {
    const item = await prisma.itemSolicitud.findUnique({
      where: { id: itemId },
      include: {
        documento: SELECCION_DOCUMENTO,
        operacion: {
          include: INCLUDE_OPERACION,
        },
      },
    });
    if (!item) {
      return null;
    }
    return {
      ...mapearItem(item),
      operacion: mapearOperacion(item.operacion),
    };
  }

  async crearItemsSolicitudSiFaltan(
    operacionId: string,
    items: readonly {
      orden: number;
      bloque: "EMPRESA" | "PLAFT" | "PROYECTO";
      item: string;
      revisor: string;
    }[],
  ): Promise<ItemSolicitudRegistro[]> {
    const existentes = await prisma.itemSolicitud.findMany({
      where: { operacionId },
      orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
      include: { documento: SELECCION_DOCUMENTO },
    });
    if (existentes.length > 0) {
      return existentes.map(mapearItem);
    }

    await prisma.itemSolicitud.createMany({
      data: items.map((plantilla) => ({
        operacionId,
        orden: plantilla.orden,
        bloque: plantilla.bloque,
        item: plantilla.item,
        revisor: plantilla.revisor,
        estado: "PENDIENTE",
      })),
    });

    const creados = await prisma.itemSolicitud.findMany({
      where: { operacionId },
      orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
      include: { documento: SELECCION_DOCUMENTO },
    });
    return creados.map(mapearItem);
  }

  async crearOperacionConAuditoria(input: {
    operacion: {
      fondoId: string | null;
      nombre: string;
      tipo:
        | "PRESTAMO"
        | "TITULIZACION_VARIABLE_CASCADA"
        | "TITULIZACION_VARIABLE_PURA"
        | "TITULIZACION_FIJA";
      monto: Prisma.Decimal;
      moneda: "PEN" | "USD";
      estado: "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA";
      originadorId: string | null;
      etapa:
        "PROSPECTO" | "INFORMACION" | "EVALUACION" | "COMITE" | "FORMALIZACION" | "DESEMBOLSADO";
      etapaDesde: Date;
      responsableId: string | null;
      proximaAccion: string | null;
      garantiaResumen: string | null;
      plazoMeses: number | null;
      tasaAnual: Prisma.Decimal | null;
    };
    nuevoOriginador?: Omit<OriginadorDTO, "id"> | null;
    items: readonly {
      orden: number;
      bloque: "EMPRESA" | "PLAFT" | "PROYECTO";
      item: string;
      revisor: string;
    }[];
    auditoria: Omit<RegistroAuditoriaOriginacion, "entityId">;
  }): Promise<OperacionRegistro> {
    return prisma.$transaction(async (tx) => {
      let originadorId = input.operacion.originadorId;

      if (input.nuevoOriginador) {
        const orig = await tx.originador.create({
          data: input.nuevoOriginador,
          select: { id: true, razonSocial: true, ruc: true },
        });
        originadorId = orig.id;
        await registrarAuditoriaTx(tx, {
          actorId: input.auditoria.actorId,
          actorEmail: input.auditoria.actorEmail,
          action: "ORIGINADOR_CREADO",
          entityType: "originador",
          entityId: orig.id,
          metadata: {
            razonSocial: orig.razonSocial,
            ruc: orig.ruc,
          },
          ipAddress: input.auditoria.ipAddress,
        });
      }

      const creada = await tx.operacion.create({
        data: {
          ...input.operacion,
          originadorId,
          itemsSolicitud: {
            create: input.items.map((plantilla) => ({
              orden: plantilla.orden,
              bloque: plantilla.bloque,
              item: plantilla.item,
              revisor: plantilla.revisor,
              estado: "PENDIENTE",
            })),
          },
        },
        include: INCLUDE_OPERACION,
      });

      await registrarAuditoriaTx(tx, {
        ...input.auditoria,
        entityId: creada.id,
        metadata: {
          ...(input.auditoria.metadata ?? {}),
          operacionId: creada.id,
          originadorId,
        },
      });

      return mapearOperacion(creada);
    });
  }

  async actualizarOperacionConAuditoria(
    operacionId: string,
    cambios: Prisma.OperacionUncheckedUpdateInput,
    auditorias: readonly RegistroAuditoriaOriginacion[],
  ): Promise<OperacionRegistro> {
    return prisma.$transaction(async (tx) => {
      const actualizada = await tx.operacion.update({
        where: { id: operacionId },
        data: cambios,
        include: INCLUDE_OPERACION,
      });

      for (const aud of auditorias) {
        await registrarAuditoriaTx(tx, aud);
      }

      return mapearOperacion(actualizada);
    });
  }

  async actualizarItemConAuditoria(
    itemId: string,
    cambios: {
      estado: "PENDIENTE" | "ENTREGADO" | "OBSERVADO" | "APROBADO";
      observacion?: string | null;
      documentoId?: string | null;
      entregadoEn?: Date | null;
    },
    avanzarOperacionEtapa: {
      operacionId: string;
      etapa:
        "PROSPECTO" | "INFORMACION" | "EVALUACION" | "COMITE" | "FORMALIZACION" | "DESEMBOLSADO";
      etapaDesde: Date;
    } | null,
    auditoria: RegistroAuditoriaOriginacion,
  ): Promise<ItemSolicitudRegistro> {
    return prisma.$transaction(async (tx) => {
      const actualizado = await tx.itemSolicitud.update({
        where: { id: itemId },
        data: cambios,
        include: { documento: SELECCION_DOCUMENTO },
      });

      if (avanzarOperacionEtapa) {
        await tx.operacion.update({
          where: { id: avanzarOperacionEtapa.operacionId },
          data: {
            etapa: avanzarOperacionEtapa.etapa,
            etapaDesde: avanzarOperacionEtapa.etapaDesde,
          },
        });
      }

      await registrarAuditoriaTx(tx, auditoria);
      return mapearItem(actualizado);
    });
  }

  async crearArchivoEvaluacionConAuditoria(
    input: {
      operacionId: string;
      categoria: string;
      documentoId: string;
      subidoPor: string;
    },
    avanzarOperacionEtapa: {
      operacionId: string;
      etapa:
        "PROSPECTO" | "INFORMACION" | "EVALUACION" | "COMITE" | "FORMALIZACION" | "DESEMBOLSADO";
      etapaDesde: Date;
    } | null,
    auditoria: RegistroAuditoriaOriginacion,
  ): Promise<ArchivoEvaluacionRegistro> {
    return prisma.$transaction(async (tx) => {
      const creado = await tx.archivoEvaluacion.create({
        data: input,
        include: { documento: SELECCION_DOCUMENTO },
      });

      if (avanzarOperacionEtapa) {
        await tx.operacion.update({
          where: { id: avanzarOperacionEtapa.operacionId },
          data: {
            etapa: avanzarOperacionEtapa.etapa,
            etapaDesde: avanzarOperacionEtapa.etapaDesde,
          },
        });
      }

      await registrarAuditoriaTx(tx, auditoria);
      return mapearArchivo(creado);
    });
  }

  async listarBitacoraOperacion(operacionId: string): Promise<EventoBitacoraDTO[]> {
    const registros = await prisma.auditLog.findMany({
      where: {
        OR: [
          { entityType: "operacion", entityId: operacionId },
          { metadata: { path: ["operacionId"], equals: operacionId } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return registros.map((r) => ({
      id: r.id,
      action: r.action,
      actorEmail: r.actorEmail,
      entityType: r.entityType,
      entityId: r.entityId,
      metadata:
        r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata)
          ? (r.metadata as Record<string, unknown>)
          : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
