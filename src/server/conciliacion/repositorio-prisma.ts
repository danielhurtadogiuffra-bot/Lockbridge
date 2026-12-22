import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../auth/prisma";
import { crearOpsSuscripcionTx } from "../suscripcion";
import type {
  CuentaBancariaDb,
  MovimientoBancarioDb,
  RepositorioConciliacion,
  RepositorioConciliacionTx,
} from "./types";

type ClientePrisma = PrismaClient | Prisma.TransactionClient;

const INCLUDE_CUENTA = {
  fondo: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      moneda: true,
    },
  },
} as const;

const INCLUDE_MOVIMIENTO = {
  cuenta: {
    include: INCLUDE_CUENTA,
  },
  aporte: {
    select: {
      id: true,
      monto: true,
      moneda: true,
      fecha: true,
      suscripcion: {
        select: {
          id: true,
          fondoId: true,
          participe: {
            select: {
              nombre: true,
              documentoEnmascarado: true,
            },
          },
        },
      },
    },
  },
  abono: {
    select: {
      id: true,
      monto: true,
      moneda: true,
      tipo: true,
      estado: true,
      fechaProgramada: true,
      fechaPagada: true,
      suscripcion: {
        select: {
          id: true,
          fondoId: true,
          participe: {
            select: {
              nombre: true,
              documentoEnmascarado: true,
            },
          },
        },
      },
    },
  },
  cuotaProyecto: {
    select: {
      id: true,
      numero: true,
      moneda: true,
      capital: true,
      interes: true,
      montoPagado: true,
      fechaVencimiento: true,
      referenciaPago: true,
      estado: true,
      operacion: {
        select: {
          id: true,
          fondoId: true,
          nombre: true,
          originador: {
            select: {
              razonSocial: true,
              ruc: true,
            },
          },
        },
      },
    },
  },
} as const;

function mapearCuenta(
  row: Prisma.CuentaBancariaFondoGetPayload<{ include: typeof INCLUDE_CUENTA }>,
): CuentaBancariaDb {
  return {
    id: row.id,
    fondoId: row.fondoId,
    banco: row.banco,
    moneda: row.moneda,
    numeroEnmascarado: row.numeroEnmascarado,
    fondo: row.fondo,
  };
}

function mapearMovimiento(
  row: Prisma.MovimientoBancarioGetPayload<{ include: typeof INCLUDE_MOVIMIENTO }>,
): MovimientoBancarioDb {
  return {
    id: row.id,
    cuentaId: row.cuentaId,
    fecha: row.fecha,
    descripcion: row.descripcion,
    referenciaBanco: row.referenciaBanco,
    claveDeduplicacion: row.claveDeduplicacion,
    monto: row.monto,
    moneda: row.moneda,
    aporteId: row.aporteId,
    abonoId: row.abonoId,
    cuotaProyectoId: row.cuotaProyectoId,
    estadoConciliacion: row.estadoConciliacion,
    categoriaGasto: row.categoriaGasto,
    notaConciliacion: row.notaConciliacion,
    conciliadoPorId: row.conciliadoPorId,
    conciliadoPorCorreo: row.conciliadoPorCorreo,
    conciliadoEn: row.conciliadoEn,
    createdAt: row.createdAt,
    cuenta: mapearCuenta(row.cuenta),
    aporte: row.aporte,
    abono: row.abono,
    cuotaProyecto: row.cuotaProyecto,
  };
}

