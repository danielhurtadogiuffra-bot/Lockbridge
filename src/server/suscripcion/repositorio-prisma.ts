import type { Prisma, PrismaClient } from "@prisma/client";
import type { EstadoSolicitudSuscripcion } from "../../lib/suscripcion";
import { prisma } from "../auth/prisma";
import type {
  FondoDisponibleDb,
  RepositorioSuscripcion,
  RepositorioSuscripcionTx,
  SolicitudConRelacionesDb,
} from "./types";

type ClientePrisma = PrismaClient | Prisma.TransactionClient;

const INCLUDE_SOLICITUD_COMPLETA = {
  usuario: {
    select: {
      id: true,
      name: true,
      email: true,
      fichaCliente: {
        select: {
          id: true,
          usuarioId: true,
          estadoAlta: true,
          tipoDocumento: true,
          numeroDocumento: true,
          nombres: true,
          apellidos: true,
          razonSocial: true,
          direccionCompleta: true,
          origenFondos: true,
          esPep: true,
        },
      },
    },
  },
  participe: {
    select: {
      id: true,
      usuarioId: true,
      tipoPersona: true,
      nombre: true,
      documentoEnmascarado: true,
      correo: true,
    },
  },
  fondo: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      moneda: true,
      tipoRenta: true,
      estado: true,
      plazoMeses: true,
      tasaObjetivo: true,
      fichaPublica: {
        select: {
          publicado: true,
          montoMinimo: true,
          moneda: true,
          rentabilidadObjetivoPct: true,
          plazoMeses: true,
          frecuenciaPagos: true,
        },
      },
      cuentasBancarias: {
        orderBy: { createdAt: "asc" as const },
        select: {
          id: true,
          fondoId: true,
          banco: true,
          moneda: true,
          numeroEnmascarado: true,
        },
      },
      valoresCuota: {
        orderBy: { fecha: "desc" as const },
        take: 1,
        select: {
          valor: true,
        },
      },
    },
  },
  cuentaDestinoFondo: {
    select: {
      id: true,
      fondoId: true,
      banco: true,
      moneda: true,
      numeroEnmascarado: true,
    },
  },
  documentosFirmados: {
    orderBy: { createdAt: "asc" as const },
  },
} as const;

type SolicitudPrismaRaw = Prisma.SolicitudSuscripcionGetPayload<{
  include: typeof INCLUDE_SOLICITUD_COMPLETA;
}>;

function mapearSolicitudPrisma(row: SolicitudPrismaRaw): SolicitudConRelacionesDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    participeId: row.participeId,
    fondoId: row.fondoId,
    monto: row.monto,
    moneda: row.moneda,
    estado: row.estado,
    cuentaDestinoFondoId: row.cuentaDestinoFondoId,
    codigoReferenciaAporte: row.codigoReferenciaAporte,
    firmadoEn: row.firmadoEn,
    confirmadoPorId: row.confirmadoPorId,
    confirmadoPorCorreo: row.confirmadoPorCorreo,
    confirmadoEn: row.confirmadoEn,
    suscripcionCreadaId: row.suscripcionCreadaId,
    aporteCreadoId: row.aporteCreadoId,
    observacionBackoffice: row.observacionBackoffice,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    usuario: row.usuario,
    participe: row.participe,
    fondo: {
      id: row.fondo.id,
      codigo: row.fondo.codigo,
      nombre: row.fondo.nombre,
      moneda: row.fondo.moneda,
      tipoRenta: row.fondo.tipoRenta,
      estado: row.fondo.estado,
      plazoMeses: row.fondo.plazoMeses,
      tasaObjetivo: row.fondo.tasaObjetivo,
      fichaPublica: row.fondo.fichaPublica,
      cuentasBancarias: row.fondo.cuentasBancarias,
      ultimoValorCuota: row.fondo.valoresCuota[0]?.valor ?? null,
    },
    cuentaDestinoFondo: row.cuentaDestinoFondo,
    documentosFirmados: row.documentosFirmados,
  };
}

