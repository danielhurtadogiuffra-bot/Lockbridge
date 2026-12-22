import type { Prisma, PrismaClient } from "@prisma/client";
import type { DecisionCumplimiento } from "../../lib/cumplimiento";
import type {
  AuditoriaCumplimientoInput,
  EvidenciaIdentidadDb,
  FichaCumplimientoDb,
  ParticipeCumplimientoDb,
  RepositorioCumplimiento,
  RepositorioCumplimientoTx,
  RevisionConRelacionesDb,
  RevisionCumplimientoDb,
  UsuarioCumplimientoDb,
  VerificacionIdentidadDb,
} from "./types";

function mapearUsuario(row: {
  id: string;
  email: string;
  name: string;
  rol: string;
  emailVerified: boolean;
}): UsuarioCumplimientoDb {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    rol: row.rol,
    emailVerified: row.emailVerified,
  };
}

function mapearFicha(row: {
  id: string;
  usuarioId: string;
  estadoAlta: FichaCumplimientoDb["estadoAlta"];
  tipoDocumento: FichaCumplimientoDb["tipoDocumento"];
  numeroDocumento: string | null;
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
  telefono: string | null;
  direccionCompleta: string | null;
  distrito: string | null;
  ciudad: string | null;
  ocupacion: string | null;
  origenFondos: FichaCumplimientoDb["origenFondos"];
  origenFondosDetalle: string | null;
  esPep: boolean;
  pepDetalle: string | null;
  vigenteHasta: Date | null;
  bancoPago: string | null;
  tipoCuentaPago: FichaCumplimientoDb["tipoCuentaPago"];
  monedaCuentaPago: FichaCumplimientoDb["monedaCuentaPago"];
  numeroCuentaPago: string | null;
  titularCuentaPago: string | null;
  titularidadConfirmada: boolean;
  enviadoRevisionEn: Date | null;
  observacionCumplimiento: string | null;
}): FichaCumplimientoDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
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
    vigenteHasta: row.vigenteHasta,
    bancoPago: row.bancoPago,
    tipoCuentaPago: row.tipoCuentaPago,
    monedaCuentaPago: row.monedaCuentaPago,
    numeroCuentaPago: row.numeroCuentaPago,
    titularCuentaPago: row.titularCuentaPago,
    titularidadConfirmada: row.titularidadConfirmada,
    enviadoRevisionEn: row.enviadoRevisionEn,
    observacionCumplimiento: row.observacionCumplimiento,
  };
}

function mapearEvidencia(row: {
  id: string;
  verificacionId: string;
  tipo: EvidenciaIdentidadDb["tipo"];
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  ruta: string;
  hashSha256: string;
  createdAt: Date;
}): EvidenciaIdentidadDb {
  return {
    id: row.id,
    verificacionId: row.verificacionId,
    tipo: row.tipo,
    nombreArchivo: row.nombreArchivo,
    mimeType: row.mimeType,
    tamanoBytes: row.tamanoBytes,
    ruta: row.ruta,
    hashSha256: row.hashSha256,
    createdAt: row.createdAt,
  };
}

function mapearVerificacion(row: {
  id: string;
  usuarioId: string;
  fichaClienteId: string | null;
  proveedor: VerificacionIdentidadDb["proveedor"];
  referenciaExterna: string;
  resultado: VerificacionIdentidadDb["resultado"];
  puntajeCoincidencia: Prisma.Decimal | null;
  documentoVigente: boolean | null;
  fechaValidacion: Date | null;
  detalleInterno: unknown;
  createdAt: Date;
  updatedAt: Date;
  evidencias: Parameters<typeof mapearEvidencia>[0][];
}): VerificacionIdentidadDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    fichaClienteId: row.fichaClienteId,
    proveedor: row.proveedor,
    referenciaExterna: row.referenciaExterna,
    resultado: row.resultado,
    puntajeCoincidencia: row.puntajeCoincidencia,
    documentoVigente: row.documentoVigente,
    fechaValidacion: row.fechaValidacion,
    detalleInterno: row.detalleInterno,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    evidencias: row.evidencias.map(mapearEvidencia),
  };
}