function crearOpsConciliacionTx(cliente: ClientePrisma): RepositorioConciliacionTx {
  return {
    suscripcionTx: crearOpsSuscripcionTx(cliente),

    async buscarCuentaPorId(cuentaId) {
      const row = await cliente.cuentaBancariaFondo.findUnique({
        where: { id: cuentaId },
        include: INCLUDE_CUENTA,
      });
      return row ? mapearCuenta(row) : null;
    },

    async existeExtractoConHash(cuentaId, hashArchivoSha256) {
      const existente = await cliente.auditLog.findFirst({
        where: {
          action: "EXTRACTO_BANCARIO_CARGADO",
          entityType: "cuenta_bancaria_fondo",
          entityId: cuentaId,
          metadata: {
            path: ["hashArchivoSha256"],
            equals: hashArchivoSha256,
          },
        },
        select: { id: true },
      });
      return Boolean(existente);
    },

    async insertarMovimientosSinDuplicar(movimientos) {
      if (movimientos.length === 0) {
        return 0;
      }
      const res = await cliente.movimientoBancario.createMany({
        data: movimientos.map((mov) => ({
          cuentaId: mov.cuentaId,
          fecha: mov.fecha,
          descripcion: mov.descripcion,
          referenciaBanco: mov.referenciaBanco,
          claveDeduplicacion: mov.claveDeduplicacion,
          monto: mov.monto,
          moneda: mov.moneda,
          estadoConciliacion: "PENDIENTE",
        })),
        skipDuplicates: true,
      });
      return res.count;
    },

    async buscarMovimientoPorId(movimientoId) {
      const row = await cliente.movimientoBancario.findUnique({
        where: { id: movimientoId },
        include: INCLUDE_MOVIMIENTO,
      });
      return row ? mapearMovimiento(row) : null;
    },

    async buscarAporteParaConciliar(aporteId) {
      const row = await cliente.aporte.findUnique({
        where: { id: aporteId },
        select: {
          id: true,
          moneda: true,
          monto: true,
          suscripcion: { select: { fondoId: true } },
          movimientoBancario: { select: { id: true } },
        },
      });
      if (!row) return null;
      return {
        id: row.id,
        fondoId: row.suscripcion.fondoId,
        moneda: row.moneda,
        monto: row.monto,
        yaVinculado: Boolean(row.movimientoBancario),
      };
    },

    async buscarSolicitudParaConciliar(solicitudId) {
      const row = await cliente.solicitudSuscripcion.findUnique({
        where: { id: solicitudId },
        select: {
          id: true,
          fondoId: true,
          moneda: true,
          monto: true,
          estado: true,
        },
      });
      return row;
    },

    async buscarAbonoParaConciliar(abonoId) {
      const row = await cliente.abono.findUnique({
        where: { id: abonoId },
        select: {
          id: true,
          moneda: true,
          monto: true,
          estado: true,
          suscripcion: { select: { fondoId: true } },
          movimientoBancario: { select: { id: true } },
        },
      });
      if (!row) return null;
      return {
        id: row.id,
        fondoId: row.suscripcion.fondoId,
        moneda: row.moneda,
        monto: row.monto,
        estado: row.estado,
        yaVinculado: Boolean(row.movimientoBancario),
      };
    },

    async buscarCuotaParaConciliar(cuotaId) {
      const row = await cliente.cuotaProyecto.findUnique({
        where: { id: cuotaId },
        select: {
          id: true,
          operacionId: true,
          moneda: true,
          capital: true,
          interes: true,
          referenciaPago: true,
          estado: true,
          operacion: { select: { fondoId: true } },
          movimientoBancario: { select: { id: true } },
        },
      });
      if (!row) return null;
      return {
        id: row.id,
        operacionId: row.operacionId,
        fondoId: row.operacion.fondoId,
        moneda: row.moneda,
        capital: row.capital,
        interes: row.interes,
        referenciaPago: row.referenciaPago,
        estado: row.estado,
        yaVinculado: Boolean(row.movimientoBancario),
      };
    },

    async marcarCuotaPagada(datos) {
      const res = await cliente.cuotaProyecto.updateMany({
        where: {
          id: datos.cuotaId,
          estado: { not: "PAGADA" },
        },
        data: {
          estado: "PAGADA",
          pagadoEn: datos.pagadoEn,
          montoPagado: datos.montoPagado,
          referenciaPago: datos.referenciaPago,
          registradoPorId: datos.registradoPorId,
          registradoPorCorreo: datos.registradoPorCorreo,
        },
      });
      return res.count > 0;
    },

    async marcarMovimientoConciliado(datos) {
      const res = await cliente.movimientoBancario.updateMany({
        where: {
          id: datos.movimientoId,
          estadoConciliacion: "PENDIENTE",
          aporteId: null,
          abonoId: null,
          cuotaProyectoId: null,
        },
        data: {
          estadoConciliacion: "CONCILIADO",
          aporteId: datos.aporteId,
          abonoId: datos.abonoId,
          cuotaProyectoId: datos.cuotaProyectoId,
          notaConciliacion: datos.notaConciliacion,
          conciliadoPorId: datos.conciliadoPorId,
          conciliadoPorCorreo: datos.conciliadoPorCorreo,
          conciliadoEn: datos.conciliadoEn,
        },
      });
      return res.count > 0;
    },

    async marcarMovimientoGastoBancario(datos) {
      const res = await cliente.movimientoBancario.updateMany({
        where: {
          id: datos.movimientoId,
          estadoConciliacion: "PENDIENTE",
          aporteId: null,
          abonoId: null,
          cuotaProyectoId: null,
        },
        data: {
          estadoConciliacion: "GASTO_BANCARIO",
          categoriaGasto: datos.categoriaGasto,
          notaConciliacion: datos.notaConciliacion,
          conciliadoPorId: datos.conciliadoPorId,
          conciliadoPorCorreo: datos.conciliadoPorCorreo,
          conciliadoEn: datos.conciliadoEn,
        },
      });
      return res.count > 0;
    },

    async registrarAuditoria(entrada) {
      await cliente.auditLog.create({
        data: {
          actorId: entrada.actorId,
          actorEmail: entrada.actorEmail,
          action: entrada.action,
          entityType: entrada.entityType,
          entityId: entrada.entityId,
          metadata: entrada.metadata,
          ipAddress: entrada.ipAddress ?? null,
        },
      });
    },
  };
}

