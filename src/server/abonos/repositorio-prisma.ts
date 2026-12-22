import { Prisma, type PrismaClient } from "@prisma/client";
import { enmascararCuentaBancaria, ErrorAbonos } from "../../lib/abonos";
import { prisma as prismaCompartido } from "../fondos/prisma";
import type {
  AbonoElegibleDTO,
  CorridaPagosDetalleDTO,
  CorridaPagosResumenDTO,
  DatosAprobarCorrida,
  DatosCrearCorrida,
  EventoAuditoriaAbonosInput,
  FondoAbonosDTO,
  GrupoVencimientoDTO,
  ItemCorridaDTO,
  ParticipeCuentaDTO,
  RepositorioAbonos,
} from "./types";

const CERO = new Prisma.Decimal(0);
const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

const SELECT_CORRIDA_RESUMEN = {
  id: true,
  fondoId: true,
  fechaPago: true,
  concepto: true,
  moneda: true,
  tasaRetencionIr: true,
  estado: true,
  totalBruto: true,
  totalRetencionIr: true,
  totalNeto: true,
  cantidadItems: true,
  cantidadBanco: true,
  cantidadManuales: true,
  bancoFormato: true,
  preparadoPorId: true,
  preparadoPorCorreo: true,
  aprobadoPorId: true,
  aprobadoPorCorreo: true,
  aprobadoEn: true,
  archivoClave: true,
  archivoNombre: true,
  archivoMimeType: true,
  archivoHashSha256: true,
  archivoTamanoBytes: true,
  createdAt: true,
  updatedAt: true,
  fondo: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      moneda: true,
    },
  },
  preparadoPor: {
    select: {
      name: true,
    },
  },
  aprobadoPor: {
    select: {
      name: true,
    },
  },
} satisfies Prisma.CorridaPagosSelect;

const SELECT_CORRIDA_DETALLE = {
  ...SELECT_CORRIDA_RESUMEN,
  items: {
    orderBy: [{ participe: { nombre: "asc" } }, { createdAt: "asc" }],
    select: {
      id: true,
      corridaId: true,
      abonoId: true,
      participeId: true,
      moneda: true,
      aporte: true,
      rendimientoBruto: true,
      retencionIr: true,
      netoAPagar: true,
      bancoDestino: true,
      tipoCuentaDestino: true,
      monedaCuentaDestino: true,
      cuentaDestinoNumero: true,
      cuentaDestinoEnmascarada: true,
      estado: true,
      motivoManual: true,
      marcadoManualPorId: true,
      marcadoManualEn: true,
      fechaPagada: true,
      pagadoPorId: true,
      pagadoEn: true,
      participe: {
        select: {
          nombre: true,
          documentoEnmascarado: true,
        },
      },
      abono: {
        select: {
          tipo: true,
        },
      },
    },
  },
} satisfies Prisma.CorridaPagosSelect;