function mapearRevision(row: {
  id: string;
  usuarioId: string;
  fichaClienteId: string;
  verificacionId: string | null;
  listasControlResultado: RevisionCumplimientoDb["listasControlResultado"];
  listasControlDetalle: string | null;
  esPepVerificado: boolean;
  pepDetalleInterno: string | null;
  nivelRiesgo: RevisionCumplimientoDb["nivelRiesgo"];
  decision: RevisionCumplimientoDb["decision"];
  observacionPublica: string | null;
  notasInternas: string | null;
  revisorId: string | null;
  revisorCorreo: string | null;
  revisadoEn: Date | null;
  participeCreadoId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): RevisionCumplimientoDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    fichaClienteId: row.fichaClienteId,
    verificacionId: row.verificacionId,
    listasControlResultado: row.listasControlResultado,
    listasControlDetalle: row.listasControlDetalle,
    esPepVerificado: row.esPepVerificado,
    pepDetalleInterno: row.pepDetalleInterno,
    nivelRiesgo: row.nivelRiesgo,
    decision: row.decision,
    observacionPublica: row.observacionPublica,
    notasInternas: row.notasInternas,
    revisorId: row.revisorId,
    revisorCorreo: row.revisorCorreo,
    revisadoEn: row.revisadoEn,
    participeCreadoId: row.participeCreadoId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapearParticipe(row: {
  id: string;
  usuarioId: string | null;
  correo: string;
  tipoPersona: "NATURAL" | "JURIDICA";
  nombre: string;
  documentoEnmascarado: string;
  bancoAbono: string | null;
  tipoCuentaAbono: ParticipeCumplimientoDb["tipoCuentaAbono"];
  monedaCuentaAbono: ParticipeCumplimientoDb["monedaCuentaAbono"];
  numeroCuentaAbono: string | null;
}): ParticipeCumplimientoDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    correo: row.correo,
    tipoPersona: row.tipoPersona,
    nombre: row.nombre,
    documentoEnmascarado: row.documentoEnmascarado,
    bancoAbono: row.bancoAbono,
    tipoCuentaAbono: row.tipoCuentaAbono,
    monedaCuentaAbono: row.monedaCuentaAbono,
    numeroCuentaAbono: row.numeroCuentaAbono,
  };
}

const INCLUDE_REVISION_COMPLETA = {
  usuario: {
    select: {
      id: true,
      email: true,
      name: true,
      rol: true,
      emailVerified: true,
    },
  },
  fichaCliente: true,
  verificacion: {
    include: {
      evidencias: {
        orderBy: { createdAt: "asc" as const },
      },
    },
  },
} as const;

async function registrarAuditoriaEnCliente(
  client: PrismaClient | Prisma.TransactionClient,
  input: AuditoriaCumplimientoInput,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: input.actorId,
      actorEmail: input.actorEmail,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      ipAddress: input.ipAddress ?? null,
    },
  });
}