export function crearOpsSuscripcionTx(cliente: ClientePrisma): RepositorioSuscripcionTx {
  return {
    async crearSolicitud(datos) {
      const creada = await cliente.solicitudSuscripcion.create({
        data: {
          usuarioId: datos.usuarioId,
          participeId: datos.participeId,
          fondoId: datos.fondoId,
          monto: datos.monto,
          moneda: datos.moneda,
          estado: "PENDIENTE_FIRMA",
          cuentaDestinoFondoId: datos.cuentaDestinoFondoId,
          codigoReferenciaAporte: datos.codigoReferenciaAporte,
        },
        include: INCLUDE_SOLICITUD_COMPLETA,
      });
      return mapearSolicitudPrisma(creada);
    },

    async buscarSolicitudPorId(solicitudId) {
      const row = await cliente.solicitudSuscripcion.findUnique({
        where: { id: solicitudId },
        include: INCLUDE_SOLICITUD_COMPLETA,
      });
      return row ? mapearSolicitudPrisma(row) : null;
    },

    async registrarFirmaDocumentosYAvanzar(datos) {
      const actualizada = await cliente.solicitudSuscripcion.updateMany({
        where: {
          id: datos.solicitudId,
          estado: { in: ["BORRADOR_DOCUMENTOS", "PENDIENTE_FIRMA"] },
        },
        data: {
          estado: "PENDIENTE_APORTE",
          firmadoEn: datos.firmadoEn,
        },
      });
      if (actualizada.count === 0) {
        return false;
      }

      await cliente.firmaDocumento.createMany({
        data: datos.documentos.map((doc) => ({
          solicitudId: datos.solicitudId,
          tipo: doc.tipo,
          proveedor: doc.proveedor,
          referenciaExterna: doc.referenciaExterna,
          nombreArchivo: doc.nombreArchivo,
          mimeType: doc.mimeType,
          tamanoBytes: doc.tamanoBytes,
          ruta: doc.ruta,
          hashSha256: doc.hashSha256,
          firmanteNombre: doc.firmanteNombre,
          firmanteDocumentoEnmascarado: doc.firmanteDocumentoEnmascarado,
          firmadoEn: doc.firmadoEn,
          ipAddress: doc.ipAddress,
        })),
      });
      return true;
    },

    async buscarUltimoValorCuota(fondoId) {
      const ultimo = await cliente.valorCuota.findFirst({
        where: { fondoId },
        orderBy: { fecha: "desc" },
        select: { valor: true },
      });
      return ultimo?.valor ?? null;
    },

    async confirmarAporteAtomico(datos) {
      // Guarda condicional para impedir doble confirmación concurrente.
      const bloqueo = await cliente.solicitudSuscripcion.updateMany({
        where: {
          id: datos.solicitudId,
          estado: "PENDIENTE_APORTE",
        },
        data: {
          estado: "CONFIRMADA",
          confirmadoPorId: datos.confirmadoPorId,
          confirmadoPorCorreo: datos.confirmadoPorCorreo,
          confirmadoEn: datos.confirmadoEn,
          observacionBackoffice: datos.observacionBackoffice,
        },
      });
      if (bloqueo.count === 0) {
        return null;
      }

      const suscripcion = await cliente.suscripcion.create({
        data: {
          participeId: datos.participeId,
          fondoId: datos.fondoId,
          fecha: datos.fechaAporte,
          moneda: datos.moneda,
          montoComprometido: datos.monto,
          cuotas: datos.cuotasEmitidas,
        },
        select: { id: true },
      });

      const aporte = await cliente.aporte.create({
        data: {
          suscripcionId: suscripcion.id,
          fecha: datos.fechaAporte,
          moneda: datos.moneda,
          monto: datos.monto,
          cuotasEmitidas: datos.cuotasEmitidas,
          valorCuotaUsado: datos.valorCuotaUsado,
        },
        select: { id: true },
      });

      await cliente.solicitudSuscripcion.update({
        where: { id: datos.solicitudId },
        data: {
          suscripcionCreadaId: suscripcion.id,
          aporteCreadoId: aporte.id,
        },
      });

      return { suscripcionId: suscripcion.id, aporteId: aporte.id };
    },

    async actualizarEstadoSolicitud(datos) {
      const res = await cliente.solicitudSuscripcion.updateMany({
        where: {
          id: datos.solicitudId,
          estado: { in: datos.estadosEsperados },
        },
        data: {
          estado: datos.nuevoEstado,
          observacionBackoffice: datos.observacionBackoffice,
        },
      });
      return res.count > 0;
    },

    async registrarAuditoria(entrada) {
      await cliente.auditLog.create({
        data: {
          actorId: entrada.actorId ?? null,
          actorEmail: entrada.actorEmail ?? null,
          action: entrada.action,
          entityType: entrada.entityType,
          entityId: entrada.entityId ?? null,
          metadata: entrada.metadata,
          ipAddress: entrada.ipAddress ?? null,
        },
      });
    },
  };
}

function mapearFondoDisponiblePrisma(
  row: Prisma.FondoGetPayload<{
    select: {
      id: true;
      codigo: true;
      nombre: true;
      moneda: true;
      tipoRenta: true;
      estado: true;
      plazoMeses: true;
      tasaObjetivo: true;
      fichaPublica: {
        select: {
          publicado: true;
          montoMinimo: true;
          moneda: true;
          rentabilidadObjetivoPct: true;
          plazoMeses: true;
          frecuenciaPagos: true;
          resumenCorto: true;
        };
      };
      cuentasBancarias: {
        select: {
          id: true;
          fondoId: true;
          banco: true;
          moneda: true;
          numeroEnmascarado: true;
        };
      };
      valoresCuota: {
        select: { valor: true };
      };
    };
  }>,
): FondoDisponibleDb {
  return {
    id: row.id,
    codigo: row.codigo,
    nombre: row.nombre,
    moneda: row.moneda,
    tipoRenta: row.tipoRenta,
    estado: row.estado,
    plazoMeses: row.plazoMeses,
    tasaObjetivo: row.tasaObjetivo,
    fichaPublica: row.fichaPublica,
    cuentasBancarias: row.cuentasBancarias,
    ultimoValorCuota: row.valoresCuota[0]?.valor ?? null,
  };
}