function mapearResumen(
  row: Prisma.CorridaPagosGetPayload<{ select: typeof SELECT_CORRIDA_RESUMEN }>,
): CorridaPagosResumenDTO {
  return {
    id: row.id,
    fondoId: row.fondoId,
    fondo: row.fondo,
    fechaPago: row.fechaPago,
    concepto: row.concepto,
    moneda: row.moneda,
    tasaRetencionIr: row.tasaRetencionIr,
    estado: row.estado,
    totalBruto: row.totalBruto,
    totalRetencionIr: row.totalRetencionIr,
    totalNeto: row.totalNeto,
    cantidadItems: row.cantidadItems,
    cantidadBanco: row.cantidadBanco,
    cantidadManuales: row.cantidadManuales,
    bancoFormato: row.bancoFormato,
    preparadoPorId: row.preparadoPorId,
    preparadoPorCorreo: row.preparadoPorCorreo,
    preparadoPorNombre: row.preparadoPor.name,
    aprobadoPorId: row.aprobadoPorId,
    aprobadoPorCorreo: row.aprobadoPorCorreo,
    aprobadoPorNombre: row.aprobadoPor?.name ?? null,
    aprobadoEn: row.aprobadoEn,
    archivoClave: row.archivoClave,
    archivoNombre: row.archivoNombre,
    archivoMimeType: row.archivoMimeType,
    archivoHashSha256: row.archivoHashSha256,
    archivoTamanoBytes: row.archivoTamanoBytes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapearDetalle(
  row: Prisma.CorridaPagosGetPayload<{ select: typeof SELECT_CORRIDA_DETALLE }>,
): CorridaPagosDetalleDTO {
  const items: ItemCorridaDTO[] = row.items.map((item) => ({
    id: item.id,
    corridaId: item.corridaId,
    abonoId: item.abonoId,
    participeId: item.participeId,
    participeNombre: item.participe.nombre,
    participeDocumento: item.participe.documentoEnmascarado,
    tipoAbono: item.abono.tipo,
    moneda: item.moneda,
    aporte: item.aporte,
    rendimientoBruto: item.rendimientoBruto,
    retencionIr: item.retencionIr,
    netoAPagar: item.netoAPagar,
    bancoDestino: item.bancoDestino,
    tipoCuentaDestino: item.tipoCuentaDestino,
    monedaCuentaDestino: item.monedaCuentaDestino,
    cuentaDestinoNumero: item.cuentaDestinoNumero,
    cuentaDestinoEnmascarada: item.cuentaDestinoEnmascarada,
    estado: item.estado,
    motivoManual: item.motivoManual,
    marcadoManualPorId: item.marcadoManualPorId,
    marcadoManualEn: item.marcadoManualEn,
    fechaPagada: item.fechaPagada,
    pagadoPorId: item.pagadoPorId,
    pagadoEn: item.pagadoEn,
  }));

  return {
    ...mapearResumen(row),
    items,
  };
}

function rangoDiaUtc(fecha: Date): { inicio: Date; fin: Date } {
  const inicio = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), 0, 0, 0, 0),
  );
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio, fin };
}

export class RepositorioAbonosPrisma implements RepositorioAbonos {
  constructor(private readonly db: PrismaClient = prismaCompartido) {}