function crearTxAdapter(tx: Prisma.TransactionClient): RepositorioCumplimientoTx {
  return {
    async buscarUsuarioPorId(usuarioId) {
      const row = await tx.user.findUnique({
        where: { id: usuarioId },
        select: { id: true, email: true, name: true, rol: true, emailVerified: true },
      });
      return row ? mapearUsuario(row) : null;
    },

    async buscarFichaPorUsuarioId(usuarioId) {
      const row = await tx.fichaCliente.findUnique({ where: { usuarioId } });
      return row ? mapearFicha(row) : null;
    },

    async buscarUltimaVerificacionPorUsuario(usuarioId) {
      const row = await tx.verificacionIdentidad.findFirst({
        where: { usuarioId },
        include: { evidencias: { orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: "desc" },
      });
      return row ? mapearVerificacion(row) : null;
    },

    async buscarUltimaRevisionPorFicha(fichaClienteId) {
      const row = await tx.revisionCumplimiento.findFirst({
        where: { fichaClienteId },
        orderBy: { createdAt: "desc" },
      });
      return row ? mapearRevision(row) : null;
    },

    async buscarRevisionConRelaciones(revisionId): Promise<RevisionConRelacionesDb | null> {
      const row = await tx.revisionCumplimiento.findUnique({
        where: { id: revisionId },
        include: INCLUDE_REVISION_COMPLETA,
      });
      if (!row) {
        return null;
      }
      return {
        ...mapearRevision(row),
        usuario: mapearUsuario(row.usuario),
        fichaCliente: mapearFicha(row.fichaCliente),
        verificacion: row.verificacion ? mapearVerificacion(row.verificacion) : null,
      };
    },

    async crearVerificacionIdentidad(input) {
      const row = await tx.verificacionIdentidad.create({
        data: {
          id: input.id,
          usuarioId: input.usuarioId,
          fichaClienteId: input.fichaClienteId,
          proveedor: input.proveedor,
          referenciaExterna: input.referenciaExterna,
          resultado: input.resultado,
          puntajeCoincidencia: input.puntajeCoincidencia,
          documentoVigente: input.documentoVigente,
          fechaValidacion: input.fechaValidacion,
          detalleInterno: input.detalleInterno as Prisma.InputJsonValue,
        },
        include: { evidencias: true },
      });
      return mapearVerificacion(row);
    },

    async crearEvidenciaIdentidad(input) {
      const row = await tx.evidenciaIdentidad.create({
        data: {
          verificacionId: input.verificacionId,
          tipo: input.tipo,
          nombreArchivo: input.nombreArchivo,
          mimeType: input.mimeType,
          tamanoBytes: input.tamanoBytes,
          ruta: input.ruta,
          hashSha256: input.hashSha256,
        },
      });
      return mapearEvidencia(row);
    },

    async crearRevisionCumplimiento(input) {
      const row = await tx.revisionCumplimiento.create({
        data: {
          usuarioId: input.usuarioId,
          fichaClienteId: input.fichaClienteId,
          verificacionId: input.verificacionId,
          decision: "PENDIENTE",
        },
      });
      return mapearRevision(row);
    },

    async actualizarRevisionParaReenvio(input) {
      const row = await tx.revisionCumplimiento.update({
        where: { id: input.revisionId },
        data: {
          verificacionId: input.verificacionId,
          decision: "PENDIENTE",
          observacionPublica: null,
        },
      });
      return mapearRevision(row);
    },

    async actualizarFichaEstadoAlta(input) {
      await tx.fichaCliente.update({
        where: { id: input.fichaClienteId },
        data: {
          estadoAlta: input.estadoAlta,
          ...(input.enviadoRevisionEn !== undefined
            ? { enviadoRevisionEn: input.enviadoRevisionEn }
            : {}),
          observacionCumplimiento: input.observacionCumplimiento,
        },
      });
    },

    async actualizarEvaluacionRevision(input) {
      const row = await tx.revisionCumplimiento.update({
        where: { id: input.revisionId },
        data: {
          listasControlResultado: input.listasControlResultado,
          listasControlDetalle: input.listasControlDetalle,
          esPepVerificado: input.esPepVerificado,
          pepDetalleInterno: input.pepDetalleInterno,
          nivelRiesgo: input.nivelRiesgo,
          notasInternas: input.notasInternas,
          observacionPublica: input.observacionPublica,
        },
      });
      return mapearRevision(row);
    },

    async aplicarDecisionRevision(input) {
      const row = await tx.revisionCumplimiento.update({
        where: { id: input.revisionId },
        data: {
          decision: input.decision,
          observacionPublica: input.observacionPublica,
          ...(input.notasInternas !== undefined ? { notasInternas: input.notasInternas } : {}),
          revisorId: input.revisorId,
          revisorCorreo: input.revisorCorreo,
          revisadoEn: input.revisadoEn,
          ...(input.participeCreadoId !== undefined
            ? { participeCreadoId: input.participeCreadoId }
            : {}),
        },
      });
      return mapearRevision(row);
    },

    async buscarParticipePorUsuarioId(usuarioId) {
      // Regla no negociable: solo buscar por usuarioId, nunca por correo.
      const row = await tx.participe.findUnique({ where: { usuarioId } });
      return row ? mapearParticipe(row) : null;
    },

    async existeParticipeConCorreoDistintoUsuario(correo, usuarioId) {
      const row = await tx.participe.findFirst({
        where: {
          correo: { equals: correo.trim(), mode: "insensitive" },
          OR: [{ usuarioId: null }, { usuarioId: { not: usuarioId } }],
        },
        select: { id: true },
      });
      return Boolean(row);
    },

    async crearParticipeDesdeAlta(input) {
      const row = await tx.participe.create({
        data: {
          usuarioId: input.usuarioId,
          correo: input.correo.trim().toLowerCase(),
          tipoPersona: input.tipoPersona,
          nombre: input.nombre,
          documentoEnmascarado: input.documentoEnmascarado,
          bancoAbono: input.bancoAbono,
          tipoCuentaAbono: input.tipoCuentaAbono,
          monedaCuentaAbono: input.monedaCuentaAbono,
          numeroCuentaAbono: input.numeroCuentaAbono,
        },
      });
      return mapearParticipe(row);
    },

    async actualizarParticipeVinculado(input) {
      const row = await tx.participe.update({
        where: { id: input.participeId },
        data: {
          tipoPersona: input.tipoPersona,
          nombre: input.nombre,
          documentoEnmascarado: input.documentoEnmascarado,
          ...(input.bancoAbono ? { bancoAbono: input.bancoAbono } : {}),
          ...(input.tipoCuentaAbono ? { tipoCuentaAbono: input.tipoCuentaAbono } : {}),
          ...(input.monedaCuentaAbono ? { monedaCuentaAbono: input.monedaCuentaAbono } : {}),
          ...(input.numeroCuentaAbono ? { numeroCuentaAbono: input.numeroCuentaAbono } : {}),
        },
      });
      return mapearParticipe(row);
    },

    async registrarAuditoria(input) {
      await registrarAuditoriaEnCliente(tx, input);
    },
  };
}

export class RepositorioCumplimientoPrisma implements RepositorioCumplimiento {
  constructor(private readonly prisma: PrismaClient) {}

  async enTransaccion<T>(fn: (tx: RepositorioCumplimientoTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => fn(crearTxAdapter(tx)));
  }

  async buscarUsuarioPorId(usuarioId: string) {
    const row = await this.prisma.user.findUnique({
      where: { id: usuarioId },
      select: { id: true, email: true, name: true, rol: true, emailVerified: true },
    });
    return row ? mapearUsuario(row) : null;
  }

  async buscarFichaPorUsuarioId(usuarioId: string) {
    const row = await this.prisma.fichaCliente.findUnique({ where: { usuarioId } });
    return row ? mapearFicha(row) : null;
  }

  async buscarUltimaVerificacionPorUsuario(usuarioId: string) {
    const row = await this.prisma.verificacionIdentidad.findFirst({
      where: { usuarioId },
      include: { evidencias: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    return row ? mapearVerificacion(row) : null;
  }

  async buscarUltimaRevisionPorFicha(fichaClienteId: string) {
    const row = await this.prisma.revisionCumplimiento.findFirst({
      where: { fichaClienteId },
      orderBy: { createdAt: "desc" },
    });
    return row ? mapearRevision(row) : null;
  }

  async listarRevisiones(decision?: DecisionCumplimiento): Promise<RevisionConRelacionesDb[]> {
    const rows = await this.prisma.revisionCumplimiento.findMany({
      where: decision ? { decision } : undefined,
      include: INCLUDE_REVISION_COMPLETA,
      orderBy: [{ createdAt: "desc" }],
    });
    return rows.map((row) => ({
      ...mapearRevision(row),
      usuario: mapearUsuario(row.usuario),
      fichaCliente: mapearFicha(row.fichaCliente),
      verificacion: row.verificacion ? mapearVerificacion(row.verificacion) : null,
    }));
  }

  async contarRevisionesPorDecision(): Promise<Record<DecisionCumplimiento, number>> {
    const grupos = await this.prisma.revisionCumplimiento.groupBy({
      by: ["decision"],
      _count: { _all: true },
    });
    const conteos: Record<DecisionCumplimiento, number> = {
      PENDIENTE: 0,
      OBSERVADO: 0,
      APROBADO: 0,
      RECHAZADO: 0,
    };
    for (const grupo of grupos) {
      conteos[grupo.decision] = grupo._count._all;
    }
    return conteos;
  }

  async buscarRevisionConRelaciones(revisionId: string): Promise<RevisionConRelacionesDb | null> {
    const row = await this.prisma.revisionCumplimiento.findUnique({
      where: { id: revisionId },
      include: INCLUDE_REVISION_COMPLETA,
    });
    if (!row) {
      return null;
    }
    return {
      ...mapearRevision(row),
      usuario: mapearUsuario(row.usuario),
      fichaCliente: mapearFicha(row.fichaCliente),
      verificacion: row.verificacion ? mapearVerificacion(row.verificacion) : null,
    };
  }

  async buscarEvidenciaPorId(evidenciaId: string) {
    const row = await this.prisma.evidenciaIdentidad.findUnique({ where: { id: evidenciaId } });
    return row ? mapearEvidencia(row) : null;
  }

  async registrarAuditoria(input: AuditoriaCumplimientoInput): Promise<void> {
    await registrarAuditoriaEnCliente(this.prisma, input);
  }
}
