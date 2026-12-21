import { Prisma, type PrismaClient } from "@prisma/client";
import type { Decimal, MonedaCodigo } from "../../lib/fondos/types";
import {
  ErrorCierre,
  type CierreMensualRegistro,
  type FlujoMensualRegistro,
  type FondoResumenCierre,
  type ValorCuotaReferencia,
} from "../../lib/cierre";

export interface DatosFondoCierreRepositorio {
  fondo: FondoResumenCierre;
  cuotasSuscritasActuales: Decimal;
  valoresCuota: ValorCuotaReferencia[];
  cierres: CierreMensualRegistro[];
  flujos: FlujoMensualRegistro[];
}

export interface GuardarBorradorRepoInput {
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  patrimonioNeto: Decimal;
  numeroCuotas: Decimal;
  valorCuota: Decimal;
  observaciones: string | null;
  actorId: string;
  actorEmail: string | null;
  ipAddress: string | null;
}

export interface AprobarCierreRepoInput {
  cierreId: string;
  fondoId: string;
  actorId: string;
  actorEmail: string | null;
  aprobadoEn: Date;
  ipAddress: string | null;
}

export interface CrearAjusteRepoInput {
  cierreOrigenId: string;
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  patrimonioNeto: Decimal;
  numeroCuotas: Decimal;
  valorCuota: Decimal;
  motivoAjuste: string;
  observaciones: string | null;
  actorId: string;
  actorEmail: string | null;
  aprobadoEn: Date;
  ipAddress: string | null;
}

export interface GuardarFlujoRepoInput {
  fondoId: string;
  mes: string;
  moneda: MonedaCodigo;
  flujoProyectado: Decimal;
  flujoReal: Decimal;
  desviacionMonto: Decimal;
  desviacionPorcentaje: Decimal | null;
  comentario: string | null;
  actorId: string;
  actorEmail: string | null;
  ipAddress: string | null;
}

export interface RegistrarOneSheetRepoInput {
  cierreId: string;
  reporteId: string;
  fondoId: string;
  mes: string;
  version: number;
  valorCuota: Decimal;
  estado: string;
  generadoEn: Date;
  actorId: string;
  actorEmail: string | null;
  ipAddress: string | null;
}

export interface RepositorioCierre {
  buscarFondoPorId(fondoId: string): Promise<FondoResumenCierre | null>;
  listarFondos(filtroIds?: readonly string[]): Promise<FondoResumenCierre[]>;
  obtenerDatosFondoCierre(fondoId: string): Promise<DatosFondoCierreRepositorio | null>;
  buscarCierrePorId(cierreId: string): Promise<CierreMensualRegistro | null>;
  guardarBorradorConAuditoria(input: GuardarBorradorRepoInput): Promise<CierreMensualRegistro>;
  aprobarCierreConAuditoria(input: AprobarCierreRepoInput): Promise<CierreMensualRegistro>;
  crearAjusteConAuditoria(input: CrearAjusteRepoInput): Promise<CierreMensualRegistro>;
  guardarFlujoConAuditoria(input: GuardarFlujoRepoInput): Promise<FlujoMensualRegistro>;
  registrarOneSheetEnCierreConAuditoria(
    input: RegistrarOneSheetRepoInput,
  ): Promise<CierreMensualRegistro>;
  ahora?: () => Date;
}

const CERO = new Prisma.Decimal(0);