  async listarFondos(fondosIds?: readonly string[]): Promise<FondoAbonosDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    return this.db.fondo.findMany({
      where: fondosIds ? { id: { in: [...fondosIds] } } : undefined,
      orderBy: { codigo: "asc" },
      select: { id: true, codigo: true, nombre: true, moneda: true },
    });
  }

  async obtenerFondo(fondoId: string): Promise<FondoAbonosDTO | null> {
    return this.db.fondo.findUnique({
      where: { id: fondoId },
      select: { id: true, codigo: true, nombre: true, moneda: true },
    });
  }

  async listarCorridas(fondosIds?: readonly string[]): Promise<CorridaPagosResumenDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    const rows = await this.db.corridaPagos.findMany({
      where: fondosIds ? { fondoId: { in: [...fondosIds] } } : undefined,
      orderBy: [{ fechaPago: "desc" }, { createdAt: "desc" }],
      select: SELECT_CORRIDA_RESUMEN,
    });
    return rows.map(mapearResumen);
  }

  async obtenerCorrida(corridaId: string): Promise<CorridaPagosDetalleDTO | null> {
    const row = await this.db.corridaPagos.findUnique({
      where: { id: corridaId },
      select: SELECT_CORRIDA_DETALLE,
    });
    return row ? mapearDetalle(row) : null;
  }

  async listarGruposVencimiento(fondosIds?: readonly string[]): Promise<GrupoVencimientoDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    const abonos = await this.db.abono.findMany({
      where: {
        estado: "PROGRAMADO",
        suscripcion: fondosIds ? { fondoId: { in: [...fondosIds] } } : undefined,
        itemsCorrida: {
          none: {
            corrida: {
              estado: { not: "ANULADA" },
            },
          },
        },
      },
      orderBy: [{ fechaProgramada: "asc" }],
      select: {
        id: true,
        fechaProgramada: true,
        moneda: true,
        monto: true,
        suscripcion: {
          select: {
            fondoId: true,
            participeId: true,
            fondo: {
              select: {
                codigo: true,
                nombre: true,
                moneda: true,
              },
            },
            participe: {
              select: {
                bancoAbono: true,
                tipoCuentaAbono: true,
                monedaCuentaAbono: true,
                numeroCuentaAbono: true,
              },
            },
          },
        },
      },
    });

    const grupos = new Map<
      string,
      {
        fondoId: string;
        fondoCodigo: string;
        fondoNombre: string;
        moneda: "PEN" | "USD";
        fechaProgramada: string;
        cantidadAbonos: number;
        participes: Set<string>;
        totalBruto: Prisma.Decimal;
        participesSinCuenta: Set<string>;
      }
    >();

    for (const abono of abonos) {
      const fechaIso = abono.fechaProgramada.toISOString().slice(0, 10);
      const clave = `${abono.suscripcion.fondoId}|${fechaIso}`;
      let grupo = grupos.get(clave);
      if (!grupo) {
        grupo = {
          fondoId: abono.suscripcion.fondoId,
          fondoCodigo: abono.suscripcion.fondo.codigo,
          fondoNombre: abono.suscripcion.fondo.nombre,
          moneda: abono.suscripcion.fondo.moneda,
          fechaProgramada: fechaIso,
          cantidadAbonos: 0,
          participes: new Set<string>(),
          totalBruto: CERO,
          participesSinCuenta: new Set<string>(),
        };
        grupos.set(clave, grupo);
      }
      grupo.cantidadAbonos += 1;
      grupo.participes.add(abono.suscripcion.participeId);
      grupo.totalBruto = grupo.totalBruto.add(abono.monto);

      const p = abono.suscripcion.participe;
      const cuentaValida =
        Boolean(p.bancoAbono?.trim()) &&
        Boolean(p.tipoCuentaAbono) &&
        p.monedaCuentaAbono === grupo.moneda &&
        Boolean(p.numeroCuentaAbono?.trim());
      if (!cuentaValida) {
        grupo.participesSinCuenta.add(abono.suscripcion.participeId);
      }
    }

    return Array.from(grupos.values())
      .sort(
        (a, b) =>
          a.fechaProgramada.localeCompare(b.fechaProgramada) ||
          a.fondoCodigo.localeCompare(b.fondoCodigo),
      )
      .map((grupo) => ({
        fondoId: grupo.fondoId,
        fondoCodigo: grupo.fondoCodigo,
        fondoNombre: grupo.fondoNombre,
        moneda: grupo.moneda,
        fechaProgramada: grupo.fechaProgramada,
        cantidadAbonos: grupo.cantidadAbonos,
        cantidadParticipes: grupo.participes.size,
        totalBruto: grupo.totalBruto.toDecimalPlaces(2, MODO_REDONDEO).toFixed(2),
        cantidadSinCuenta: grupo.participesSinCuenta.size,
      }));
  }

  async listarAbonosElegibles(fondoId: string, fechaPago: Date): Promise<AbonoElegibleDTO[]> {
    const { inicio, fin } = rangoDiaUtc(fechaPago);
    const abonos = await this.db.abono.findMany({
      where: {
        estado: "PROGRAMADO",
        fechaProgramada: { gte: inicio, lt: fin },
        suscripcion: { fondoId },
        itemsCorrida: {
          none: {
            corrida: {
              estado: { not: "ANULADA" },
            },
          },
        },
      },
      orderBy: [{ suscripcion: { participe: { nombre: "asc" } } }, { id: "asc" }],
      select: {
        id: true,
        suscripcionId: true,
        fechaProgramada: true,
        tipo: true,
        moneda: true,
        monto: true,
        suscripcion: {
          select: {
            fondoId: true,
            montoComprometido: true,
            participeId: true,
            participe: {
              select: {
                nombre: true,
                documentoEnmascarado: true,
                bancoAbono: true,
                tipoCuentaAbono: true,
                monedaCuentaAbono: true,
                numeroCuentaAbono: true,
              },
            },
            aportes: {
              select: {
                monto: true,
                moneda: true,
              },
            },
          },
        },
      },
    });

    return abonos.map((abono) => {
      const aportesMismaMoneda = abono.suscripcion.aportes.filter((a) => a.moneda === abono.moneda);
      const aporteTotal =
        aportesMismaMoneda.length > 0
          ? aportesMismaMoneda
              .reduce((acc, a) => acc.add(a.monto), CERO)
              .toDecimalPlaces(2, MODO_REDONDEO)
          : abono.suscripcion.montoComprometido.toDecimalPlaces(2, MODO_REDONDEO);

      const p = abono.suscripcion.participe;
      return {
        abonoId: abono.id,
        suscripcionId: abono.suscripcionId,
        fondoId: abono.suscripcion.fondoId,
        participeId: abono.suscripcion.participeId,
        participeNombre: p.nombre,
        participeDocumento: p.documentoEnmascarado,
        tipoAbono: abono.tipo,
        fechaProgramada: abono.fechaProgramada,
        moneda: abono.moneda,
        aporte: aporteTotal,
        rendimientoBruto: abono.monto.toDecimalPlaces(2, MODO_REDONDEO),
        bancoAbono: p.bancoAbono,
        tipoCuentaAbono: p.tipoCuentaAbono,
        monedaCuentaAbono: p.monedaCuentaAbono,
        numeroCuentaAbono: p.numeroCuentaAbono,
        cuentaEnmascarada: enmascararCuentaBancaria(p.bancoAbono, p.numeroCuentaAbono),
      };
    });
  }

  async listarParticipesCuentas(fondosIds?: readonly string[]): Promise<ParticipeCuentaDTO[]> {
    if (fondosIds && fondosIds.length === 0) {
      return [];
    }
    const participes = await this.db.participe.findMany({
      where: fondosIds
        ? { suscripciones: { some: { fondoId: { in: [...fondosIds] } } } }
        : undefined,
      orderBy: { nombre: "asc" },
      select: {
        id: true,
        nombre: true,
        documentoEnmascarado: true,
        correo: true,
        bancoAbono: true,
        tipoCuentaAbono: true,
        monedaCuentaAbono: true,
        numeroCuentaAbono: true,
        suscripciones: {
          where: fondosIds ? { fondoId: { in: [...fondosIds] } } : undefined,
          select: {
            fondoId: true,
            abonos: {
              where: { estado: "PROGRAMADO" },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    return participes.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      documentoEnmascarado: p.documentoEnmascarado,
      correo: p.correo,
      bancoAbono: p.bancoAbono,
      tipoCuentaAbono: p.tipoCuentaAbono,
      monedaCuentaAbono: p.monedaCuentaAbono,
      numeroCuentaAbono: p.numeroCuentaAbono,
      cuentaEnmascarada: enmascararCuentaBancaria(p.bancoAbono, p.numeroCuentaAbono),
      fondosIds: Array.from(new Set(p.suscripciones.map((s) => s.fondoId))),
      tieneAbonosProgramados: p.suscripciones.some((s) => s.abonos.length > 0),
    }));
  }

  async obtenerParticipeCuentas(participeId: string): Promise<ParticipeCuentaDTO | null> {
    const p = await this.db.participe.findUnique({
      where: { id: participeId },
      select: {
        id: true,
        nombre: true,
        documentoEnmascarado: true,
        correo: true,
        bancoAbono: true,
        tipoCuentaAbono: true,
        monedaCuentaAbono: true,
        numeroCuentaAbono: true,
        suscripciones: {
          select: {
            fondoId: true,
            abonos: {
              where: { estado: "PROGRAMADO" },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!p) {
      return null;
    }

    return {
      id: p.id,
      nombre: p.nombre,
      documentoEnmascarado: p.documentoEnmascarado,
      correo: p.correo,
      bancoAbono: p.bancoAbono,
      tipoCuentaAbono: p.tipoCuentaAbono,
      monedaCuentaAbono: p.monedaCuentaAbono,
      numeroCuentaAbono: p.numeroCuentaAbono,
      cuentaEnmascarada: enmascararCuentaBancaria(p.bancoAbono, p.numeroCuentaAbono),
      fondosIds: Array.from(new Set(p.suscripciones.map((s) => s.fondoId))),
      tieneAbonosProgramados: p.suscripciones.some((s) => s.abonos.length > 0),
    };
  }

  async crearCorrida(
    datos: DatosCrearCorrida,
    auditoria: Omit<EventoAuditoriaAbonosInput, "entityId">,
  ): Promise<CorridaPagosDetalleDTO> {
    return this.db.$transaction(async (tx) => {
      const abonoIds = datos.items.map((item) => item.abonoId);
      const existentes = await tx.itemCorridaPagos.findMany({
        where: {
          abonoId: { in: abonoIds },
          corrida: { estado: { not: "ANULADA" } },
        },
        select: { abonoId: true },
      });

      if (existentes.length > 0) {
        throw new ErrorAbonos(
          "Uno o más abonos ya forman parte de otra corrida activa. Actualiza la vista e intenta nuevamente.",
          "ABONO_YA_EN_CORRIDA",
          409,
        );
      }

      const corrida = await tx.corridaPagos.create({
        data: {
          fondoId: datos.fondoId,
          fechaPago: datos.fechaPago,
          concepto: datos.concepto,
          moneda: datos.moneda,
          tasaRetencionIr: datos.tasaRetencionIr,
          estado: "POR_APROBAR",
          totalBruto: datos.totalBruto,
          totalRetencionIr: datos.totalRetencionIr,
          totalNeto: datos.totalNeto,
          cantidadItems: datos.cantidadItems,
          cantidadBanco: datos.cantidadBanco,
          cantidadManuales: datos.cantidadManuales,
          bancoFormato: datos.bancoFormato,
          preparadoPorId: datos.preparadoPorId,
          preparadoPorCorreo: datos.preparadoPorCorreo,
          items: {
            create: datos.items.map((item) => ({
              abonoId: item.abonoId,
              participeId: item.participeId,
              moneda: item.moneda,
              aporte: item.aporte,
              rendimientoBruto: item.rendimientoBruto,
              retencionIr: item.retencionIr,
              netoAPagar: item.netoAPagar,
              bancoDestino: item.bancoDestino,
              tipoCuentaDestino: item.tipoCuentaDestino,
              monedaCuentaDestino: item.monedaCuentaDestino,
              cuentaDestinoNumero: item.cuentaDestinoNumero,
              cuentaDestinoEnmascarada: item.cuentaDestinoEnmascarada,
              estado: "PENDIENTE",
            })),
          },
        },
        select: SELECT_CORRIDA_DETALLE,
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: corrida.id,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      return mapearDetalle(corrida);
    });
  }

  async aprobarCorrida(
    datos: DatosAprobarCorrida,
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO> {
    return this.db.$transaction(async (tx) => {
      const actualizacion = await tx.corridaPagos.updateMany({
        where: {
          id: datos.corridaId,
          estado: "POR_APROBAR",
        },
        data: {
          estado: "ENVIADO_BANCO",
          aprobadoPorId: datos.aprobadoPorId,
          aprobadoPorCorreo: datos.aprobadoPorCorreo,
          aprobadoEn: datos.aprobadoEn,
          cantidadBanco: datos.cantidadBanco,
          cantidadManuales: datos.cantidadManuales,
          bancoFormato: datos.bancoFormato,
          archivoClave: datos.archivoClave,
          archivoNombre: datos.archivoNombre,
          archivoMimeType: datos.archivoMimeType,
          archivoHashSha256: datos.archivoHashSha256,
          archivoTamanoBytes: datos.archivoTamanoBytes,
        },
      });

      if (actualizacion.count !== 1) {
        throw new ErrorAbonos(
          "La corrida ya no está pendiente de aprobación.",
          "ESTADO_CORRIDA_INVALIDO",
          409,
        );
      }

      if (datos.itemIdsBanco.length > 0) {
        await tx.itemCorridaPagos.updateMany({
          where: {
            corridaId: datos.corridaId,
            id: { in: datos.itemIdsBanco },
            estado: "PENDIENTE",
          },
          data: {
            estado: "ENVIADO_BANCO",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: auditoria.entityId,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      const actualizada = await tx.corridaPagos.findUniqueOrThrow({
        where: { id: datos.corridaId },
        select: SELECT_CORRIDA_DETALLE,
      });
      return mapearDetalle(actualizada);
    });
  }

  async anularCorrida(
    corridaId: string,
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO> {
    return this.db.$transaction(async (tx) => {
      const actualizacion = await tx.corridaPagos.updateMany({
        where: { id: corridaId, estado: "POR_APROBAR" },
        data: { estado: "ANULADA" },
      });

      if (actualizacion.count !== 1) {
        throw new ErrorAbonos(
          "Solo se puede anular una corrida que aún está por aprobar.",
          "ESTADO_CORRIDA_INVALIDO",
          409,
        );
      }

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: auditoria.entityId,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      const actualizada = await tx.corridaPagos.findUniqueOrThrow({
        where: { id: corridaId },
        select: SELECT_CORRIDA_DETALLE,
      });
      return mapearDetalle(actualizada);
    });
  }

  async marcarItemManual(
    params: {
      corridaId: string;
      itemId: string;
      motivoManual: string;
      actorId: string;
      ahora: Date;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO> {
    return this.db.$transaction(async (tx) => {
      const updated = await tx.itemCorridaPagos.updateMany({
        where: {
          id: params.itemId,
          corridaId: params.corridaId,
          estado: { in: ["PENDIENTE", "ENVIADO_BANCO"] },
        },
        data: {
          estado: "MANUAL",
          motivoManual: params.motivoManual,
          marcadoManualPorId: params.actorId,
          marcadoManualEn: params.ahora,
        },
      });

      if (updated.count !== 1) {
        throw new ErrorAbonos(
          "No se pudo pasar el abono a manual porque ya está pagado o en modo manual.",
          "ESTADO_ITEM_INVALIDO",
          409,
        );
      }

      const [cantidadManuales, totalItems] = await Promise.all([
        tx.itemCorridaPagos.count({
          where: { corridaId: params.corridaId, estado: "MANUAL" },
        }),
        tx.itemCorridaPagos.count({
          where: { corridaId: params.corridaId },
        }),
      ]);

      await tx.corridaPagos.update({
        where: { id: params.corridaId },
        data: {
          cantidadManuales,
          cantidadBanco: Math.max(0, totalItems - cantidadManuales),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: auditoria.entityId,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      const actualizada = await tx.corridaPagos.findUniqueOrThrow({
        where: { id: params.corridaId },
        select: SELECT_CORRIDA_DETALLE,
      });
      return mapearDetalle(actualizada);
    });
  }

  async restaurarItemABanco(
    params: { corridaId: string; itemId: string },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO> {
    return this.db.$transaction(async (tx) => {
      const updated = await tx.itemCorridaPagos.updateMany({
        where: {
          id: params.itemId,
          corridaId: params.corridaId,
          estado: "MANUAL",
          corrida: { estado: "POR_APROBAR" },
        },
        data: {
          estado: "PENDIENTE",
          motivoManual: null,
          marcadoManualPorId: null,
          marcadoManualEn: null,
        },
      });

      if (updated.count !== 1) {
        throw new ErrorAbonos(
          "Solo puedes regresar un abono al archivo bancario antes de aprobar la corrida.",
          "ESTADO_ITEM_INVALIDO",
          409,
        );
      }

      const [cantidadManuales, totalItems] = await Promise.all([
        tx.itemCorridaPagos.count({
          where: { corridaId: params.corridaId, estado: "MANUAL" },
        }),
        tx.itemCorridaPagos.count({
          where: { corridaId: params.corridaId },
        }),
      ]);

      await tx.corridaPagos.update({
        where: { id: params.corridaId },
        data: {
          cantidadManuales,
          cantidadBanco: Math.max(0, totalItems - cantidadManuales),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: auditoria.entityId,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      const actualizada = await tx.corridaPagos.findUniqueOrThrow({
        where: { id: params.corridaId },
        select: SELECT_CORRIDA_DETALLE,
      });
      return mapearDetalle(actualizada);
    });
  }

  async marcarItemsPagados(
    params: {
      corridaId: string;
      itemIds: readonly string[];
      abonoIds: readonly string[];
      fechaPagada: Date;
      nuevoEstadoCorrida: "POR_APROBAR" | "ENVIADO_BANCO" | "PAGADA_PARCIAL" | "PAGADA" | "ANULADA";
      actorId: string;
      ahora: Date;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<CorridaPagosDetalleDTO> {
    return this.db.$transaction(async (tx) => {
      const actualizacionItems = await tx.itemCorridaPagos.updateMany({
        where: {
          corridaId: params.corridaId,
          id: { in: [...params.itemIds] },
          estado: { in: ["ENVIADO_BANCO", "MANUAL"] },
        },
        data: {
          estado: "PAGADO",
          fechaPagada: params.fechaPagada,
          pagadoPorId: params.actorId,
          pagadoEn: params.ahora,
        },
      });

      if (actualizacionItems.count !== params.itemIds.length) {
        throw new ErrorAbonos(
          "Uno o más abonos ya fueron marcados como pagados. Actualiza la página.",
          "ESTADO_ITEM_INVALIDO",
          409,
        );
      }

      await tx.abono.updateMany({
        where: { id: { in: [...params.abonoIds] } },
        data: {
          estado: "PAGADO",
          fechaPagada: params.fechaPagada,
        },
      });

      await tx.corridaPagos.update({
        where: { id: params.corridaId },
        data: { estado: params.nuevoEstadoCorrida },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: auditoria.entityId,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      const actualizada = await tx.corridaPagos.findUniqueOrThrow({
        where: { id: params.corridaId },
        select: SELECT_CORRIDA_DETALLE,
      });
      return mapearDetalle(actualizada);
    });
  }

  async actualizarCuentaParticipe(
    params: {
      participeId: string;
      fondosIdsPermitidos?: readonly string[];
      bancoAbono: string;
      tipoCuentaAbono: "CORRIENTE" | "AHORROS" | "CCI";
      monedaCuentaAbono: "PEN" | "USD";
      numeroCuentaAbono: string;
      cuentaEnmascarada: string;
    },
    auditoria: EventoAuditoriaAbonosInput,
  ): Promise<ParticipeCuentaDTO> {
    return this.db.$transaction(async (tx) => {
      const participe = await tx.participe.update({
        where: { id: params.participeId },
        data: {
          bancoAbono: params.bancoAbono,
          tipoCuentaAbono: params.tipoCuentaAbono,
          monedaCuentaAbono: params.monedaCuentaAbono,
          numeroCuentaAbono: params.numeroCuentaAbono,
        },
        select: {
          id: true,
          nombre: true,
          documentoEnmascarado: true,
          correo: true,
          bancoAbono: true,
          tipoCuentaAbono: true,
          monedaCuentaAbono: true,
          numeroCuentaAbono: true,
          suscripciones: {
            select: {
              fondoId: true,
              abonos: {
                where: { estado: "PROGRAMADO" },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      });

      await tx.itemCorridaPagos.updateMany({
        where: {
          participeId: params.participeId,
          estado: "PENDIENTE",
          corrida: {
            estado: "POR_APROBAR",
            ...(params.fondosIdsPermitidos
              ? { fondoId: { in: [...params.fondosIdsPermitidos] } }
              : {}),
          },
        },
        data: {
          bancoDestino: params.bancoAbono,
          tipoCuentaDestino: params.tipoCuentaAbono,
          monedaCuentaDestino: params.monedaCuentaAbono,
          cuentaDestinoNumero: params.numeroCuentaAbono,
          cuentaDestinoEnmascarada: params.cuentaEnmascarada,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auditoria.actorId,
          actorEmail: auditoria.actorEmail,
          action: auditoria.action,
          entityType: auditoria.entityType,
          entityId: auditoria.entityId,
          metadata: auditoria.metadata,
          ipAddress: auditoria.ipAddress ?? null,
        },
      });

      return {
        id: participe.id,
        nombre: participe.nombre,
        documentoEnmascarado: participe.documentoEnmascarado,
        correo: participe.correo,
        bancoAbono: participe.bancoAbono,
        tipoCuentaAbono: participe.tipoCuentaAbono,
        monedaCuentaAbono: participe.monedaCuentaAbono,
        numeroCuentaAbono: participe.numeroCuentaAbono,
        cuentaEnmascarada: params.cuentaEnmascarada,
        fondosIds: Array.from(new Set(participe.suscripciones.map((s) => s.fondoId))),
        tieneAbonosProgramados: participe.suscripciones.some((s) => s.abonos.length > 0),
      };
    });
  }

  async registrarAuditoria(evento: EventoAuditoriaAbonosInput): Promise<void> {
    await this.db.auditLog.create({
      data: {
        actorId: evento.actorId,
        actorEmail: evento.actorEmail,
        action: evento.action,
        entityType: evento.entityType,
        entityId: evento.entityId,
        metadata: evento.metadata,
        ipAddress: evento.ipAddress ?? null,
      },
    });
  }
}
