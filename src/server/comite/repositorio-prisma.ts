import { Prisma } from "@prisma/client";
import { prisma } from "../auth/prisma";
import type {
  ActaRegistroComite,
  AnexoEvaluacionRegistro,
  DocumentoRegistroComite,
  FondoComiteDTO,
  MiembroComiteDTO,
  OperacionRegistroComite,
  PresentacionRegistroComite,
  RegistroAuditoriaComite,
  RepositorioComite,
  SesionRegistroComite,
  VotoRegistroComite,
} from "./types";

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
  auditoria: RegistroAuditoriaComite,
): Promise<void> {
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

const SELECT_FONDO = {
  select: {
    id: true,
    codigo: true,
    nombre: true,
    moneda: true,
  },
} as const;

const SELECT_DOCUMENTO = {
  select: {
    id: true,
    fondoId: true,
    codigoDocumento: true,
    nombre: true,
    nombreArchivo: true,
    mimeType: true,
    tamanoBytes: true,
    version: true,
    esActual: true,
    ruta: true,
    hashSha256: true,
    visibleParaInversionistas: true,
    createdAt: true,
  },
} as const;

const INCLUDE_OPERACION = {
  fondo: SELECT_FONDO,
  originador: { select: { razonSocial: true } },
} as const;

const INCLUDE_SESION = {
  fondo: SELECT_FONDO,
  operaciones: {
    orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
    include: {
      operacion: {
        include: INCLUDE_OPERACION,
      },
    },
  },
} satisfies Prisma.SesionComiteInclude;

const INCLUDE_ACTA = {
  sesion: { select: { titulo: true, fechaProgramada: true } },
  operacion: {
    select: {
      nombre: true,
      fondoId: true,
      fondo: { select: { nombre: true } },
    },
  },
  documento: {
    select: {
      nombreArchivo: true,
      mimeType: true,
      hashSha256: true,
    },
  },
} as const;

function mapearOperacion(
  op: Prisma.OperacionGetPayload<{ include: typeof INCLUDE_OPERACION }>,
): OperacionRegistroComite {
  return {
    id: op.id,
    fondoId: op.fondoId,
    fondo: op.fondo,
    nombre: op.nombre,
    tipo: op.tipo,
    monto: op.monto,
    moneda: op.moneda,
    etapa: op.etapa,
    comiteCerradaEn: op.comiteCerradaEn,
    originadorNombre: op.originador?.razonSocial ?? null,
  };
}

function mapearPresentacion(
  reg: Prisma.PresentacionComiteGetPayload<{ include: { documento: typeof SELECT_DOCUMENTO } }>,
): PresentacionRegistroComite {
  return {
    id: reg.id,
    operacionId: reg.operacionId,
    documentoId: reg.documentoId,
    version: reg.version,
    esActual: reg.esActual,
    notas: reg.notas,
    subidoPorId: reg.subidoPorId,
    subidoPorCorreo: reg.subidoPorCorreo,
    createdAt: reg.createdAt,
    documento: reg.documento,
  };
}

function mapearSesion(
  sesion: Prisma.SesionComiteGetPayload<{ include: typeof INCLUDE_SESION }>,
): SesionRegistroComite {
  return {
    id: sesion.id,
    fondoId: sesion.fondoId,
    fondo: sesion.fondo,
    titulo: sesion.titulo,
    fechaProgramada: sesion.fechaProgramada,
    lugarOEnlace: sesion.lugarOEnlace,
    estado: sesion.estado,
    quorumRequerido: sesion.quorumRequerido,
    miembrosPresentesIds: sesion.miembrosPresentesIds,
    quorumConfirmado: sesion.quorumConfirmado,
    quorumConfirmadoEn: sesion.quorumConfirmadoEn,
    quorumConfirmadoPorId: sesion.quorumConfirmadoPorId,
    creadoPorId: sesion.creadoPorId,
    creadoPorCorreo: sesion.creadoPorCorreo,
    createdAt: sesion.createdAt,
    updatedAt: sesion.updatedAt,
    operaciones: sesion.operaciones.map((item) => ({
      id: item.id,
      sesionId: item.sesionId,
      operacionId: item.operacionId,
      orden: item.orden,
      operacion: mapearOperacion(item.operacion),
    })),
  };
}

function mapearActa(
  acta: Prisma.ActaComiteGetPayload<{ include: typeof INCLUDE_ACTA }>,
): ActaRegistroComite {
  return {
    id: acta.id,
    codigoActa: acta.codigoActa,
    sesionId: acta.sesionId,
    sesionTitulo: acta.sesion.titulo,
    sesionFecha: acta.sesion.fechaProgramada,
    operacionId: acta.operacionId,
    operacionNombre: acta.operacion.nombre,
    fondoId: acta.operacion.fondoId ?? "",
    fondoNombre: acta.operacion.fondo?.nombre ?? "",
    presentacionId: acta.presentacionId,
    presentacionVersion: acta.presentacionVersion,
    documentoId: acta.documentoId,
    documentoNombreArchivo: acta.documento.nombreArchivo,
    documentoMimeType: acta.documento.mimeType,
    documentoHashSha256: acta.documento.hashSha256,
    resultado: acta.resultado,
    condiciones: acta.condiciones,
    votosAprobar: acta.votosAprobar,
    votosCondiciones: acta.votosCondiciones,
    votosRechazar: acta.votosRechazar,
    totalMiembros: acta.totalMiembros,
    esVigente: acta.esVigente,
    detalleVotosJson: acta.detalleVotosJson,
    emitidaEn: acta.emitidaEn,
    emitidaPorId: acta.emitidaPorId,
    emitidaPorCorreo: acta.emitidaPorCorreo,
  };
}

export class RepositorioComitePrisma implements RepositorioComite {
  async listarFondos(fondosIds?: readonly string[]): Promise<FondoComiteDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    return prisma.fondo.findMany({
      where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
      orderBy: { codigo: "asc" },
      select: { id: true, codigo: true, nombre: true, moneda: true },
    });
  }

  async obtenerFondoPorId(fondoId: string): Promise<FondoComiteDTO | null> {
    return prisma.fondo.findUnique({
      where: { id: fondoId },
      select: { id: true, codigo: true, nombre: true, moneda: true },
    });
  }

  async obtenerOperacionPorId(operacionId: string): Promise<OperacionRegistroComite | null> {
    const op = await prisma.operacion.findUnique({
      where: { id: operacionId },
      include: INCLUDE_OPERACION,
    });
    return op ? mapearOperacion(op) : null;
  }

  async listarOperacionesPorFondos(
    fondosIds: readonly string[],
  ): Promise<OperacionRegistroComite[]> {
    if (fondosIds.length === 0) {
      return [];
    }
    const ops = await prisma.operacion.findMany({
      where: { fondoId: { in: [...fondosIds] } },
      orderBy: [{ updatedAt: "desc" }],
      include: INCLUDE_OPERACION,
    });
    return ops.map(mapearOperacion);
  }

  async listarMiembrosComiteFondo(fondoId: string): Promise<MiembroComiteDTO[]> {
    const asignaciones = await prisma.asignacionFondo.findMany({
      where: {
        fondoId,
        rol: "COMITE",
        usuario: { rol: "COMITE" },
      },
      include: {
        usuario: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { usuario: { name: "asc" } },
    });

    const vistos = new Set<string>();
    const miembros: MiembroComiteDTO[] = [];
    for (const a of asignaciones) {
      if (vistos.has(a.usuario.id)) {
        continue;
      }
      vistos.add(a.usuario.id);
      miembros.push({
        id: a.usuario.id,
        nombre: a.usuario.name,
        email: a.usuario.email,
      });
    }
    return miembros;
  }

  async listarPresentacionesOperacion(operacionId: string): Promise<PresentacionRegistroComite[]> {
    const rows = await prisma.presentacionComite.findMany({
      where: { operacionId },
      orderBy: { version: "desc" },
      include: { documento: SELECT_DOCUMENTO },
    });
    return rows.map(mapearPresentacion);
  }

  async listarPresentacionesActualesPorOperaciones(
    operacionIds: readonly string[],
  ): Promise<PresentacionRegistroComite[]> {
    if (operacionIds.length === 0) {
      return [];
    }
    const rows = await prisma.presentacionComite.findMany({
      where: {
        operacionId: { in: [...operacionIds] },
        esActual: true,
      },
      include: { documento: SELECT_DOCUMENTO },
    });
    return rows.map(mapearPresentacion);
  }

  async listarAnexosEvaluacion(operacionId: string): Promise<AnexoEvaluacionRegistro[]> {
    const rows = await prisma.archivoEvaluacion.findMany({
      where: { operacionId },
      orderBy: { createdAt: "desc" },
      include: {
        documento: {
          select: {
            id: true,
            nombreArchivo: true,
            mimeType: true,
            tamanoBytes: true,
          },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      categoria: row.categoria,
      documentoId: row.documento.id,
      nombreArchivo: row.documento.nombreArchivo,
      mimeType: row.documento.mimeType,
      tamanoBytes: row.documento.tamanoBytes,
    }));
  }

  async listarSesionesPorFondos(fondosIds: readonly string[]): Promise<SesionRegistroComite[]> {
    if (fondosIds.length === 0) {
      return [];
    }
    const rows = await prisma.sesionComite.findMany({
      where: { fondoId: { in: [...fondosIds] } },
      orderBy: { fechaProgramada: "desc" },
      include: INCLUDE_SESION,
    });
    return rows.map(mapearSesion);
  }

  async obtenerSesionPorId(sesionId: string): Promise<SesionRegistroComite | null> {
    const row = await prisma.sesionComite.findUnique({
      where: { id: sesionId },
      include: INCLUDE_SESION,
    });
    return row ? mapearSesion(row) : null;
  }

  async listarVotosOperacion(
    operacionId: string,
    sesionId?: string,
  ): Promise<VotoRegistroComite[]> {
    return prisma.votoComite.findMany({
      where: {
        operacionId,
        ...(sesionId ? { sesionId } : {}),
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async listarActasOperacion(operacionId: string): Promise<ActaRegistroComite[]> {
    const rows = await prisma.actaComite.findMany({
      where: { operacionId },
      orderBy: { emitidaEn: "desc" },
      include: INCLUDE_ACTA,
    });
    return rows.map(mapearActa);
  }

  async listarActasVigentesPorOperaciones(
    operacionIds: readonly string[],
  ): Promise<ActaRegistroComite[]> {
    if (operacionIds.length === 0) {
      return [];
    }
    const rows = await prisma.actaComite.findMany({
      where: {
        operacionId: { in: [...operacionIds] },
        esVigente: true,
      },
      include: INCLUDE_ACTA,
    });
    return rows.map(mapearActa);
  }

  async obtenerActaPorId(actaId: string): Promise<ActaRegistroComite | null> {
    const row = await prisma.actaComite.findUnique({
      where: { id: actaId },
      include: INCLUDE_ACTA,
    });
    return row ? mapearActa(row) : null;
  }

  async obtenerDocumentoComitePorId(documentoId: string): Promise<DocumentoRegistroComite | null> {
    const row = await prisma.documento.findFirst({
      where: {
        id: documentoId,
        OR: [{ presentacionesComite: { some: {} } }, { actasComite: { some: {} } }],
      },
      select: SELECT_DOCUMENTO.select,
    });
    return row;
  }

  async registrarAuditoria(auditoria: RegistroAuditoriaComite): Promise<void> {
    await prisma.auditLog.create({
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

  async crearPresentacionYReiniciarVotos(input: {
    operacionId: string;
    fondoId: string;
    codigoDocumento: string;
    documento: {
      nombre: string;
      nombreArchivo: string;
      mimeType: string;
      tamanoBytes: number;
      ruta: string;
      hashSha256: string;
      subidoPorId: string;
      subidoPorCorreo: string;
    };
    notas: string | null;
    subidoPorId: string;
    subidoPorCorreo: string;
    auditoriaSubida: Omit<RegistroAuditoriaComite, "entityId">;
    auditoriaReinicio?: Omit<RegistroAuditoriaComite, "entityId"> | null;
    proximaAccion: string;
  }): Promise<PresentacionRegistroComite> {
    return prisma.$transaction(
      async (tx) => {
        const aggDoc = await tx.documento.aggregate({
          where: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
          },
          _max: { version: true },
        });
        const nextDocVersion = (aggDoc._max.version ?? 0) + 1;

        await tx.documento.updateMany({
          where: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
            esActual: true,
          },
          data: { esActual: false },
        });

        const doc = await tx.documento.create({
          data: {
            fondoId: input.fondoId,
            codigoDocumento: input.codigoDocumento,
            tipo: "OTRO",
            nombre: input.documento.nombre,
            nombreArchivo: input.documento.nombreArchivo,
            mimeType: input.documento.mimeType,
            tamanoBytes: input.documento.tamanoBytes,
            version: nextDocVersion,
            esActual: true,
            ruta: input.documento.ruta,
            hashSha256: input.documento.hashSha256,
            visibleParaInversionistas: false,
            subidoPorId: input.documento.subidoPorId,
            subidoPorCorreo: input.documento.subidoPorCorreo,
          },
        });

        const aggPres = await tx.presentacionComite.aggregate({
          where: { operacionId: input.operacionId },
          _max: { version: true },
        });
        const nextPresVersion = (aggPres._max.version ?? 0) + 1;

        await tx.presentacionComite.updateMany({
          where: { operacionId: input.operacionId, esActual: true },
          data: { esActual: false },
        });

        const creada = await tx.presentacionComite.create({
          data: {
            operacionId: input.operacionId,
            documentoId: doc.id,
            version: nextPresVersion,
            esActual: true,
            notas: input.notas,
            subidoPorId: input.subidoPorId,
            subidoPorCorreo: input.subidoPorCorreo,
          },
          include: { documento: SELECT_DOCUMENTO },
        });

        const votosEliminados = await tx.votoComite.deleteMany({
          where: { operacionId: input.operacionId },
        });

        await tx.actaComite.updateMany({
          where: { operacionId: input.operacionId, esVigente: true },
          data: { esVigente: false },
        });

        await tx.operacion.update({
          where: { id: input.operacionId },
          data: { proximaAccion: input.proximaAccion },
        });

        await escribirAuditoriaTx(tx, {
          ...input.auditoriaSubida,
          entityId: input.operacionId,
          metadata: {
            ...input.auditoriaSubida.metadata,
            documentoId: doc.id,
            presentacionId: creada.id,
            versionNueva: nextPresVersion,
            votosEliminadosDb: votosEliminados.count,
          },
        });

        if (votosEliminados.count > 0 && input.auditoriaReinicio) {
          await escribirAuditoriaTx(tx, {
            ...input.auditoriaReinicio,
            entityId: input.operacionId,
            metadata: {
              ...input.auditoriaReinicio.metadata,
              votosEliminados: votosEliminados.count,
            },
          });
        }

        return mapearPresentacion(creada);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async crearSesionConAuditoria(input: {
    fondoId: string;
    titulo: string;
    fechaProgramada: Date;
    lugarOEnlace: string | null;
    quorumRequerido: number;
    operacionesIds: readonly string[];
    creadoPorId: string;
    creadoPorCorreo: string;
    auditoria: Omit<RegistroAuditoriaComite, "entityId">;
  }): Promise<SesionRegistroComite> {
    return prisma.$transaction(async (tx) => {
      const sesion = await tx.sesionComite.create({
        data: {
          fondoId: input.fondoId,
          titulo: input.titulo,
          fechaProgramada: input.fechaProgramada,
          lugarOEnlace: input.lugarOEnlace,
          estado: "PROGRAMADA",
          quorumRequerido: input.quorumRequerido,
          creadoPorId: input.creadoPorId,
          creadoPorCorreo: input.creadoPorCorreo,
          operaciones: {
            create: input.operacionesIds.map((operacionId, idx) => ({
              operacionId,
              orden: idx + 1,
            })),
          },
        },
        include: INCLUDE_SESION,
      });

      await escribirAuditoriaTx(tx, {
        ...input.auditoria,
        entityId: sesion.id,
      });

      return mapearSesion(sesion);
    });
  }

  async agregarOperacionASesionConAuditoria(input: {
    sesionId: string;
    operacionId: string;
    auditoria: RegistroAuditoriaComite;
  }): Promise<SesionRegistroComite> {
    return prisma.$transaction(async (tx) => {
      const agg = await tx.sesionComiteOperacion.aggregate({
        where: { sesionId: input.sesionId },
        _max: { orden: true },
      });
      await tx.sesionComiteOperacion.upsert({
        where: {
          sesionId_operacionId: {
            sesionId: input.sesionId,
            operacionId: input.operacionId,
          },
        },
        update: {},
        create: {
          sesionId: input.sesionId,
          operacionId: input.operacionId,
          orden: (agg._max.orden ?? 0) + 1,
        },
      });

      const sesion = await tx.sesionComite.findUniqueOrThrow({
        where: { id: input.sesionId },
        include: INCLUDE_SESION,
      });

      await escribirAuditoriaTx(tx, input.auditoria);
      return mapearSesion(sesion);
    });
  }

  async confirmarQuorumConAuditoria(input: {
    sesionId: string;
    miembrosPresentesIds: string[];
    confirmadoPorId: string;
    confirmadoEn: Date;
    auditoria: RegistroAuditoriaComite;
  }): Promise<SesionRegistroComite> {
    return prisma.$transaction(async (tx) => {
      const sesion = await tx.sesionComite.update({
        where: { id: input.sesionId },
        data: {
          miembrosPresentesIds: input.miembrosPresentesIds,
          quorumConfirmado: true,
          quorumConfirmadoEn: input.confirmadoEn,
          quorumConfirmadoPorId: input.confirmadoPorId,
          estado: "EN_CURSO",
        },
        include: INCLUDE_SESION,
      });

      await escribirAuditoriaTx(tx, input.auditoria);
      return mapearSesion(sesion);
    });
  }

  async registrarVotoYActualizarActa(input: {
    sesionId: string;
    operacionId: string;
    presentacionId: string;
    presentacionVersion: number;
    documentoId: string;
    usuarioId: string;
    usuarioNombre: string;
    usuarioCorreo: string;
    decision: "APROBAR" | "APROBAR_CON_CONDICIONES" | "RECHAZAR";
    condicion: string | null;
    totalMiembros: number;
    evaluarActa: (votosActuales: readonly VotoRegistroComite[]) => {
      resultado: "APROBADO" | "APROBADO_CON_CONDICIONES" | "RECHAZADO" | null;
      condiciones: string | null;
      votosAprobar: number;
      votosCondiciones: number;
      votosRechazar: number;
      cerrarOperacion: boolean;
      proximaAccion: string | null;
      cerrarSesionSiCompleta: boolean;
    };
    ahora: Date;
    codigoActa: string;
    auditoriaVoto: Omit<RegistroAuditoriaComite, "entityId">;
    ipAddress: string | null;
  }): Promise<{ voto: VotoRegistroComite; acta: ActaRegistroComite | null }> {
    return prisma.$transaction(
      async (tx) => {
        const voto = await tx.votoComite.upsert({
          where: {
            sesionId_operacionId_usuarioId: {
              sesionId: input.sesionId,
              operacionId: input.operacionId,
              usuarioId: input.usuarioId,
            },
          },
          update: {
            presentacionId: input.presentacionId,
            presentacionVersion: input.presentacionVersion,
            usuarioNombre: input.usuarioNombre,
            usuarioCorreo: input.usuarioCorreo,
            decision: input.decision,
            condicion: input.condicion,
          },
          create: {
            sesionId: input.sesionId,
            operacionId: input.operacionId,
            presentacionId: input.presentacionId,
            presentacionVersion: input.presentacionVersion,
            usuarioId: input.usuarioId,
            usuarioNombre: input.usuarioNombre,
            usuarioCorreo: input.usuarioCorreo,
            decision: input.decision,
            condicion: input.condicion,
          },
        });

        await escribirAuditoriaTx(tx, {
          ...input.auditoriaVoto,
          entityId: input.operacionId,
          metadata: {
            ...input.auditoriaVoto.metadata,
            votoId: voto.id,
          },
        });

        const votosActuales = await tx.votoComite.findMany({
          where: {
            sesionId: input.sesionId,
            operacionId: input.operacionId,
            presentacionId: input.presentacionId,
          },
          orderBy: { createdAt: "asc" },
        });

        const evaluacion = input.evaluarActa(votosActuales);
        let actaCreada: ActaRegistroComite | null = null;

        if (evaluacion.resultado !== null) {
          const detalleVotos = votosActuales.map((v) => ({
            usuarioId: v.usuarioId,
            usuarioNombre: v.usuarioNombre,
            usuarioCorreo: v.usuarioCorreo,
            decision: v.decision,
            condicion: v.condicion,
            emitidoEn: v.updatedAt.toISOString(),
          }));

          await tx.actaComite.updateMany({
            where: { operacionId: input.operacionId, esVigente: true },
            data: { esVigente: false },
          });

          const actaDb = await tx.actaComite.upsert({
            where: {
              sesionId_operacionId_presentacionId: {
                sesionId: input.sesionId,
                operacionId: input.operacionId,
                presentacionId: input.presentacionId,
              },
            },
            update: {
              resultado: evaluacion.resultado,
              condiciones: evaluacion.condiciones,
              votosAprobar: evaluacion.votosAprobar,
              votosCondiciones: evaluacion.votosCondiciones,
              votosRechazar: evaluacion.votosRechazar,
              totalMiembros: input.totalMiembros,
              esVigente: true,
              detalleVotosJson: detalleVotos,
              emitidaEn: input.ahora,
              emitidaPorId: input.usuarioId,
              emitidaPorCorreo: input.usuarioCorreo,
            },
            create: {
              codigoActa: input.codigoActa,
              sesionId: input.sesionId,
              operacionId: input.operacionId,
              presentacionId: input.presentacionId,
              presentacionVersion: input.presentacionVersion,
              documentoId: input.documentoId,
              resultado: evaluacion.resultado,
              condiciones: evaluacion.condiciones,
              votosAprobar: evaluacion.votosAprobar,
              votosCondiciones: evaluacion.votosCondiciones,
              votosRechazar: evaluacion.votosRechazar,
              totalMiembros: input.totalMiembros,
              esVigente: true,
              detalleVotosJson: detalleVotos,
              emitidaEn: input.ahora,
              emitidaPorId: input.usuarioId,
              emitidaPorCorreo: input.usuarioCorreo,
            },
            include: INCLUDE_ACTA,
          });
          actaCreada = mapearActa(actaDb);

          await escribirAuditoriaTx(tx, {
            actorId: input.usuarioId,
            actorEmail: input.usuarioCorreo,
            action: "COMITE_ACTA_GENERADA",
            entityType: "acta_comite",
            entityId: actaDb.id,
            metadata: {
              operacionId: input.operacionId,
              sesionId: input.sesionId,
              codigoActa: actaDb.codigoActa,
              resultado: actaDb.resultado,
              presentacionVersion: input.presentacionVersion,
              documentoId: input.documentoId,
            },
            ipAddress: input.ipAddress,
          });

          if (evaluacion.cerrarOperacion) {
            await tx.operacion.update({
              where: { id: input.operacionId },
              data: {
                comiteCerradaEn: input.ahora,
                proximaAccion: evaluacion.proximaAccion,
              },
            });
            await escribirAuditoriaTx(tx, {
              actorId: input.usuarioId,
              actorEmail: input.usuarioCorreo,
              action: "OPERACION_RECHAZADA_COMITE",
              entityType: "operacion",
              entityId: input.operacionId,
              metadata: {
                operacionId: input.operacionId,
                actaId: actaDb.id,
                codigoActa: actaDb.codigoActa,
              },
              ipAddress: input.ipAddress,
            });
          } else if (evaluacion.proximaAccion) {
            await tx.operacion.update({
              where: { id: input.operacionId },
              data: { proximaAccion: evaluacion.proximaAccion },
            });
          }

          if (evaluacion.cerrarSesionSiCompleta) {
            const agendaOps = await tx.sesionComiteOperacion.findMany({
              where: { sesionId: input.sesionId },
              select: { operacionId: true },
            });
            const actasSesion = await tx.actaComite.findMany({
              where: { sesionId: input.sesionId, esVigente: true },
              select: { operacionId: true },
            });
            const opsResueltas = new Set(actasSesion.map((a) => a.operacionId));
            const todasResueltas =
              agendaOps.length > 0 && agendaOps.every((item) => opsResueltas.has(item.operacionId));
            if (todasResueltas) {
              await tx.sesionComite.update({
                where: { id: input.sesionId },
                data: { estado: "CERRADA" },
              });
            }
          }
        }

        return { voto, acta: actaCreada };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async pasarAFormalizacionConAuditoria(input: {
    operacionId: string;
    etapaDesde: Date;
    proximaAccion: string;
    auditoria: RegistroAuditoriaComite;
  }): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.operacion.update({
        where: { id: input.operacionId },
        data: {
          etapa: "FORMALIZACION",
          etapaDesde: input.etapaDesde,
          estado: "EN_COMITE",
          proximaAccion: input.proximaAccion,
        },
      });

      await escribirAuditoriaTx(tx, input.auditoria);
    });
  }
}