export function crearRepositorioPrismaCierre(prisma: PrismaClient): RepositorioCierre {
  return {
    async buscarFondoPorId(fondoId) {
      return prisma.fondo.findUnique({
        where: { id: fondoId },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
          tipoRenta: true,
          estado: true,
        },
      });
    },

    async listarFondos(filtroIds) {
      if (filtroIds && filtroIds.length === 0) {
        return [];
      }
      return prisma.fondo.findMany({
        where: filtroIds ? { id: { in: [...filtroIds] } } : undefined,
        orderBy: { codigo: "asc" },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
          tipoRenta: true,
          estado: true,
        },
      });
    },

    async obtenerDatosFondoCierre(fondoId) {
      const fondo = await prisma.fondo.findUnique({
        where: { id: fondoId },
        select: {
          id: true,
          codigo: true,
          nombre: true,
          moneda: true,
          tipoRenta: true,
          estado: true,
          suscripciones: {
            select: {
              cuotas: true,
            },
          },
          valoresCuota: {
            orderBy: { fecha: "asc" },
            select: {
              fecha: true,
              moneda: true,
              valor: true,
            },
          },
          cierresMensuales: {
            orderBy: [{ mes: "asc" }, { version: "asc" }],
          },
          flujosMensuales: {
            orderBy: { mes: "asc" },
          },
        },
      });

      if (!fondo) {
        return null;
      }

      const cuotasSuscritasActuales = fondo.suscripciones
        .reduce((acc, s) => acc.add(s.cuotas), CERO)
        .toDecimalPlaces(8, Prisma.Decimal.ROUND_HALF_UP);

      return {
        fondo: {
          id: fondo.id,
          codigo: fondo.codigo,
          nombre: fondo.nombre,
          moneda: fondo.moneda,
          tipoRenta: fondo.tipoRenta,
          estado: fondo.estado,
        },
        cuotasSuscritasActuales,
        valoresCuota: fondo.valoresCuota,
        cierres: fondo.cierresMensuales,
        flujos: fondo.flujosMensuales,
      };
    },

    async buscarCierrePorId(cierreId) {
      return prisma.cierreMensual.findUnique({
        where: { id: cierreId },
      });
    },

    async guardarBorradorConAuditoria(input) {
      return prisma.$transaction(async (tx) => {
        const existentes = await tx.cierreMensual.findMany({
          where: { fondoId: input.fondoId, mes: input.mes },
          orderBy: { version: "desc" },
        });

        const tieneDefinitivo = existentes.some(
          (c) => c.estado === "APROBADO" || c.estado === "AJUSTE",
        );
        if (tieneDefinitivo) {
          throw new ErrorCierre(
            "CONFLICTO",
            "Este mes ya tiene un cierre aprobado y no se puede editar. Registra un ajuste auditado con el motivo de la corrección.",
          );
        }

        const borrador = existentes.find((c) => c.estado === "BORRADOR") ?? null;
        let registro: CierreMensualRegistro;
        let operacion: "crear" | "actualizar";

        if (borrador) {
          operacion = "actualizar";
          registro = await tx.cierreMensual.update({
            where: { id: borrador.id },
            data: {
              moneda: input.moneda,
              patrimonioNeto: input.patrimonioNeto,
              numeroCuotas: input.numeroCuotas,
              valorCuota: input.valorCuota,
              observaciones: input.observaciones,
            },
          });
        } else {
          operacion = "crear";
          registro = await tx.cierreMensual.create({
            data: {
              fondoId: input.fondoId,
              mes: input.mes,
              moneda: input.moneda,
              patrimonioNeto: input.patrimonioNeto,
              numeroCuotas: input.numeroCuotas,
              valorCuota: input.valorCuota,
              estado: "BORRADOR",
              version: 1,
              observaciones: input.observaciones,
              creadoPorId: input.actorId,
              creadoPorCorreo: input.actorEmail,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "CIERRE_BORRADOR_GUARDADO",
            entityType: "CierreMensual",
            entityId: registro.id,
            metadata: {
              fondoId: registro.fondoId,
              mes: registro.mes,
              moneda: registro.moneda,
              patrimonioNeto: registro.patrimonioNeto.toFixed(2),
              numeroCuotas: registro.numeroCuotas.toFixed(8),
              valorCuota: registro.valorCuota.toFixed(8),
              version: registro.version,
              operacion,
            },
            ipAddress: input.ipAddress,
          },
        });

        return registro;
      });
    },

    async aprobarCierreConAuditoria(input) {
      return prisma.$transaction(async (tx) => {
        const cierre = await tx.cierreMensual.findUnique({
          where: { id: input.cierreId },
        });
        if (!cierre) {
          throw new ErrorCierre("NO_ENCONTRADO", "No se encontró el cierre solicitado.");
        }
        if (cierre.fondoId !== input.fondoId) {
          throw new ErrorCierre("NO_AUTORIZADO", "No tienes permiso sobre este cierre.");
        }
        if (cierre.estado !== "BORRADOR") {
          throw new ErrorCierre(
            "CONFLICTO",
            "Este cierre ya está aprobado o corresponde a un ajuste definitivo y no se puede volver a aprobar.",
          );
        }

        const resultado = await tx.cierreMensual.updateMany({
          where: { id: cierre.id, estado: "BORRADOR" },
          data: {
            estado: "APROBADO",
            aprobadoPorId: input.actorId,
            aprobadoPorCorreo: input.actorEmail,
            aprobadoEn: input.aprobadoEn,
          },
        });

        if (resultado.count !== 1) {
          throw new ErrorCierre(
            "CONFLICTO",
            "El cierre cambió de estado antes de completarse la aprobación. Actualiza la página.",
          );
        }

        const actualizado = await tx.cierreMensual.findUniqueOrThrow({
          where: { id: cierre.id },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "CIERRE_APROBADO",
            entityType: "CierreMensual",
            entityId: actualizado.id,
            metadata: {
              fondoId: actualizado.fondoId,
              mes: actualizado.mes,
              moneda: actualizado.moneda,
              patrimonioNeto: actualizado.patrimonioNeto.toFixed(2),
              numeroCuotas: actualizado.numeroCuotas.toFixed(8),
              valorCuota: actualizado.valorCuota.toFixed(8),
              version: actualizado.version,
            },
            ipAddress: input.ipAddress,
          },
        });

        return actualizado;
      });
    },

    async crearAjusteConAuditoria(input) {
      return prisma.$transaction(async (tx) => {
        const origen = await tx.cierreMensual.findUnique({
          where: { id: input.cierreOrigenId },
        });
        if (!origen) {
          throw new ErrorCierre("NO_ENCONTRADO", "No se encontró el cierre origen a ajustar.");
        }
        if (origen.fondoId !== input.fondoId || origen.mes !== input.mes) {
          throw new ErrorCierre(
            "VALIDACION",
            "El cierre origen no corresponde al fondo y mes indicados.",
          );
        }
        if (origen.estado === "BORRADOR") {
          throw new ErrorCierre(
            "CONFLICTO",
            "Un cierre en borrador se edita directamente; no requiere registrar un ajuste.",
          );
        }

        const ultimaVersion = await tx.cierreMensual.findFirst({
          where: { fondoId: origen.fondoId, mes: origen.mes },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        const nuevaVersion = (ultimaVersion?.version ?? origen.version) + 1;

        const ajuste = await tx.cierreMensual.create({
          data: {
            fondoId: origen.fondoId,
            mes: origen.mes,
            moneda: input.moneda,
            patrimonioNeto: input.patrimonioNeto,
            numeroCuotas: input.numeroCuotas,
            valorCuota: input.valorCuota,
            estado: "AJUSTE",
            version: nuevaVersion,
            cierreOrigenId: origen.id,
            motivoAjuste: input.motivoAjuste,
            observaciones: input.observaciones,
            creadoPorId: input.actorId,
            creadoPorCorreo: input.actorEmail,
            aprobadoPorId: input.actorId,
            aprobadoPorCorreo: input.actorEmail,
            aprobadoEn: input.aprobadoEn,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "CIERRE_AJUSTE_CREADO",
            entityType: "CierreMensual",
            entityId: ajuste.id,
            metadata: {
              fondoId: ajuste.fondoId,
              mes: ajuste.mes,
              moneda: ajuste.moneda,
              cierreOrigenId: origen.id,
              versionAnterior: origen.version,
              version: ajuste.version,
              patrimonioNetoAnterior: origen.patrimonioNeto.toFixed(2),
              patrimonioNeto: ajuste.patrimonioNeto.toFixed(2),
              numeroCuotasAnterior: origen.numeroCuotas.toFixed(8),
              numeroCuotas: ajuste.numeroCuotas.toFixed(8),
              valorCuotaAnterior: origen.valorCuota.toFixed(8),
              valorCuota: ajuste.valorCuota.toFixed(8),
              motivoAjuste: input.motivoAjuste,
            },
            ipAddress: input.ipAddress,
          },
        });

        return ajuste;
      });
    },

    async guardarFlujoConAuditoria(input) {
      return prisma.$transaction(async (tx) => {
        const previo = await tx.flujoMensual.findUnique({
          where: {
            fondoId_mes: {
              fondoId: input.fondoId,
              mes: input.mes,
            },
          },
          select: { id: true },
        });
        const operacion = previo ? "actualizar" : "crear";

        const registro = await tx.flujoMensual.upsert({
          where: {
            fondoId_mes: {
              fondoId: input.fondoId,
              mes: input.mes,
            },
          },
          create: {
            fondoId: input.fondoId,
            mes: input.mes,
            moneda: input.moneda,
            flujoProyectado: input.flujoProyectado,
            flujoReal: input.flujoReal,
            comentario: input.comentario,
            actualizadoPorId: input.actorId,
            actualizadoPorCorreo: input.actorEmail,
          },
          update: {
            moneda: input.moneda,
            flujoProyectado: input.flujoProyectado,
            flujoReal: input.flujoReal,
            comentario: input.comentario,
            actualizadoPorId: input.actorId,
            actualizadoPorCorreo: input.actorEmail,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "FLUJO_MENSUAL_GUARDADO",
            entityType: "FlujoMensual",
            entityId: registro.id,
            metadata: {
              fondoId: registro.fondoId,
              mes: registro.mes,
              moneda: registro.moneda,
              flujoProyectado: registro.flujoProyectado.toFixed(2),
              flujoReal: registro.flujoReal.toFixed(2),
              desviacionMonto: input.desviacionMonto.toFixed(2),
              desviacionPorcentaje: input.desviacionPorcentaje
                ? input.desviacionPorcentaje.toFixed(2)
                : null,
              comentario: registro.comentario,
              operacion,
            },
            ipAddress: input.ipAddress,
          },
        });

        return registro;
      });
    },

    async registrarOneSheetEnCierreConAuditoria(input) {
      return prisma.$transaction(async (tx) => {
        const actualizado = await tx.cierreMensual.update({
          where: { id: input.cierreId },
          data: {
            oneSheetReporteId: input.reporteId,
            oneSheetGeneradoEn: input.generadoEn,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            actorEmail: input.actorEmail,
            action: "CIERRE_ONESHEET_GENERADO",
            entityType: "CierreMensual",
            entityId: actualizado.id,
            metadata: {
              fondoId: input.fondoId,
              mes: input.mes,
              reporteId: input.reporteId,
              version: input.version,
              estado: input.estado,
              valorCuota: input.valorCuota.toFixed(8),
            },
            ipAddress: input.ipAddress,
          },
        });

        return actualizado;
      });
    },
  };
}