export function crearRepositorioConciliacionPrisma(
  cliente: PrismaClient = prisma,
): RepositorioConciliacion {
  return {
    async listarFondosPermitidos(fondosIds) {
      if (fondosIds && fondosIds.length === 0) {
        return [];
      }
      return cliente.fondo.findMany({
        where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
        orderBy: { nombre: "asc" },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
        },
      });
    },

    async listarCuentasPorFondos(fondosIds) {
      if (fondosIds.length === 0) {
        return [];
      }
      const rows = await cliente.cuentaBancariaFondo.findMany({
        where: { fondoId: { in: [...fondosIds] } },
        orderBy: [{ fondoId: "asc" }, { banco: "asc" }, { createdAt: "asc" }],
        include: INCLUDE_CUENTA,
      });
      return rows.map(mapearCuenta);
    },

    async buscarCuentaPorId(cuentaId) {
      const row = await cliente.cuentaBancariaFondo.findUnique({
        where: { id: cuentaId },
        include: INCLUDE_CUENTA,
      });
      return row ? mapearCuenta(row) : null;
    },

    async listarMovimientosPorFondos(fondosIds) {
      if (fondosIds.length === 0) {
        return [];
      }
      const rows = await cliente.movimientoBancario.findMany({
        where: {
          cuenta: {
            fondoId: { in: [...fondosIds] },
          },
        },
        orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
        include: INCLUDE_MOVIMIENTO,
      });
      return rows.map(mapearMovimiento);
    },

    async listarAportesNoVinculados(fondosIds) {
      if (fondosIds.length === 0) {
        return [];
      }
      const rows = await cliente.aporte.findMany({
        where: {
          movimientoBancario: null,
          suscripcion: { fondoId: { in: [...fondosIds] } },
        },
        orderBy: { fecha: "desc" },
        select: {
          id: true,
          suscripcionId: true,
          moneda: true,
          fecha: true,
          monto: true,
          suscripcion: {
            select: {
              fondoId: true,
              participe: {
                select: {
                  nombre: true,
                  documentoEnmascarado: true,
                },
              },
            },
          },
        },
      });
      return rows.map((r) => ({
        id: r.id,
        suscripcionId: r.suscripcionId,
        fondoId: r.suscripcion.fondoId,
        moneda: r.moneda,
        fecha: r.fecha,
        monto: r.monto,
        titularNombre: r.suscripcion.participe.nombre,
        documentoEnmascarado: r.suscripcion.participe.documentoEnmascarado,
      }));
    },

    async listarSolicitudesPendientesAporte(fondosIds) {
      if (fondosIds.length === 0) {
        return [];
      }
      const rows = await cliente.solicitudSuscripcion.findMany({
        where: {
          fondoId: { in: [...fondosIds] },
          estado: "PENDIENTE_APORTE",
        },
        orderBy: { firmadoEn: "desc" },
        select: {
          id: true,
          fondoId: true,
          cuentaDestinoFondoId: true,
          moneda: true,
          monto: true,
          firmadoEn: true,
          createdAt: true,
          codigoReferenciaAporte: true,
          participe: {
            select: {
              nombre: true,
              documentoEnmascarado: true,
            },
          },
        },
      });
      return rows.map((r) => ({
        id: r.id,
        fondoId: r.fondoId,
        cuentaDestinoFondoId: r.cuentaDestinoFondoId,
        moneda: r.moneda,
        fecha: r.firmadoEn ?? r.createdAt,
        monto: r.monto,
        codigoReferenciaAporte: r.codigoReferenciaAporte,
        titularNombre: r.participe.nombre,
        documentoEnmascarado: r.participe.documentoEnmascarado,
      }));
    },

    async listarAbonosNoVinculados(fondosIds) {
      if (fondosIds.length === 0) {
        return [];
      }
      const rows = await cliente.abono.findMany({
        where: {
          movimientoBancario: null,
          estado: { not: "ANULADO" },
          suscripcion: { fondoId: { in: [...fondosIds] } },
        },
        orderBy: { fechaProgramada: "desc" },
        select: {
          id: true,
          suscripcionId: true,
          moneda: true,
          fechaProgramada: true,
          fechaPagada: true,
          monto: true,
          tipo: true,
          estado: true,
          suscripcion: {
            select: {
              fondoId: true,
              participe: {
                select: {
                  nombre: true,
                  documentoEnmascarado: true,
                },
              },
            },
          },
        },
      });
      return rows.map((r) => ({
        id: r.id,
        suscripcionId: r.suscripcionId,
        fondoId: r.suscripcion.fondoId,
        moneda: r.moneda,
        fechaProgramada: r.fechaProgramada,
        fechaPagada: r.fechaPagada,
        monto: r.monto,
        tipo: r.tipo,
        estado: r.estado,
        titularNombre: r.suscripcion.participe.nombre,
        documentoEnmascarado: r.suscripcion.participe.documentoEnmascarado,
      }));
    },

    async listarCuotasNoVinculadas(fondosIds) {
      if (fondosIds.length === 0) {
        return [];
      }
      const rows = await cliente.cuotaProyecto.findMany({
        where: {
          movimientoBancario: null,
          operacion: { fondoId: { in: [...fondosIds] } },
        },
        orderBy: { fechaVencimiento: "desc" },
        select: {
          id: true,
          operacionId: true,
          numero: true,
          moneda: true,
          fechaVencimiento: true,
          capital: true,
          interes: true,
          montoPagado: true,
          referenciaPago: true,
          estado: true,
          operacion: {
            select: {
              fondoId: true,
              nombre: true,
              originador: {
                select: {
                  razonSocial: true,
                  ruc: true,
                },
              },
            },
          },
        },
      });
      return rows
        .filter((r) => r.operacion.fondoId !== null)
        .map((r) => ({
          id: r.id,
          operacionId: r.operacionId,
          fondoId: r.operacion.fondoId!,
          moneda: r.moneda,
          operacionNombre: r.operacion.nombre,
          originadorRazonSocial: r.operacion.originador?.razonSocial ?? null,
          originadorRuc: r.operacion.originador?.ruc ?? null,
          numero: r.numero,
          fechaVencimiento: r.fechaVencimiento,
          capital: r.capital,
          interes: r.interes,
          montoPagado: r.montoPagado,
          referenciaPago: r.referenciaPago,
          estado: r.estado,
        }));
    },

    async obtenerUltimasCargasPorCuenta(cuentaIds) {
      if (cuentaIds.length === 0) {
        return {};
      }
      const logs = await cliente.auditLog.findMany({
        where: {
          action: "EXTRACTO_BANCARIO_CARGADO",
          entityType: "cuenta_bancaria_fondo",
          entityId: { in: [...cuentaIds] },
        },
        orderBy: { createdAt: "desc" },
        select: {
          entityId: true,
          createdAt: true,
        },
      });
      const mapa: Record<string, string> = {};
      for (const log of logs) {
        if (log.entityId && !mapa[log.entityId]) {
          mapa[log.entityId] = log.createdAt.toISOString();
        }
      }
      return mapa;
    },

    async enTransaccion(fn) {
      return cliente.$transaction(async (tx) => fn(crearOpsConciliacionTx(tx)));
    },
  };
}