const SELECT_FONDO_DISPONIBLE = {
  id: true,
  codigo: true,
  nombre: true,
  moneda: true,
  tipoRenta: true,
  estado: true,
  plazoMeses: true,
  tasaObjetivo: true,
  fichaPublica: {
    select: {
      publicado: true,
      montoMinimo: true,
      moneda: true,
      rentabilidadObjetivoPct: true,
      plazoMeses: true,
      frecuenciaPagos: true,
      resumenCorto: true,
    },
  },
  cuentasBancarias: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      fondoId: true,
      banco: true,
      moneda: true,
      numeroEnmascarado: true,
    },
  },
  valoresCuota: {
    orderBy: { fecha: "desc" as const },
    take: 1,
    select: { valor: true },
  },
} as const;

export function crearRepositorioSuscripcionPrisma(
  cliente: PrismaClient = prisma,
): RepositorioSuscripcion {
  const baseTx = crearOpsSuscripcionTx(cliente);

  return {
    ...baseTx,

    async buscarParticipePorUsuarioId(usuarioId) {
      return cliente.participe.findUnique({
        where: { usuarioId },
        select: {
          id: true,
          usuarioId: true,
          tipoPersona: true,
          nombre: true,
          documentoEnmascarado: true,
          correo: true,
        },
      });
    },

    async buscarFichaClientePorUsuarioId(usuarioId) {
      return cliente.fichaCliente.findUnique({
        where: { usuarioId },
        select: {
          id: true,
          usuarioId: true,
          estadoAlta: true,
          tipoDocumento: true,
          numeroDocumento: true,
          nombres: true,
          apellidos: true,
          razonSocial: true,
          direccionCompleta: true,
          origenFondos: true,
          esPep: true,
        },
      });
    },

    async buscarFondoPorCodigo(codigo) {
      const row = await cliente.fondo.findUnique({
        where: { codigo },
        select: SELECT_FONDO_DISPONIBLE,
      });
      return row ? mapearFondoDisponiblePrisma(row) : null;
    },

    async listarFondosAbiertosPublicados() {
      const rows = await cliente.fondo.findMany({
        where: {
          estado: { in: ["EN_CAPTACION", "ACTIVO"] },
          fichaPublica: { is: { publicado: true } },
        },
        orderBy: [{ estado: "asc" }, { nombre: "asc" }],
        select: SELECT_FONDO_DISPONIBLE,
      });
      return rows.map(mapearFondoDisponiblePrisma);
    },

    async listarSolicitudesPorUsuario(usuarioId) {
      const rows = await cliente.solicitudSuscripcion.findMany({
        where: { usuarioId },
        orderBy: { createdAt: "desc" },
        include: INCLUDE_SOLICITUD_COMPLETA,
      });
      return rows.map(mapearSolicitudPrisma);
    },

    async listarSolicitudesPorFondos(filtros) {
      const where: Prisma.SolicitudSuscripcionWhereInput = {};
      if (filtros.fondosIds) {
        where.fondoId = { in: filtros.fondosIds };
      }
      if (filtros.fondoId) {
        where.fondoId = filtros.fondoId;
      }
      if (filtros.estado) {
        where.estado = filtros.estado;
      }

      const rows = await cliente.solicitudSuscripcion.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: INCLUDE_SOLICITUD_COMPLETA,
      });
      return rows.map(mapearSolicitudPrisma);
    },

    async contarSolicitudesPorEstado(fondosIds) {
      const conteos: Record<EstadoSolicitudSuscripcion, number> = {
        BORRADOR_DOCUMENTOS: 0,
        PENDIENTE_FIRMA: 0,
        PENDIENTE_APORTE: 0,
        CONFIRMADA: 0,
        OBSERVADA: 0,
        ANULADA: 0,
      };
      const grupos = await cliente.solicitudSuscripcion.groupBy({
        by: ["estado"],
        where: fondosIds ? { fondoId: { in: fondosIds } } : undefined,
        _count: { _all: true },
      });
      for (const g of grupos) {
        conteos[g.estado] = g._count._all;
      }
      return conteos;
    },

    async listarFondosPermitidosResumen(fondosIds) {
      return cliente.fondo.findMany({
        where: fondosIds ? { id: { in: fondosIds } } : undefined,
        orderBy: { nombre: "asc" },
        select: { id: true, codigo: true, nombre: true, moneda: true },
      });
    },

    async buscarDocumentoFirmadoPorId(documentoId) {
      return cliente.firmaDocumento.findUnique({
        where: { id: documentoId },
        include: {
          solicitud: {
            select: {
              id: true,
              usuarioId: true,
              fondoId: true,
            },
          },
        },
      });
    },

    async enTransaccion(fn) {
      return cliente.$transaction(async (tx) => fn(crearOpsSuscripcionTx(tx)));
    },
  };
}
